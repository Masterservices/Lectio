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

private const val WAIT_MS = 700L

/**
 * Like PdfiumPageView, with the isolated engine. Its image is erased at once, without waiting for Android.
 * It never stays blank in silence: it shows its page, or says that it is waiting, trying again, or that it failed.
 */
class SafePageView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onRenderError by EventDispatcher()
  val onRecovered by EventDispatcher()
  var source = ""
  var page = 0
  private var bitmap: Bitmap? = null
  @Volatile private var request = 0
  private var shown = ""
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
  private val frame = Rect()
  private val waiting = Paint().apply { color = Color.rgb(241, 239, 246) }
  private var message = ""
  private var failed = false
  private val words = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.rgb(74, 69, 86)
    textAlign = Paint.Align.CENTER
    textSize = 16 * resources.displayMetrics.scaledDensity
  }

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
    ask(1)
  }

  private fun ask(attempt: Int) {
    val id = ++request
    val (path, index, pixels) = Triple(source, page, width)
    isClickable = false
    if (attempt == 1) {
      say("")
      postDelayed({ if (id == request && bitmap == null && message.isEmpty()) say("Chargement de la page ${index + 1}…") }, WAIT_MS)
    }
    SafePdf.run {
      if (id != request) return@run
      try {
        val drawn = SafePdf.render(path, index, pixels) { id == request }
        // The view may have left the screen meanwhile: post would then keep the image for later.
        if (id != request) drawn.recycle()
        else handler?.post { if (id == request) show(drawn) else drawn.recycle() } ?: drawn.recycle()
      } catch (error: LabException) {
        val again = attempt == 1 && SafePdf.mayRetry(error.code)
        handler?.post { if (id == request) fail(error.code, again) }
      }
    }
  }

  /** An interrupted page is asked for once more, after the others. Then only the person decides. */
  private fun fail(code: String, again: Boolean) {
    failed = true
    onRenderError(mapOf("code" to code, "page" to page + 1, "again" to again))
    SafeSession.note("page ${page + 1}: $code, ${if (again) "asked again" else "error shown"}")
    if (again) {
      say("Reprise de la page ${page + 1}…")
      return ask(2)
    }
    val why = when (code) {
      "TIMEOUT" -> "elle demande trop de temps"
      "MEMORY" -> "elle demande trop de mémoire"
      "PAGE" -> "elle est illisible"
      else -> "le lecteur s’est interrompu"
    }
    say("Page ${page + 1} non affichée : $why.\nToucher pour réessayer.")
    setOnClickListener { ask(1) }
  }

  private fun say(text: String) {
    message = text
    contentDescription = text.ifEmpty { null }
    invalidate()
  }

  private fun show(drawn: Bitmap) {
    erase()
    bitmap = drawn
    say("")
    if (failed) {
      failed = false
      SafeSession.note("page ${page + 1}: recovered")
      onRecovered(mapOf("page" to page + 1))
    }
    invalidate()
  }

  private fun erase() {
    bitmap?.recycle()
    bitmap = null
    invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val image = bitmap ?: return explain(canvas)
    val scale = minOf(width.toFloat() / image.width, height.toFloat() / image.height)
    frame.set(0, 0, (image.width * scale).toInt(), (image.height * scale).toInt())
    canvas.drawBitmap(image, null, frame, paint)
  }

  /** Only a part of the page may be on screen: its colour and its words are the same from top to bottom. */
  private fun explain(canvas: Canvas) {
    if (message.isEmpty()) return
    // Not drawColor: the canvas is larger than this view, and the page before would be covered.
    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), waiting)
    var y = minOf(height / 3f, 6 * words.textSize)
    while (y < height) {
      message.lines().forEachIndexed { line, text -> canvas.drawText(text, width / 2f, y + line * 1.5f * words.textSize, words) }
      y += 10 * words.textSize
    }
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
    message = ""
    // A page left in error no longer matters: the line at the top must not keep its error.
    if (failed) onRecovered(mapOf("page" to page + 1))
    failed = false
    shown = ""
    super.onDetachedFromWindow()
  }
}
