package lab.pdfium

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import lab.probe.PlatformPdf
import lab.probe.coded

private const val WATCH_MS = 20L

/** Trial 0.3.2, corrected in 0.3.3: PDFium in an isolated process. Laboratory only: it changes no other engine. */
class LabSafeModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext)
  private val store by lazy { context.getSharedPreferences("lab-safe", Context.MODE_PRIVATE) }

  private suspend fun <T> safe(task: () -> T): T = withContext(SafePdf.dispatcher) { coded(task) }

  private inline fun ms(task: () -> Unit): Double {
    val start = System.nanoTime()
    task()
    return ((System.nanoTime() - start) / 1e4).roundToInt() / 100.0
  }

  override fun definition() = ModuleDefinition {
    Name("LabSafe")

    OnCreate { SafePdf.context = context.applicationContext }

    Function("save") { key: String, value: String -> store.edit().putString(key, value).commit() }
    Function("load") { key: String -> store.getString(key, null) }
    Constant("limitMs") { SafePdf.LIMIT_MS }

    AsyncFunction("prepareDocuments") Coroutine { ->
      withContext(Dispatchers.IO) {
        val target = File(context.cacheDir, "safe-documents").apply { mkdirs() }
        for (name in requireNotNull(context.assets.list("safe-documents"))) {
          context.assets.open("safe-documents/$name").use { input -> File(target, name).writeBytes(input.readBytes()) }
        }
        // Heavy documents are not in the package: the tests on an emulator place them here.
        requireNotNull(target.listFiles()).associate { it.name.removeSuffix(".pdf") to it.path }
      }
    }

    /** Time to get the isolated process, then to start PDFium in it. Always a new process. */
    AsyncFunction("start") Coroutine { -> safe { SafePdf.disconnect(); SafePdf.connect() } }
    AsyncFunction("info") Coroutine { path: String ->
      val needed = SafePdf.visiting()
      safe { SafePdf.info(path, needed) }
    }
    AsyncFunction("close") Coroutine { ->
      SafePdf.leave()
      safe { SafePdf.close() }
    }

    /** For the tests: from now on, notes every moment when the main thread could not answer. */
    Function("watchMain") {
      val main = Handler(Looper.getMainLooper())
      var last = SystemClock.uptimeMillis()
      main.post(object : Runnable {
        override fun run() {
          val now = SystemClock.uptimeMillis()
          val pause = now - last - WATCH_MS
          last = now
          if (pause >= 100) SafeSession.note("main thread paused $pause ms")
          main.postDelayed(this, WATCH_MS)
        }
      })
      Unit
    }
    AsyncFunction("limits") Coroutine { path: String -> safe { SafePdf.limits(path) } }

    AsyncFunction("draw") Coroutine { path: String, index: Int, width: Int, name: String ->
      safe {
        val bitmap = SafePdf.render(path, index, width)
        SafePdf.close()
        val file = File(File(context.getExternalFilesDir(null), "pdfium").apply { mkdirs() }, "$name.png")
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        bitmap.recycle()
        file.path
      }
    }

    /** From nothing to the image of page 1, then the closing: the "firstPage" of the audit. The process is already there. */
    AsyncFunction("firstPage") Coroutine { path: String, width: Int ->
      safe {
        SafePdf.connect()
        SafePdf.close()
        ms {
          SafePdf.info(path)
          SafePdf.render(path, 0, width).recycle()
          SafePdf.close()
        }
      }
    }

    /** For each page: whole time, and the part spent by PDFium. The rest is the price of the separation. */
    AsyncFunction("pages") Coroutine { path: String, pages: List<Int>, width: Int ->
      safe {
        SafePdf.info(path)
        val found = pages.map { listOf(ms { SafePdf.render(path, it - 1, width).recycle() }, SafePdf.lastDrawing) }
        SafePdf.close()
        found
      }
    }

    /** Percentage of pixels that are not exactly those of direct PDFium. */
    AsyncFunction("different") Coroutine { path: String, index: Int, width: Int ->
      val direct = withContext(Pdfium.dispatcher) { coded { Pdfium.render(path, index, width).also { Pdfium.close() } } }
      safe {
        val isolated = SafePdf.render(path, index, width).also { SafePdf.close() }
        val size = direct.width * direct.height
        val a = IntArray(size).also { direct.getPixels(it, 0, direct.width, 0, 0, direct.width, direct.height) }
        val b = IntArray(size).also { isolated.getPixels(it, 0, direct.width, 0, 0, direct.width, direct.height) }
        direct.recycle()
        isolated.recycle()
        (a.indices.count { a[it] != b[it] } * 100000.0 / size).roundToInt() / 1000.0
      }
    }

    /** Coloured pixels in each horizontal band of an image, to know whether a line of text is there. */
    AsyncFunction("ink") Coroutine { path: String, bands: List<List<Double>> ->
      withContext(Dispatchers.IO) {
        coded {
          val image = BitmapFactory.decodeFile(path)
          val found = bands.map { (top, bottom) ->
            (0 until image.width).sumOf { x ->
              ((top * image.height).toInt() until (bottom * image.height).toInt()).count { y ->
                val color = image.getPixel(x, y)
                Color.red(color) - Color.green(color) > 60 && abs(Color.red(color) - Color.blue(color)) < 160
              }
            }
          }
          image.recycle()
          found
        }
      }
    }

    /** A document that never ends: the error given, the time lost, then the time to show another document. */
    AsyncFunction("trap") Coroutine { trap: String, other: String, limit: Int ->
      safe {
        SafePdf.limitMs = limit.toLong()
        try {
          var code = "aucune"
          val lost = ms { try { SafePdf.render(trap, 0, 1080).recycle() } catch (error: CodedException) { code = error.code } }
          val again = ms { SafePdf.render(other, 0, 1080).recycle() }
          SafePdf.close()
          mapOf("code" to code, "lost" to lost, "again" to again)
        } finally {
          SafePdf.limitMs = SafePdf.LIMIT_MS
        }
      }
    }

    /** The other process crashes on purpose while a document is open. */
    AsyncFunction("crash") Coroutine { path: String ->
      safe {
        SafePdf.info(path)
        val code = SafePdf.crash()
        mapOf("code" to code, "again" to ms { SafePdf.render(path, 0, 1080).recycle() }).also { SafePdf.close() }
      }
    }

    /** The same trap in the application's own process, with Android's engine. The thread may never come back. */
    AsyncFunction("trapPlatform") Coroutine { path: String, seconds: Int ->
      val done = CompletableDeferred<String>()
      val start = System.nanoTime()
      PlatformPdf.run {
        done.complete(try { PlatformPdf.render(path, 0, 1080).recycle(); "dessiné" } catch (error: Throwable) { "refusé : ${error.message}" })
      }
      val answer = withTimeoutOrNull(seconds * 1000L) { done.await() }
      mapOf("answer" to (answer ?: "bloqué"), "ms" to (System.nanoTime() - start) / 1e6)
    }

    AsyncFunction("thumbnailCycle") Coroutine { sources: List<String>, width: Int ->
      safe {
        for (source in sources) for (index in 0 until SafePdf.info(source)["pages"] as Int) {
          val bitmap = SafePdf.render(source, index, width)
          File(context.cacheDir, "safe-cycle.jpg").outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 85, it) }
          bitmap.recycle()
        }
        SafePdf.close()
      }
    }

    AsyncFunction("state") Coroutine { ->
      safe {
        val (made, alive) = SafePdf.images()
        mapOf("made" to made, "alive" to alive, "service" to SafePdf.state())
      }
    }

    View(SafePageView::class) {
      Events("onRenderError", "onRecovered")
      Prop("source") { view: SafePageView, value: String -> view.source = value }
      Prop("page") { view: SafePageView, value: Int -> view.page = value }
      OnViewDidUpdateProps { view: SafePageView -> view.load() }
    }
  }
}
