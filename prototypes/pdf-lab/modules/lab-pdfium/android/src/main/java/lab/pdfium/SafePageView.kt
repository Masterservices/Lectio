package lab.pdfium

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import lab.probe.LabException

/** Like PdfiumPageView, with the isolated engine. Its image is erased at once, without waiting for Android. */
class SafePageView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onRenderError by EventDispatcher()
  var source = ""
  var page = 0
  private var bitmap: Bitmap? = null
  @Volatile private var request = 0
  private var shown = ""
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
  private val frame = Rect()

  init {
    setWillNotDraw(false)
    setBackgroundColor(Color.WHITE)
  }

  fun load() {
    if (width == 0 || source.isEmpty() || !isAttachedToWindow) return
    val wanted = "$source#$page#$width"
    if (wanted == shown) return
    shown = wanted
    erase()
    val id = ++request
    val (path, index, pixels) = Triple(source, page, width)
    SafePdf.run {
      if (id != request) return@run
      try {
        val drawn = SafePdf.render(path, index, pixels)
        // The view may have left the screen meanwhile: post would then keep the image for later.
        if (id != request) drawn.recycle()
        else handler?.post { if (id == request) show(drawn) else drawn.recycle() } ?: drawn.recycle()
      } catch (error: LabException) {
        handler?.post { onRenderError(mapOf("code" to error.code, "page" to index + 1)) }
      }
    }
  }

  private fun show(drawn: Bitmap) {
    erase()
    bitmap = drawn
    invalidate()
  }

  private fun erase() {
    bitmap?.recycle()
    bitmap = null
    invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val image = bitmap ?: return
    val scale = minOf(width.toFloat() / image.width, height.toFloat() / image.height)
    frame.set(0, 0, (image.width * scale).toInt(), (image.height * scale).toInt())
    canvas.drawBitmap(image, null, frame, paint)
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    load()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    load()
  }

  override fun onDetachedFromWindow() {
    request++
    erase()
    shown = ""
    super.onDetachedFromWindow()
  }
}
