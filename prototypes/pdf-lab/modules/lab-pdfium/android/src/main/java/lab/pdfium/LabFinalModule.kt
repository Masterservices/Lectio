package lab.pdfium

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.Debug
import android.os.ParcelFileDescriptor
import android.system.Os
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import lab.probe.PlatformPdf
import lab.probe.coded

/** Final audit, version 0.3.1. Laboratory only: it adds controls and changes no engine. */
class LabFinalModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext)
  private val store by lazy { context.getSharedPreferences("lab-final", Context.MODE_PRIVATE) }

  private external fun nativePurge(): Boolean

  override fun definition() = ModuleDefinition {
    Name("LabFinal")

    Function("save") { key: String, value: String -> store.edit().putString(key, value).commit() }
    Function("load") { key: String -> store.getString(key, null) }

    /** The same page with each setting: time, and difference with C and with the complete drawing. */
    AsyncFunction("settings") Coroutine { path: String, index: Int, width: Int ->
      val platform = withContext(PlatformPdf.dispatcher) {
        coded { try { PlatformPdf.render(path, index, width) } finally { PlatformPdf.close() } }
      }
      withContext(Pdfium.dispatcher) {
        coded {
          try {
            val names = listOf("complet" to 0, "impression" to 1, "comme Android 12" to 2, "annotations" to 3, "champs" to 4)
            Pdfium.render(path, index, width).recycle() // Warms the file up, so that the order does not matter.
            val images = names.associate { (name, mode) -> name to Pdfium.render(path, index, width, mode) }
            val complete = images.getValue("complet")
            val result = names.map { (name, mode) ->
              val times = (1..5).map {
                val start = System.nanoTime()
                Pdfium.render(path, index, width, mode).recycle()
                (System.nanoTime() - start) / 1e6
              }.sorted()
              mapOf(
                "name" to name, "ms" to tenths(times[2]),
                "withC" to different(images.getValue(name), platform), "withComplete" to different(images.getValue(name), complete)
              )
            }
            images.values.forEach { it.recycle() }
            platform.recycle()
            result
          } finally {
            Pdfium.close()
          }
        }
      }
    }

    /** What is really done, step by step. The steps of C are repeated here with the same Android calls. */
    AsyncFunction("phases") Coroutine { engine: String, path: String, pages: List<Int>, width: Int ->
      if (engine == "p") withContext(Pdfium.dispatcher) { Pdfium.phases(path, pages, width) }
      else withContext(PlatformPdf.dispatcher) { coded { platformPhases(path, pages, width) } }
    }
    /** From nothing to the image of page 1, exactly as each reader does it, then the closing. */
    AsyncFunction("firstPage") Coroutine { engine: String, path: String, width: Int ->
      withContext(if (engine == "p") Pdfium.dispatcher else PlatformPdf.dispatcher) {
        coded {
          if (engine == "p") Pdfium.close() else PlatformPdf.close()
          val start = System.nanoTime()
          if (engine == "p") {
            Pdfium.info(path)
            Pdfium.render(path, 0, width).recycle()
            Pdfium.close()
          } else {
            PlatformPdf.info(path)
            PlatformPdf.render(path, 0, width).recycle()
            PlatformPdf.close()
          }
          tenths((System.nanoTime() - start) / 1e6)
        }
      }
    }

    /** The first use of PDFium in this process: loading the library, then starting it. */
    AsyncFunction("start") Coroutine { path: String ->
      withContext(Pdfium.dispatcher) {
        coded {
          val start = System.nanoTime()
          Pdfium.info(path)
          val total = (System.nanoTime() - start) / 1e6
          Pdfium.close()
          listOf(total, Pdfium.nativeStartMs())
        }
      }
    }

    AsyncFunction("hiddenValues") Coroutine { path: String, index: Int ->
      withContext(Pdfium.dispatcher) {
        try { Pdfium.hiddenValues(path, index) } finally { Pdfium.close() }
      }
    }

    /** Sorts the differences with the reference: softer edges, or something a reader could notice. */
    AsyncFunction("explain") Coroutine { path: String, reference: String ->
      withContext(Dispatchers.IO) { coded { explain(path, reference) } }
    }

    /** After a collection: native memory really used in KB, and all that is still held. */
    AsyncFunction("state") Coroutine { direct: Boolean ->
      withContext(Dispatchers.IO) {
        repeat(3) {
          Runtime.getRuntime().gc()
          System.runFinalization()
          Thread.sleep(150)
        }
        System.loadLibrary("labmemory")
        val purged = nativePurge()
        val info = Debug.MemoryInfo()
        Debug.getMemoryInfo(info)
        val runtime = Runtime.getRuntime()
        val files = File("/proc/self/fd").list().orEmpty().count {
          try { Os.readlink("/proc/self/fd/$it").endsWith(".pdf") } catch (_: Exception) { false }
        }
        val state = hashMapOf<String, Any>(
          "total" to info.totalPss / 1024, "purged" to purged, "usedKb" to info.nativePss,
          // Known to be wrong on Android 12: it can go down to 0.
          "nativeKb" to (Debug.getNativeHeapAllocatedSize() / 1024).toInt(),
          "javaKb" to ((runtime.totalMemory() - runtime.freeMemory()) / 1024).toInt(), "files" to files
        )
        // Asking PDFium would load it in the process of another engine.
        if (direct) {
          val (made, alive) = Pdfium.images()
          state["made"] = made
          state["alive"] = alive
          state["open"] = withContext(Pdfium.dispatcher) { Pdfium.counters() }
        }
        state
      }
    }
  }

  private fun tenths(value: Double) = (value * 10).roundToInt() / 10.0

  /** Percentage of pixels that are not exactly the same. */
  private fun different(a: Bitmap, b: Bitmap): Double {
    if (a.width != b.width || a.height != b.height) return -1.0
    val size = a.width * a.height
    val p = IntArray(size).also { a.getPixels(it, 0, a.width, 0, 0, a.width, a.height) }
    val q = IntArray(size).also { b.getPixels(it, 0, a.width, 0, 0, a.width, a.height) }
    return (p.indices.count { p[it] != q[it] } * 10000.0 / size).roundToInt() / 100.0
  }

  private fun platformPhases(path: String, pages: List<Int>, width: Int): Map<String, Any> {
    fun <T> timed(list: MutableList<Double>, task: () -> T): T {
      val start = System.nanoTime()
      return task().also { list.add((System.nanoTime() - start) / 1e6) }
    }
    val opening = ArrayList<Double>()
    val renderer = timed(opening) {
      PdfRenderer(ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY))
    }
    // C reads page 1 to know its shape: a part of the opening that PDFium does not need.
    timed(opening) { renderer.openPage(0).use { it.height } }
    val drawing = pages.map { number ->
      val times = ArrayList<Double>()
      val page = timed(times) { renderer.openPage(number - 1) }
      val height = (width.toLong() * page.height / page.width).toInt().coerceIn(1, 8192)
      val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) }
      timed(times) { page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
      timed(times) { page.close() }
      bitmap.recycle()
      times
    }
    val closing = ArrayList<Double>()
    timed(closing) { renderer.close() }
    return mapOf("open" to opening, "pages" to drawing, "close" to closing[0])
  }

  /** The rule of compare_corpus.py: an edge is soft when its colour lies between its neighbours'. */
  private fun explain(path: String, reference: String): Map<String, Any> {
    val drawn = BitmapFactory.decodeFile(path)
    val source = context.assets.open("pdfium-references/$reference-1080.webp").use { BitmapFactory.decodeStream(it) }
    val expected = if (source.width == drawn.width && source.height == drawn.height) source
      else Bitmap.createScaledBitmap(source, drawn.width, drawn.height, true)
    val w = drawn.width
    val h = drawn.height
    val a = IntArray(w * h).also { drawn.getPixels(it, 0, w, 0, 0, w, h) }
    val b = IntArray(w * h).also { expected.getPixels(it, 0, w, 0, 0, w, h) }
    fun between(p: IntArray, q: IntArray, x: Int, y: Int): Boolean {
      val color = p[y * w + x]
      for (shift in intArrayOf(16, 8, 0)) {
        var low = 255
        var high = 0
        for (v in maxOf(0, y - 1)..minOf(h - 1, y + 1)) for (u in maxOf(0, x - 1)..minOf(w - 1, x + 1)) {
          val value = q[v * w + u] shr shift and 255
          if (value < low) low = value
          if (value > high) high = value
        }
        if ((color shr shift and 255) !in low - 48..high + 48) return false
      }
      return true
    }
    var pixels = 0
    val left = BooleanArray(w * h)
    var rest = 0
    for (y in 0 until h) for (x in 0 until w) {
      val p = a[y * w + x]
      val q = b[y * w + x]
      if (intArrayOf(16, 8, 0).all { abs((p shr it and 255) - (q shr it and 255)) <= 48 }) continue
      pixels++
      if (between(a, b, x, y) && between(b, a, x, y)) continue
      left[y * w + x] = true
      rest++
    }
    // Zones of at least 40 pixels that touch each other.
    var zones = 0
    var inZones = 0
    val queue = IntArray(rest)
    for (start in left.indices) {
      if (!left[start]) continue
      var size = 1
      var next = 0
      queue[0] = start
      left[start] = false
      while (next < size) {
        val at = queue[next++]
        for (dy in -1..1) for (dx in -1..1) {
          val x = at % w + dx
          val y = at / w + dy
          if (x !in 0 until w || y !in 0 until h || !left[y * w + x]) continue
          left[y * w + x] = false
          queue[size++] = y * w + x
        }
      }
      if (size >= 40) { zones++; inZones += size }
    }
    listOf(drawn, source, expected).forEach { it.recycle() }
    fun percent(count: Int) = (count * 100000.0 / (w * h)).roundToInt() / 1000.0
    return mapOf("pixels" to percent(pixels), "smoothing" to percent(pixels - rest), "zones" to zones, "inZones" to percent(inZones))
  }
}
