package lab.probe

import android.app.Activity
import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Rect
import android.os.Build
import android.os.Debug
import android.os.Handler
import android.os.HandlerThread
import android.os.Process
import android.os.SystemClock
import android.system.Os
import android.util.Log
import android.view.PixelCopy
import android.view.WindowManager
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.BufferedOutputStream
import java.io.File
import java.io.OutputStream
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.android.asCoroutineDispatcher
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private const val SCAN_PAGES = 100
private const val COLUMN = 240
private const val DOCUMENTS = "documents-3"

/** True once this process has done anything that could change the memory of the next measurement. */
@Volatile private var used = false

/** Set when the application is left with the button of the lab. */
@Volatile private var away = false
@Volatile private var leftAt = 0L

/** Reads the screen, the memory of this process, and how the process ends. For the prototype only. */
class LabProbeModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext)
  private val activity: Activity get() = requireNotNull(appContext.currentActivity)
  private val manager get() = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
  private val copyHandler by lazy { Handler(HandlerThread("lab-copy").apply { start() }.looper) }
  private val copyDispatcher by lazy { copyHandler.asCoroutineDispatcher() }
  private val store by lazy { context.getSharedPreferences("lab-2", Context.MODE_PRIVATE) }
  private var sampler: Job? = null
  private var peaks = HashMap<String, Int>()

  override fun definition() = ModuleDefinition {
    Name("LabProbe")

    Function("now") { SystemClock.uptimeMillis().toDouble() }
    Function("log") { text: String -> Log.i("PDFLAB", text); Unit }
    // commit() writes before returning, so the journal survives a crash of the next step.
    Function("save") { key: String, value: String -> store.edit().putString(key, value).commit() }
    Function("load") { key: String -> store.getString(key, null) }
    Function("markUsed") { used = true }

    Function("process") {
      mapOf(
        "pid" to Process.myPid(), "used" to used,
        "startedAgoMs" to (SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime()).toInt()
      )
    }

    Function("device") {
      val memory = ActivityManager.MemoryInfo()
      manager.getMemoryInfo(memory)
      mapOf(
        "maker" to Build.MANUFACTURER, "model" to Build.MODEL, "android" to Build.VERSION.RELEASE,
        "api" to Build.VERSION.SDK_INT, "build" to Build.DISPLAY, "abi" to Build.SUPPORTED_ABIS.first(),
        "extension" to PlatformPdf.extension(), "ramMb" to (memory.totalMem / 1_048_576).toInt(), "heapMb" to manager.memoryClass
      )
    }

    /** How a previous process ended, according to Android. Null before Android 11 or if unknown. */
    Function("exitOf") { pid: Int -> exitOf(pid) }

    AsyncFunction("prepareDocuments") Coroutine { -> withContext(Dispatchers.IO) { prepareDocuments() } }

    /** Waits for garbage collection, then measures. */
    AsyncFunction("settledMemory") Coroutine { ->
      withContext(Dispatchers.IO) {
        repeat(2) {
          Runtime.getRuntime().gc()
          System.runFinalization()
          delay(200)
        }
        memory()
      }
    }
    /** Measures every half second. [takePeaks] returns the highest values since the last call. */
    Function("startSampling") {
      peaks = HashMap()
      sampler?.cancel()
      sampler = CoroutineScope(Dispatchers.IO).launch {
        while (isActive) {
          val sample = memory()
          synchronized(this@LabProbeModule) {
            for ((key, value) in sample) peaks[key] = max(peaks[key] ?: 0, value)
          }
          delay(500)
        }
      }
    }
    Function("takePeaks") { synchronized(this@LabProbeModule) { peaks.toMap().also { peaks = HashMap() } } }
    Function("stopSampling") { sampler?.cancel(); sampler = null }

    AsyncFunction("keepScreenOn") Coroutine { on: Boolean ->
      withContext(Dispatchers.Main) {
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        if (on) activity.window.addFlags(flag) else activity.window.clearFlags(flag)
      }
    }
    AsyncFunction("visiblePages") Coroutine { -> visiblePages() }

    AsyncFunction("platformInfo") Coroutine { path: String ->
      withContext(PlatformPdf.dispatcher) { PlatformPdf.info(path) }
    }
    AsyncFunction("platformClose") Coroutine { -> withContext(PlatformPdf.dispatcher) { PlatformPdf.close() } }

    /** The document is opened and closed for each thumbnail, as when a library is filled. */
    AsyncFunction("thumbnail") Coroutine { path: String, index: Int, width: Int, mode: String, name: String ->
      withContext(PlatformPdf.dispatcher) {
        val start = SystemClock.uptimeMillis()
        val bitmap = try {
          if (mode == "enriched") PlatformPdf.renderEnriched(path, index, width)
          else PlatformPdf.render(path, index, width, mode == "print")
        } finally {
          PlatformPdf.close()
        }
        if (bitmap == null) null else coded {
          val file = File(File(context.cacheDir, "thumbs").apply { mkdirs() }, "$name.jpg")
          file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 85, it) }
          bitmap.recycle()
          mapOf("path" to file.path, "ms" to (SystemClock.uptimeMillis() - start).toInt())
        }
      }
    }
    AsyncFunction("compare") Coroutine { path: String, reference: String, boxes: List<List<Double>> ->
      withContext(Dispatchers.IO) { coded { compare(path, reference, boxes) } }
    }

    /**
     * Leaves the application as a user would, notes every second whether Android keeps the process,
     * then ends the process so that the next launch starts from nothing. If the application comes
     * back first, nothing is ended behind the user's back: the next call ends the process at once.
     */
    AsyncFunction("leave") Coroutine { seconds: Int ->
      val pid = Process.myPid()
      val leaving = activity
      val again = leftAt != 0L
      if (!again) {
        leftAt = SystemClock.elapsedRealtime()
        noteAlive(false)
      }
      away = true
      Thread {
        val end = SystemClock.elapsedRealtime() + if (again) 500 else seconds * 1000L
        while (away && SystemClock.elapsedRealtime() < end) {
          Thread.sleep(500)
          if (away && !again) noteAlive(false)
        }
        if (away) Process.killProcess(pid)
      }.start()
      withContext(Dispatchers.Main) { leaving.finishAndRemoveTask() }
    }
    OnActivityEntersForeground {
      if (away) {
        away = false
        noteAlive(true)
      }
    }

    View(LabPageView::class) {
      Events("onRenderError")
      Prop("source") { view: LabPageView, value: String -> view.source = value }
      Prop("page") { view: LabPageView, value: Int -> view.page = value }
      OnViewDidUpdateProps { view: LabPageView -> view.load() }
    }
  }

  private fun noteAlive(returned: Boolean) {
    val alive = JSONObject(memory() as Map<*, *>).put("pid", Process.myPid()).put("returned", returned)
      .put("seconds", ((SystemClock.elapsedRealtime() - leftAt) / 1000).toInt())
    store.edit().putString("alive", alive.toString()).commit()
  }

  // --- Reading the screen ---

  /** Copies a thin column of the real window, 3 % from the left, inside the coloured band. */
  private suspend fun visiblePages(): List<Int> = withContext(copyDispatcher) {
    val window = appContext.currentActivity?.window ?: return@withContext emptyList()
    val view = window.decorView
    if (view.width == 0) return@withContext emptyList()
    val x = view.width * 3 / 100
    val bitmap = Bitmap.createBitmap(1, COLUMN, Bitmap.Config.ARGB_8888)
    val done = CompletableDeferred<Boolean>()
    try {
      PixelCopy.request(
        window, Rect(x, 0, x + 1, view.height), bitmap, { done.complete(it == PixelCopy.SUCCESS) }, copyHandler
      )
    } catch (error: IllegalArgumentException) {
      return@withContext emptyList() // The window has no surface yet.
    }
    if (!done.await()) return@withContext emptyList()
    val pages = (0 until COLUMN).map { pageOf(bitmap.getPixel(0, it)) }
    bitmap.recycle()
    // Three samples in a row, so that a mixed colour between two areas is not taken for a page.
    (2 until COLUMN).mapNotNull { i -> pages[i]?.takeIf { it == pages[i - 1] && it == pages[i - 2] } }.distinct()
  }

  /** Reverse of band() in make_pdfs.py. */
  private fun pageOf(color: Int): Int? {
    val digits = listOf(Color.red(color), Color.green(color), Color.blue(color)).map { value ->
      val digit = ((value - 12) / 24.0).roundToInt()
      if (digit !in 0..9 || abs(value - 12 - 24 * digit) > 9) return null
      digit
    }
    val page = digits[0] * 100 + digits[1] * 10 + digits[2]
    return if (page == 0) 1000 else page
  }

  // --- Memory and process ---

  /** This process only, in MB, with the names of Android's own memory summary. */
  private fun memory(): Map<String, Int> {
    val info = Debug.MemoryInfo()
    Debug.getMemoryInfo(info)
    fun part(name: String) = (info.getMemoryStat("summary.$name")?.toIntOrNull() ?: 0) / 1024
    var files = 0
    var pdfs = 0
    for (entry in File("/proc/self/fd").list().orEmpty()) {
      files++
      val target = try { Os.readlink("/proc/self/fd/$entry") } catch (_: Exception) { "" }
      if (target.endsWith(".pdf")) pdfs++
    }
    return mapOf(
      "total" to info.totalPss / 1024,
      "java" to part("java-heap"), "native" to part("native-heap"), "graphics" to part("graphics"),
      "code" to part("code"), "other" to part("private-other") + part("stack"), "system" to part("system"),
      // Really in use, unlike the native total, which includes free memory kept by the allocator.
      "nativeUsed" to (Debug.getNativeHeapAllocatedSize() / 1_048_576).toInt(),
      "files" to files, "pdfs" to pdfs
    )
  }

  private fun exitOf(pid: Int): Map<String, Any?>? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    val exit = manager.getHistoricalProcessExitReasons(context.packageName, pid, 1).firstOrNull() ?: return null
    val reason = when (exit.reason) {
      ApplicationExitInfo.REASON_EXIT_SELF -> "sortie normale"
      ApplicationExitInfo.REASON_SIGNALED -> "arrêt du processus (signal ${exit.status})"
      ApplicationExitInfo.REASON_LOW_MEMORY -> "manque de mémoire"
      ApplicationExitInfo.REASON_CRASH -> "plantage"
      ApplicationExitInfo.REASON_CRASH_NATIVE -> "plantage natif"
      ApplicationExitInfo.REASON_ANR -> "application bloquée"
      ApplicationExitInfo.REASON_USER_REQUESTED -> "fermée par l'utilisateur ou le système"
      else -> "raison ${exit.reason}"
    }
    return mapOf("reason" to reason, "description" to exit.description, "pssMb" to (exit.pss / 1024).toInt())
  }

  // --- Thumbnails ---

  /**
   * Compares a thumbnail with its reference. `difference` is the percentage of small cells whose
   * grey level differs. Each box gives the average colours of both images and their amount of ink.
   */
  private fun compare(path: String, reference: String, boxes: List<List<Double>>): Map<String, Any> {
    val expected = context.assets.open("reference/$reference.jpg").use { BitmapFactory.decodeStream(it) }
    val drawn = BitmapFactory.decodeFile(path)
    val image = Bitmap.createScaledBitmap(drawn, expected.width, expected.height, true)
    fun average(bitmap: Bitmap, left: Int, top: Int, right: Int, bottom: Int): DoubleArray {
      val w = (right - left).coerceAtLeast(1)
      val h = (bottom - top).coerceAtLeast(1)
      val pixels = IntArray(w * h)
      bitmap.getPixels(pixels, 0, w, left, top, w, h)
      val sum = DoubleArray(4)
      for (pixel in pixels) {
        val rgb = intArrayOf(Color.red(pixel), Color.green(pixel), Color.blue(pixel))
        for (i in 0..2) sum[i] += rgb[i].toDouble()
        sum[3] += 255.0 - rgb.min()
      }
      return DoubleArray(4) { sum[it] / pixels.size }
    }
    var different = 0
    val cell = 8
    val columns = expected.width / cell
    val rows = expected.height / cell
    for (row in 0 until rows) for (column in 0 until columns) {
      val (a, b) = listOf(expected, image).map {
        val c = average(it, column * cell, row * cell, (column + 1) * cell, (row + 1) * cell)
        c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114
      }
      if (abs(a - b) > 24) different++
    }
    val zones = boxes.map { box ->
      val (a, b) = listOf(expected, image).map {
        average(
          it, (box[0] * it.width).toInt(), (box[1] * it.height).toInt(),
          (box[2] * it.width).toInt().coerceAtMost(it.width), (box[3] * it.height).toInt().coerceAtMost(it.height)
        )
      }
      val color = (0..2).maxOf { abs(a[it] - b[it]) }
      val ink = b[3] / max(a[3], 0.1)
      mapOf("ok" to (color <= 30 && ink in 0.6..1.6), "color" to color.roundToInt(), "ink" to (ink * 100).roundToInt())
    }
    val file = File(context.cacheDir, "thumbs/$reference-reference.jpg")
    if (!file.exists()) context.assets.open("reference/$reference.jpg").use { input ->
      file.outputStream().use { input.copyTo(it) }
    }
    val size = "${drawn.width}x${drawn.height}"
    listOf(expected, drawn, image).forEach { it.recycle() }
    return mapOf(
      "difference" to (different * 1000.0 / (rows * columns)).roundToInt() / 10.0,
      "zones" to zones, "size" to size, "reference" to file.path
    )
  }

  // --- Test documents ---

  /** Written once. The launch that writes them is then unfit for a measurement. */
  private fun prepareDocuments(): Map<String, String> {
    // Left by earlier versions of the lab.
    for (old in listOf("documents", "documents-2")) File(context.cacheDir, old).deleteRecursively()
    val folder = File(context.cacheDir, DOCUMENTS).apply { mkdirs() }
    val names = requireNotNull(context.assets.list("pdf")).filter { it.endsWith(".pdf") }
    val ready = File(folder, "ready")
    if (!ready.exists()) {
      used = true
      for (name in names) context.assets.open("pdf/$name").use { input ->
        File(folder, name).outputStream().use { input.copyTo(it) }
      }
      val images = listOf("scan-1.jpg", "scan-2.jpg").map { name ->
        context.assets.open("pdf/$name").use { it.readBytes() }
      }
      BufferedOutputStream(File(folder, "scan.pdf").outputStream(), 1 shl 16).use { writeScan(it, images) }
      ready.createNewFile()
    }
    return (names + "scan.pdf").associate { it.removeSuffix(".pdf") to File(folder, it).path }
  }

  /** A PDF of full-page 300 dpi images, about 70 MB: too large to ship in the application file. */
  private fun writeScan(target: OutputStream, images: List<ByteArray>) {
    val offsets = ArrayList<Long>()
    var position = 0L
    fun put(bytes: ByteArray) {
      target.write(bytes)
      position += bytes.size
    }
    fun item(head: String, body: ByteArray? = null) {
      offsets.add(position)
      put("${offsets.size} 0 obj\n$head".toByteArray())
      if (body != null) {
        put("\nstream\n".toByteArray())
        put(body)
        put("\nendstream".toByteArray())
      }
      put("\nendobj\n".toByteArray())
    }
    put("%PDF-1.4\n".toByteArray())
    item("<< /Type /Catalog /Pages 2 0 R >>")
    val pages = (0 until SCAN_PAGES).joinToString(" ") { "${3 + it * 3} 0 R" }
    item("<< /Type /Pages /Count $SCAN_PAGES /Kids [$pages] >>")
    for (index in 0 until SCAN_PAGES) {
      val first = 3 + index * 3
      val page = index + 1
      val color = listOf(page / 100 % 10, page / 10 % 10, page % 10)
        .joinToString(" ") { String.format(java.util.Locale.ROOT, "%.4f", (12 + 24 * it) / 255.0) }
      val drawing = "q 595 0 0 842 0 0 cm /I Do Q $color rg 0 0 47.6 842 re f".toByteArray()
      val image = images[index % images.size]
      item(
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${first + 1} 0 R " +
          "/Resources << /XObject << /I ${first + 2} 0 R >> >> >>"
      )
      item("<< /Length ${drawing.size} >>", drawing)
      item(
        "<< /Type /XObject /Subtype /Image /Width 2480 /Height 3508 /ColorSpace /DeviceGray " +
          "/BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>",
        image
      )
    }
    val table = position
    put("xref\n0 ${offsets.size + 1}\n0000000000 65535 f \n".toByteArray())
    for (offset in offsets) put("${offset.toString().padStart(10, '0')} 00000 n \n".toByteArray())
    put("trailer\n<< /Size ${offsets.size + 1} /Root 1 0 R >>\nstartxref\n$table\n%%EOF\n".toByteArray())
  }
}
