package lab.probe

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/** Shows one page. It is drawn in the background and dropped when the view leaves the screen. */
class LabPageView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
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
    bitmap = null
    invalidate()
    val id = ++request
    val (path, index, pixels) = Triple(source, page, width)
    PlatformPdf.run {
      if (id != request) return@run
      try {
        val drawn = PlatformPdf.render(path, index, pixels)
        post {
          if (id == request) {
            bitmap = drawn
            invalidate()
          }
        }
      } catch (error: LabException) {
        post { onRenderError(mapOf("code" to error.code, "page" to index + 1)) }
      }
    }
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val image = bitmap ?: return
    // Pages of another shape are fitted, never stretched.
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
    bitmap = null
    shown = ""
    super.onDetachedFromWindow()
  }
}
