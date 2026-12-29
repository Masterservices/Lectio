package lab.pdfium

import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Debug
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.view.PixelCopy
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.lang.ref.WeakReference
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import lab.probe.LabException
import lab.probe.PlatformPdf
import lab.probe.coded

/**
 * Comparison of engines A and C with direct PDFium. Laboratory only. It calls engine C as it is,
 * and shows engine A as it is: neither has a line written for this comparison.
 */
class LabPdfiumModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext)
  private val activity: Activity get() = requireNotNull(appContext.currentActivity)
  private val store by lazy { context.getSharedPreferences("lab-pdfium", Context.MODE_PRIVATE) }
  private val copyHandler by lazy { Handler(HandlerThread("pdfium-copy").apply { start() }.looper) }
  private var sampler: Job? = null
  private val totals = ArrayList<Int>()
  private val natives = ArrayList<Int>()
  private val bitmaps = ArrayList<WeakReference<Bitmap>>()

  /** Reachable with a cable, to keep the raw images. */
  private val folder get() = File(context.getExternalFilesDir(null), "pdfium").apply { mkdirs() }

  /** The same work for both engines, each on its own single thread. */
  private suspend fun <T> on(engine: String, task: () -> T): T =
    withContext(if (engine == "c") PlatformPdf.dispatcher else Pdfium.dispatcher) { coded(task) }

  private fun info(engine: String, path: String) = if (engine == "c") PlatformPdf.info(path) else Pdfium.info(path)

  private fun close(engine: String) = if (engine == "c") PlatformPdf.close() else Pdfium.close()

  private fun render(engine: String, path: String, index: Int, width: Int, mode: String = "normal") =
    if (engine == "c") {
      PlatformPdf.render(path, index, width, mode == "print")
    } else {
      Pdfium.render(path, index, width, when (mode) {
        "print" -> Pdfium.PRINT
        "plain" -> Pdfium.PLAIN
        else -> Pdfium.COMPLETE
      })
    }

  private inline fun ms(task: () -> Unit): Double {
    val start = SystemClock.elapsedRealtimeNanos()
    task()
    return ((SystemClock.elapsedRealtimeNanos() - start) / 100_000.0).roundToInt() / 10.0
  }

  override fun definition() = ModuleDefinition {
    Name("LabPdfium")

    Constant("version") { Pdfium.VERSION }
    // commit() writes before returning, so the journal survives a crash of the next step.
    Function("save") { key: String, value: String -> store.edit().putString(key, value).commit() }
    Function("load") { key: String -> store.getString(key, null) }

    AsyncFunction("prepareDocuments") Coroutine { -> withContext(Dispatchers.IO) { prepareDocuments() } }
    AsyncFunction("info") Coroutine { path: String -> on("p") { Pdfium.info(path) } }
    AsyncFunction("close") Coroutine { -> on("p") { Pdfium.close() } }
    AsyncFunction("counters") Coroutine { -> on("p") { Pdfium.counters() } }

    /** Draws one page to a file. */
    AsyncFunction("draw") Coroutine { engine: String, path: String, index: Int, width: Int, mode: String, name: String ->
      on(engine) {
        try {
          val bitmap = render(engine, path, index, width, mode)
          keep(bitmap, name)
        } finally {
          close(engine)
        }
      }
    }

    /** Time to open the document, then to draw each page, in ms. Nothing is written or shown. */
    AsyncFunction("time") Coroutine { engine: String, path: String, pages: List<Int>, width: Int ->
      on(engine) {
        close(engine)
        try {
          val open = ms { info(engine, path) }
          mapOf("open" to open, "pages" to pages.map { page -> ms { render(engine, path, page - 1, width).recycle() } })
        } finally {
          close(engine)
        }
      }
    }

    /** Draws every page of a document and counts what fails. Leaves nothing open. */
    AsyncFunction("sweep") Coroutine { engine: String, path: String, width: Int ->
      on(engine) {
        close(engine)
        val failures = ArrayList<String>()
        var pages = 0
        var slowest = 0.0
        val total = ms {
          try {
            pages = info(engine, path)["pages"] as Int
            for (index in 0 until pages) {
              try {
                slowest = maxOf(slowest, ms { render(engine, path, index, width).recycle() })
              } catch (error: CodedException) {
                failures.add("page ${index + 1} ${error.code}")
              }
            }
          } catch (error: CodedException) {
            failures.add(error.code)
          } finally {
            close(engine)
          }
        }
        mapOf("pages" to pages, "failures" to failures, "ms" to total.roundToInt(), "slowest" to slowest)
      }
    }

    /** The cycle of LabAuditModule, for either engine: open, draw every page, write, release, close. */
    AsyncFunction("thumbnailCycle") Coroutine { engine: String, sources: List<String>, width: Int ->
      on(engine) {
        for (source in sources) {
          try {
            for (index in 0 until info(engine, source)["pages"] as Int) {
              val bitmap = render(engine, source, index, width)
              bitmaps.add(WeakReference(bitmap))
              File(context.cacheDir, "pdfium-cycle.jpg").outputStream().use {
                bitmap.compress(Bitmap.CompressFormat.JPEG, 85, it)
              }
              bitmap.recycle()
            }
          } finally {
            close(engine)
          }
        }
        bitmaps.size
      }
    }
    /** To call after a measurement that collected the garbage. */
    Function("bitmapsAlive") { bitmaps.count { it.get() != null } }

    /** Memory of this process every half second, for an average as well as a peak. */
    Function("startSampling") {
      sampler?.cancel()
      synchronized(totals) { totals.clear(); natives.clear() }
      sampler = CoroutineScope(Dispatchers.IO).launch {
        while (isActive) {
          val info = Debug.MemoryInfo()
          Debug.getMemoryInfo(info)
          synchronized(totals) {
            totals.add(info.totalPss / 1024)
            natives.add((info.getMemoryStat("summary.native-heap")?.toIntOrNull() ?: 0) / 1024)
          }
          delay(500)
        }
      }
    }
    Function("stopSampling") {
      sampler?.cancel()
      sampler = null
      synchronized(totals) {
        mapOf(
          "samples" to totals.size, "average" to (totals.average() * 10).roundToInt() / 10.0,
          "peak" to (totals.maxOrNull() ?: 0), "nativePeak" to (natives.maxOrNull() ?: 0)
        )
      }
    }

    /** Copies the real screen, whatever the engine. */
    AsyncFunction("capture") Coroutine { name: String -> capture(name) }
    AsyncFunction("compare") Coroutine { path: String, reference: String, name: String ->
      withContext(Dispatchers.IO) { coded { compare(path, reference, name) } }
    }

    View(PdfiumPageView::class) {
      Events("onRenderError")
      Prop("source") { view: PdfiumPageView, value: String -> view.source = value }
      Prop("page") { view: PdfiumPageView, value: Int -> view.page = value }
      OnViewDidUpdateProps { view: PdfiumPageView -> view.load() }
    }
  }

  private fun keep(bitmap: Bitmap, name: String): String {
    val file = File(folder, "$name.png")
    file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    bitmap.recycle()
    return file.path
  }

  private suspend fun capture(name: String): String {
    val window = activity.window
    val screen = Bitmap.createBitmap(window.decorView.width, window.decorView.height, Bitmap.Config.ARGB_8888)
    val done = CompletableDeferred<Boolean>()
    PixelCopy.request(window, screen, { done.complete(it == PixelCopy.SUCCESS) }, copyHandler)
    if (!done.await()) throw LabException("CAPTURE", "Écran non copié")
    return withContext(Dispatchers.IO) { keep(screen, name) }
  }

  /**
   * Compares an image with the reference drawn by MuPDF, at the width of the image. A copy of the
   * screen is taller than the page: the page is then found by its content, never by its engine.
   * `pixels`: % of pixels where a colour differs by more than 48 levels out of 255.
   * `cells`: % of squares of 8 x 8 pixels whose average differs by more than 24, which ignores the
   * smoothing of letters. `mean`: average difference in levels.
   */
  private fun compare(path: String, reference: String, name: String): Map<String, Any> {
    val drawn = BitmapFactory.decodeFile(path)
    val width = drawn.width
    val large = width > 600
    val source = context.assets.open("pdfium-references/$reference-${if (large) 1080 else 480}.webp")
      .use { BitmapFactory.decodeStream(it) }
    // A page drawn alone may be one pixel shorter because of rounding.
    val height = (source.height.toLong() * width / source.width).toInt().coerceAtMost(drawn.height)
    val expected = if (source.width == width && source.height == height) source
      else Bitmap.createScaledBitmap(source, width, height, true)
    val a = IntArray(width * height).also { expected.getPixels(it, 0, width, 0, 0, width, height) }
    val all = IntArray(width * drawn.height).also { drawn.getPixels(it, 0, width, 0, 0, width, drawn.height) }
    var top = 0
    if (drawn.height - height > 2) {
      var best = Long.MAX_VALUE
      for (candidate in 0..drawn.height - height) {
        var sum = 0L
        for (y in 0 until height step 13) for (x in 0 until width step 11) {
          sum += abs(Color.green(a[y * width + x]) - Color.green(all[(candidate + y) * width + x]))
        }
        if (sum < best) { best = sum; top = candidate }
      }
    }
    var pixels = 0
    var sum = 0L
    val columns = width / 8
    val rows = height / 8
    val cells = Array(rows * columns) { IntArray(3) }
    val difference = IntArray(width * height)
    for (y in 0 until height) for (x in 0 until width) {
      val p = a[y * width + x]
      val q = all[(top + y) * width + x]
      val r = Color.red(p) - Color.red(q)
      val g = Color.green(p) - Color.green(q)
      val b = Color.blue(p) - Color.blue(q)
      val most = maxOf(abs(r), abs(g), abs(b))
      sum += abs(r) + abs(g) + abs(b)
      if (most > 48) pixels++
      if (y / 8 < rows && x / 8 < columns) cells[y / 8 * columns + x / 8].let { it[0] += r; it[1] += g; it[2] += b }
      val faint = 255 - (255 - Color.green(q)) / 5
      difference[y * width + x] = if (most > 48) Color.rgb(220, 0, 0) else Color.rgb(faint, faint, faint)
    }
    val different = cells.count { cell -> cell.maxOf { abs(it) } > 24 * 64 }
    val page = keep(Bitmap.createBitmap(drawn, 0, top, width, height).copy(Bitmap.Config.ARGB_8888, false), name)
    val map = keep(Bitmap.createBitmap(difference, width, height, Bitmap.Config.ARGB_8888), "$name-ecart")
    val expectedFile = File(folder, "$reference-reference.png")
    if (!expectedFile.exists()) expectedFile.outputStream().use { expected.compress(Bitmap.CompressFormat.PNG, 100, it) }
    drawn.recycle()
    fun percent(count: Int, of: Int) = (count * 10000.0 / of).roundToInt() / 100.0
    return mapOf(
      "pixels" to percent(pixels, width * height), "cells" to percent(different, rows * columns),
      "mean" to (sum * 100.0 / (3L * width * height)).roundToInt() / 100.0,
      "top" to top, "width" to width, "page" to page, "map" to map, "reference" to expectedFile.path
    )
  }

  /** The documents of this comparison only. Those of the earlier tests stay where they are. */
  private fun prepareDocuments(): Map<String, String> {
    val target = File(context.cacheDir, "pdfium-documents").apply { mkdirs() }
    return requireNotNull(context.assets.list("pdfium-documents")).associate { name ->
      val file = File(target, name)
      context.assets.open("pdfium-documents/$name").use { input ->
        val bytes = input.readBytes()
        if (file.length() != bytes.size.toLong()) file.writeBytes(bytes)
      }
      name.removeSuffix(".pdf") to file.path
    }
  }
}
