package lab.pdfium

import android.graphics.Bitmap
import android.graphics.Color
import java.io.File
import java.io.FileNotFoundException
import java.util.concurrent.Executors
import kotlinx.coroutines.asCoroutineDispatcher
import lab.probe.LabException
import lab.probe.coded

/**
 * PDFium called directly, in this application's own copy. Organised like engine C, so that only the
 * drawing differs. PDFium works on one thread at a time: everything goes through [dispatcher].
 * The native library is loaded at the first use, so it does not weigh on the runs of A and C.
 */
object Pdfium {
  const val VERSION = "8230"
  const val COMPLETE = 0
  const val PRINT = 1
  /** What Android 12 and 14 ask of PDFium. Separates a missing option from a different version. */
  const val PLAIN = 2

  /**
   * PDFium keeps the data of every page it has read until the document is closed: about 0.8 MB for
   * each scanned page. Reopening costs less than 1 ms on the test files, so it bounds the memory.
   */
  private const val PAGES_BEFORE_REOPENING = 8

  init {
    System.loadLibrary("labpdfium")
  }

  private val executor = Executors.newSingleThreadExecutor { Thread(it, "lab-pdfium") }
  val dispatcher = executor.asCoroutineDispatcher()
  private var path = ""
  private var handle = 0L
  private var drawn = 0

  fun run(task: () -> Unit) = executor.execute(task)

  /** Call on [dispatcher] only. Keeps one document open. */
  private fun open(source: String): Long {
    if (handle != 0L && path == source) return handle
    close()
    if (!File(source).exists()) throw FileNotFoundException(source)
    val opened = nativeOpen(source)
    if (opened in -8L..-1L) {
      // The same codes as engine C. 4 is a password, 2 a file that cannot be read.
      throw LabException(if (opened == -4L) "PASSWORD" else "INVALID", "PDFium, erreur ${-opened}")
    }
    path = source
    handle = opened
    return opened
  }

  fun close() {
    if (handle != 0L) nativeClose(handle)
    handle = 0L
    path = ""
    drawn = 0
  }

  fun info(source: String): Map<String, Any> = coded {
    val pdf = open(source)
    val pages = nativePageCount(pdf)
    val ratio = if (pages > 0) nativeRatio(pdf, 0) else 0.0
    if (ratio <= 0) throw LabException("INVALID", "Première page illisible")
    mapOf("pages" to pages, "ratio" to ratio)
  }

  fun render(source: String, index: Int, width: Int, mode: Int = COMPLETE): Bitmap = coded {
    if (drawn >= PAGES_BEFORE_REOPENING) close()
    val pdf = open(source)
    val ratio = nativeRatio(pdf, index)
    if (ratio <= 0) throw LabException("PAGE", "Page ${index + 1} illisible")
    val height = (width * ratio).toInt().coerceIn(1, 8192)
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    bitmap.eraseColor(Color.WHITE)
    drawn++
    if (!nativeRender(pdf, index, bitmap, mode)) {
      bitmap.recycle()
      throw LabException("PAGE", "Page ${index + 1} non dessinée")
    }
    bitmap
  }

  /** Documents, form environments and pages still open in PDFium. */
  fun counters(): List<Int> = nativeCounters().toList()

  private external fun nativeOpen(path: String): Long
  private external fun nativeClose(handle: Long)
  private external fun nativePageCount(handle: Long): Int
  private external fun nativeRatio(handle: Long, index: Int): Double
  private external fun nativeRender(handle: Long, index: Int, bitmap: Bitmap, mode: Int): Boolean
  private external fun nativeCounters(): IntArray
}
