package lab.probe

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.graphics.pdf.PdfRendererPreV
import android.graphics.pdf.RenderParams
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.ext.SdkExtensions
import expo.modules.kotlin.exception.CodedException
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.util.concurrent.Executors
import kotlinx.coroutines.asCoroutineDispatcher

class LabException(code: String, message: String?, cause: Throwable? = null) :
  CodedException(code, message, cause)

/** Turns every failure into a stable code. OutOfMemoryError is included on purpose. */
inline fun <T> coded(block: () -> T): T = try {
  block()
} catch (error: LabException) {
  throw error
} catch (error: FileNotFoundException) {
  throw LabException("FILE_NOT_FOUND", error.message, error)
} catch (error: SecurityException) {
  throw LabException("PASSWORD", error.message, error)
} catch (error: IOException) {
  throw LabException("INVALID", error.message, error)
} catch (error: OutOfMemoryError) {
  throw LabException("OUT_OF_MEMORY", error.message, error)
} catch (error: Exception) {
  throw LabException("OTHER", "${error.javaClass.simpleName}: ${error.message}", error)
}

/**
 * Candidate C: Android's own PDF engine, one background thread, no third-party package.
 * PdfRenderer allows one open page at a time, so everything goes through [dispatcher].
 */
object PlatformPdf {
  private val executor = Executors.newSingleThreadExecutor { Thread(it, "lab-pdf") }
  val dispatcher = executor.asCoroutineDispatcher()
  private var path = ""
  private var renderer: PdfRenderer? = null

  fun run(task: () -> Unit) = executor.execute(task)

  /** Call on [dispatcher] only. Keeps one document open. */
  private fun open(source: String): PdfRenderer {
    renderer?.let { if (path == source) return it }
    close()
    val file = ParcelFileDescriptor.open(File(source), ParcelFileDescriptor.MODE_READ_ONLY)
    val opened = try {
      PdfRenderer(file)
    } catch (error: Throwable) {
      file.close()
      throw error
    }
    path = source
    renderer = opened
    return opened
  }

  fun close() {
    renderer?.close()
    renderer = null
    path = ""
  }

  fun info(source: String): Map<String, Any> = coded {
    val pdf = open(source)
    pdf.openPage(0).use { mapOf("pages" to pdf.pageCount, "ratio" to it.height.toDouble() / it.width) }
  }

  fun render(source: String, index: Int, width: Int, print: Boolean = false): Bitmap = coded {
    open(source).openPage(index).use { page ->
      val height = (width.toLong() * page.height / page.width).toInt().coerceIn(1, 8192)
      val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      bitmap.eraseColor(Color.WHITE)
      val mode =
        if (print) PdfRenderer.Page.RENDER_MODE_FOR_PRINT else PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY
      page.render(bitmap, null, null, mode)
      bitmap
    }
  }

  /** Android receives newer PDF functions through system updates. 0 when it cannot be known. */
  fun extension(): Int =
    if (Build.VERSION.SDK_INT >= 30) SdkExtensions.getExtensionVersion(Build.VERSION_CODES.S) else 0

  /** The engine that can also draw form fields and annotations. Null where Android does not have it. */
  @Suppress("NewApi") // Checked by hand: Android 15, or extension 13 on Android 12 to 14.
  fun renderEnriched(source: String, index: Int, width: Int): Bitmap? = try {
    val extension = extension()
    val modern = Build.VERSION.SDK_INT >= 35
    if (!modern && (Build.VERSION.SDK_INT < 31 || extension < 13)) null else {
      // Text and highlight, then stamp and free text, which came with extension 18.
      val flags = if (extension >= 18) 2 or 4 or 8 or 16 else 2 or 4
      val params = RenderParams.Builder(RenderParams.RENDER_MODE_FOR_DISPLAY).setRenderFlags(flags).build()
      fun blank(w: Int, h: Int) =
        Bitmap.createBitmap(width, width * h / w, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) }
      ParcelFileDescriptor.open(File(source), ParcelFileDescriptor.MODE_READ_ONLY).use { file ->
        if (modern) PdfRenderer(file).use { pdf ->
          pdf.openPage(index).use { page ->
            blank(page.width, page.height).also { page.render(it, null, null, params) }
          }
        } else PdfRendererPreV(file).use { pdf ->
          pdf.openPage(index).use { page ->
            blank(page.width, page.height).also { page.render(it, null, null, params) }
          }
        }
      }
    }
  } catch (error: Throwable) {
    // A maker may ship an incomplete version: missing classes are Errors, not Exceptions.
    throw LabException("ENRICHED", "${error.javaClass.simpleName}: ${error.message}", error)
  }
}
