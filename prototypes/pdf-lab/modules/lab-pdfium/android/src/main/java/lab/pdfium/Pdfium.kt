package lab.pdfium

import android.graphics.Bitmap
import android.graphics.Color
import java.io.File
import java.io.FileNotFoundException
import java.lang.ref.WeakReference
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
  /** One of the two requests alone, for the audit of version 0.3.1. */
  const val ANNOTS_ONLY = 3
  const val FIELDS_ONLY = 4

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

  /** Every image made for the screen or a file, to check that none is kept. Emptied by [forget]. */
  private val made = ArrayList<WeakReference<Bitmap>>()
  private var total = 0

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
    synchronized(made) { made.add(WeakReference(bitmap)); total++ }
    if (!nativeRender(pdf, index, bitmap, mode)) {
      bitmap.recycle()
      throw LabException("PAGE", "Page ${index + 1} non dessinée")
    }
    bitmap
  }

  /** Documents, form environments and pages still open in PDFium. */
  fun counters(): List<Int> = nativeCounters().toList()

  /** Images made since the start, and those Android has not collected. Call after a collection. */
  fun images(): Pair<Int, Int> = synchronized(made) {
    made.removeAll { it.get() == null }
    total to made.size
  }

  /** Opens apart from the document in use, draws the pages and closes. All the times are in ms. */
  fun phases(source: String, pages: List<Int>, width: Int): Map<String, Any> = coded {
    val opening = DoubleArray(3)
    val pdf = nativeOpenTimed(source, opening)
    if (pdf in -8L..-1L) throw LabException("INVALID", "PDFium, erreur ${-pdf}")
    val drawing = pages.map { page ->
      val ratio = nativeRatio(pdf, page - 1)
      val bitmap = Bitmap.createBitmap(width, (width * ratio).toInt().coerceIn(1, 8192), Bitmap.Config.ARGB_8888)
      val times = DoubleArray(4)
      nativeRenderTimed(pdf, page - 1, bitmap, COMPLETE, times)
      bitmap.recycle()
      times.toList()
    }
    val start = System.nanoTime()
    nativeClose(pdf)
    mapOf("open" to opening.toList(), "pages" to drawing, "close" to (System.nanoTime() - start) / 1e6)
  }

  /** Fields whose value cannot be seen. Boxes of one group are judged together. */
  fun hiddenValues(source: String, index: Int): List<String> = coded {
    val fields = nativeFields(open(source), source, index).map { String(it, Charsets.UTF_8).split('\t') }
    val ticked = fields.filter { it[3] == "1" }.map { it[8] }.toSet()
    fields.filter { it[2] == "1" }.mapNotNull { field ->
      val box = field[0] == "2" || field[0] == "3"
      when {
        box -> if (field[8] in ticked) null else "${field[8]} : « ${field[7]} » semble non cochée"
        field[5] == "1" -> null
        field[1].toInt() and (2 or 32) != 0 -> "${field[8]} : « ${field[6]} » marquée cachée"
        else -> "${field[8]} : « ${field[6]} » invisible"
      }
    }.distinct()
  }

  /** Time taken by the first start of PDFium in this process, in ms. */
  external fun nativeStartMs(): Double
  private external fun nativeOpenTimed(path: String, times: DoubleArray): Long
  private external fun nativeRenderTimed(handle: Long, index: Int, bitmap: Bitmap, mode: Int, times: DoubleArray): Boolean
  private external fun nativeFields(handle: Long, path: String, index: Int): Array<ByteArray>
  private external fun nativeOpen(path: String): Long
  private external fun nativeClose(handle: Long)
  private external fun nativePageCount(handle: Long): Int
  private external fun nativeRatio(handle: Long, index: Int): Double
  private external fun nativeRender(handle: Long, index: Int, bitmap: Bitmap, mode: Int): Boolean
  private external fun nativeCounters(): IntArray
}
