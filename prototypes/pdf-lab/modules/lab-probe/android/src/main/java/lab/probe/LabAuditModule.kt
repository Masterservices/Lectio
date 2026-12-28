package lab.probe

import android.app.Activity
import android.app.Application
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.pdf.PdfRenderer
import android.graphics.pdf.PdfRendererPreV
import android.graphics.pdf.RenderParams
import android.graphics.pdf.models.FormEditRecord
import android.os.Build
import android.os.Bundle
import android.os.Debug
import android.os.Handler
import android.os.HandlerThread
import android.os.ParcelFileDescriptor
import android.os.Process
import android.os.SystemClock
import android.system.Os
import android.util.Log
import android.view.PixelCopy
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.imagepipeline.core.ImagePipelineFactory
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.lang.ref.WeakReference
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/** Kept for the whole process, so that objects are followed after the activity is gone. */
private object Watch {
  val bitmaps = ArrayList<WeakReference<Bitmap>>()
  val documents = ArrayList<WeakReference<Any>>()
  val activities = ArrayList<WeakReference<Activity>>()
  var recycled = 0
  @Volatile var activityState = "inconnu"
  @Volatile var away = false
  var following = false

  fun add(activity: Activity) {
    if (activities.none { it.get() === activity }) activities.add(WeakReference(activity))
  }

  fun follow(application: Application) {
    if (following) return
    following = true
    application.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      override fun onActivityCreated(activity: Activity, state: Bundle?) = note(activity, "créée")
      override fun onActivityStarted(activity: Activity) = note(activity, "démarrée")
      override fun onActivityResumed(activity: Activity) = note(activity, "au premier plan")
      override fun onActivityPaused(activity: Activity) = note(activity, "en pause")
      override fun onActivityStopped(activity: Activity) = note(activity, "arrêtée")
      override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
      override fun onActivityDestroyed(activity: Activity) = note(activity, "détruite")
      private fun note(activity: Activity, state: String) {
        add(activity)
        activityState = state
      }
    })
  }
}

/**
 * Audit of thumbnails and of what stays in memory. It only calls engine C as it is, and never
 * changes it: PlatformPdf.kt, LabPageView.kt and engine A have no line written for this audit.
 */
class LabAuditModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext)
  private val activity: Activity get() = requireNotNull(appContext.currentActivity)
  private val store by lazy { context.getSharedPreferences("lab-audit", Context.MODE_PRIVATE) }
  private val copyHandler by lazy { Handler(HandlerThread("audit-copy").apply { start() }.looper) }

  /** Reachable with a cable, to keep the raw images. */
  private val folder get() = File(context.getExternalFilesDir(null), "audit").apply { mkdirs() }

  override fun definition() = ModuleDefinition {
    Name("LabAudit")

    Function("save") { key: String, value: String -> store.edit().putString(key, value).commit() }
    Function("load") { key: String -> store.getString(key, null) }
    OnActivityEntersForeground {
      Watch.away = false
    }

    // --- Drawing ---

    /** Copies the real screen, then keeps only the page, found by its green frame. */
    AsyncFunction("captureReader") Coroutine { name: String -> captureReader(name) }
    AsyncFunction("classify") Coroutine { path: String, boxes: List<List<Double>> ->
      withContext(Dispatchers.IO) { coded { classify(path, boxes) } }
    }
    /** Puts images side by side in one file. */
    AsyncFunction("sheet") Coroutine { name: String, images: List<Map<String, String>> ->
      withContext(Dispatchers.IO) { coded { sheet(name, images) } }
    }
    AsyncFunction("unsavedEdit") Coroutine { path: String ->
      withContext(PlatformPdf.dispatcher) { unsavedEdit(path) }
    }

    // --- Memory ---

    /** Opens each document with engine C, draws all its thumbnails, then closes it. */
    AsyncFunction("thumbnailCycle") Coroutine { sources: List<String>, width: Int ->
      Watch.follow(activity.application)
      Watch.add(activity)
      if (Watch.activityState == "inconnu" && activity.hasWindowFocus()) Watch.activityState = "au premier plan"
      withContext(PlatformPdf.dispatcher) {
        val files = ArrayList<String>()
        for (source in sources) {
          try {
            val pages = PlatformPdf.info(source)["pages"] as Int
            Watch.documents.add(WeakReference(requireNotNull(openDocument())))
            for (index in 0 until pages) {
              val bitmap = PlatformPdf.render(source, index, width)
              Watch.bitmaps.add(WeakReference(bitmap))
              val file = File(context.cacheDir, "thumbs/cycle-${File(source).nameWithoutExtension}-$index.jpg")
              file.parentFile?.mkdirs()
              file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 85, it) }
              bitmap.recycle()
              Watch.recycled++
              files.add(file.path)
            }
          } finally {
            PlatformPdf.close()
          }
        }
        files
      }
    }
    AsyncFunction("measure") Coroutine { -> withContext(Dispatchers.IO) { measure() } }
    Function("clearImageCache") { Fresco.getImagePipeline().clearMemoryCaches() }

    /** Leaves the application and keeps measuring its process, then ends it. */
    AsyncFunction("leaveAndWatch") Coroutine { seconds: List<Int> ->
      val pid = Process.myPid()
      val leaving = activity
      val start = SystemClock.elapsedRealtime()
      Watch.away = true
      val found = JSONArray()
      Thread {
        var frozen = false
        for (second in seconds) {
          while (Watch.away && SystemClock.elapsedRealtime() < start + second * 1000L) Thread.sleep(250)
          if (!Watch.away) break
          // Android may freeze the process: the measurement then comes late, often as the user returns.
          frozen = SystemClock.elapsedRealtime() > start + second * 1000L + 5000
          val line = JSONObject(measure())
            .put("planned", second)
            .put("elapsed", ((SystemClock.elapsedRealtime() - start) / 1000).toInt())
          found.put(line)
          store.edit().putString("away", found.toString()).commit()
          Log.i("PDFLAB", JSONObject().put("away", line).toString())
        }
        // Coming back early keeps the application open.
        if (Watch.away && !frozen) Process.killProcess(pid)
      }.start()
      withContext(Dispatchers.Main) { leaving.finishAndRemoveTask() }
    }
  }

  // --- Drawing ---

  private suspend fun captureReader(name: String): String? {
    val window = activity.window
    val view = window.decorView
    val screen = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
    val done = CompletableDeferred<Boolean>()
    PixelCopy.request(window, screen, { done.complete(it == PixelCopy.SUCCESS) }, copyHandler)
    if (!done.await()) return null
    return withContext(Dispatchers.IO) {
      val area = Rect(screen.width, screen.height, 0, 0)
      val row = IntArray(screen.width)
      for (y in 0 until screen.height) {
        screen.getPixels(row, 0, screen.width, 0, y, screen.width, 1)
        for (x in row.indices) {
          val c = row[x]
          if (Color.green(c) in 130..175 && Color.red(c) < 40 && Color.blue(c) in 25..80) area.union(x, y)
        }
      }
      if (area.width() < 200 || area.height() < 200) return@withContext null
      val page = Bitmap.createBitmap(screen, area.left, area.top, area.width(), area.height())
      val file = File(folder, "$name.png")
      file.outputStream().use { page.compress(Bitmap.CompressFormat.PNG, 100, it) }
      page.recycle()
      screen.recycle()
      file.path
    }
  }

  /**
   * Saved appearances are magenta in the audit documents, so the colour tells what was drawn.
   * Must match classify() in scripts/audit_flags.py.
   */
  private fun classify(path: String, boxes: List<List<Double>>): List<String> {
    val image = BitmapFactory.decodeFile(path)
    val result = boxes.map { box ->
      val left = (box[0] * image.width).toInt()
      val top = (box[1] * image.height).toInt()
      val w = (box[2] * image.width).toInt() - left
      val h = (box[3] * image.height).toInt() - top
      val pixels = IntArray(w * h)
      image.getPixels(pixels, 0, w, left, top, w, h)
      var magenta = 0
      var ink = 0
      var drawn = 0
      for ((index, pixel) in pixels.withIndex()) {
        val (r, g, b) = Triple(Color.red(pixel), Color.green(pixel), Color.blue(pixel))
        if (r > 150 && g < 110 && b in 91..219) magenta++
        if (minOf(r, g, b) < 225) {
          ink++
          val inside = index % w in (w / 6)..(w * 5 / 6) && index / w in (h / 5)..(h * 4 / 5)
          if (inside && minOf(r, g, b) < 200 || max(r, max(g, b)) - minOf(r, g, b) > 60) drawn++
        }
      }
      when {
        magenta > pixels.size / 2 -> "apparence"
        drawn > pixels.size / 200 -> "reconstruit"
        ink > pixels.size / 100 -> "cadre vide"
        else -> "rien"
      }
    }
    image.recycle()
    return result
  }

  private fun sheet(name: String, images: List<Map<String, String>>): String {
    val width = 420
    val height = 640
    val target = Bitmap.createBitmap(width * images.size, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(target)
    canvas.drawColor(Color.WHITE)
    val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 24f; color = Color.BLACK }
    images.forEachIndexed { index, item ->
      canvas.drawText(item.getValue("label"), index * width + 8f, 30f, text)
      val image = BitmapFactory.decodeFile(item.getValue("path"))
      val shown = Rect(index * width + 4, 42, (index + 1) * width - 4, 42 + (width - 8) * image.height / image.width)
      canvas.drawBitmap(image, null, shown, Paint(Paint.FILTER_BITMAP_FLAG))
      image.recycle()
    }
    val file = File(folder, "$name.jpg")
    file.outputStream().use { target.compress(Bitmap.CompressFormat.JPEG, 80, it) }
    target.recycle()
    return file.path
  }

  /**
   * Fills a text field in memory without saving the file. Possible only with Android's newer engine;
   * null elsewhere, because the older engine has no function to change a field.
   */
  @Suppress("NewApi")
  private fun unsavedEdit(path: String): Map<String, Any?>? {
    val modern = Build.VERSION.SDK_INT >= 35
    if (!modern && (Build.VERSION.SDK_INT < 31 || PlatformPdf.extension() < 13)) return null
    return try {
      val before = File(path).readBytes().contentHashCode()
      // The field "Champ texte, sans apparence" is the second annotation of the page.
      val edit = FormEditRecord.Builder(FormEditRecord.EDIT_TYPE_SET_TEXT, 0, 1).setText("NON SAUVE").build()
      val params = RenderParams.Builder(RenderParams.RENDER_MODE_FOR_DISPLAY).build()
      fun blank() = Bitmap.createBitmap(595, 842, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) }
      fun session(change: Boolean): Pair<Bitmap, Bitmap?> =
        ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY).let { file ->
          val first = blank()
          var second: Bitmap? = null
          if (modern) PdfRenderer(file).use { pdf ->
            pdf.openPage(0).use { page ->
              page.render(first, null, null, params)
              if (change) {
                page.applyEdit(edit)
                second = blank().also { page.render(it, null, null, params) }
              }
            }
          } else PdfRendererPreV(file).use { pdf ->
            pdf.openPage(0).use { page ->
              page.render(first, null, null, params)
              if (change) {
                page.applyEdit(edit)
                second = blank().also { page.render(it, null, null, params) }
              }
            }
          }
          first to second
        }
      val (original, changed) = session(true)
      val (reopened, _) = session(false)
      fun keep(bitmap: Bitmap, name: String): String = File(folder, "$name.png").also { file ->
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
      }.path
      mapOf(
        "visibleBeforeSaving" to !original.sameAs(requireNotNull(changed)),
        "visibleAfterReopening" to !original.sameAs(reopened),
        "fileChanged" to (File(path).readBytes().contentHashCode() != before),
        "images" to listOf(
          mapOf("label" to "Fichier ouvert", "path" to keep(original, "edit-1")),
          mapOf("label" to "Modifié, non enregistré", "path" to keep(changed, "edit-2")),
          mapOf("label" to "Fichier rouvert", "path" to keep(reopened, "edit-3"))
        )
      )
    } catch (error: Throwable) {
      mapOf("error" to "${error.javaClass.simpleName}: ${error.message}")
    }
  }

  // --- Memory ---

  /** The document engine C holds right now. Read from outside, so that the engine is not changed. */
  private fun openDocument(): Any? =
    PlatformPdf::class.java.getDeclaredField("renderer").apply { isAccessible = true }.get(PlatformPdf)

  /** Values in MB, except counts. Garbage is collected first, so what is left is really referenced. */
  private fun measure(): Map<String, Any> {
    repeat(2) {
      Runtime.getRuntime().gc()
      System.runFinalization()
      Thread.sleep(200)
    }
    val info = Debug.MemoryInfo()
    Debug.getMemoryInfo(info)
    fun part(name: String) = (info.getMemoryStat("summary.$name")?.toIntOrNull() ?: 0) / 1024
    var pdfs = 0
    for (entry in File("/proc/self/fd").list().orEmpty()) {
      val target = try { Os.readlink("/proc/self/fd/$entry") } catch (_: Exception) { "" }
      if (target.endsWith(".pdf")) pdfs++
    }
    val cache = ImagePipelineFactory.getInstance().bitmapCountingMemoryCache
    val runtime = Runtime.getRuntime()
    fun tenths(bytes: Long) = (bytes / 104_857.6).roundToInt() / 10.0
    return mapOf(
      "total" to info.totalPss / 1024, "java" to part("java-heap"), "native" to part("native-heap"),
      "graphics" to part("graphics"), "code" to part("code"),
      "other" to part("private-other") + part("stack") + part("system"),
      "javaUsed" to tenths(runtime.totalMemory() - runtime.freeMemory()),
      "nativeUsed" to tenths(Debug.getNativeHeapAllocatedSize()),
      "pdfs" to pdfs,
      "documentHeld" to (openDocument() != null),
      "documentsOpened" to Watch.documents.size, "documentsAlive" to Watch.documents.count { it.get() != null },
      "bitmapsMade" to Watch.bitmaps.size, "bitmapsRecycled" to Watch.recycled,
      "bitmapsAlive" to Watch.bitmaps.count { it.get() != null },
      "cacheImages" to cache.count, "cacheMb" to tenths(cache.sizeInBytes.toLong()),
      "activitiesAlive" to Watch.activities.count { it.get() != null }, "activity" to Watch.activityState,
      "pid" to Process.myPid()
    )
  }
}
