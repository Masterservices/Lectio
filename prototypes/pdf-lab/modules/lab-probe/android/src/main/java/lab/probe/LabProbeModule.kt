package lab.probe

import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Rect
import android.os.Build
import android.os.Debug
import android.os.Handler
import android.os.HandlerThread
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import android.view.Choreographer
import android.view.MotionEvent
import android.view.PixelCopy
import android.view.WindowManager
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import io.legere.pdfiumandroid.PdfPasswordException
import io.legere.pdfiumandroid.PdfiumCore
import java.io.BufferedOutputStream
import java.io.File
import java.io.OutputStream
import kotlin.math.abs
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

private const val SCAN_PAGES = 100
private const val COLUMN = 240

/** Measures what is really on the screen, the main thread and memory. For the prototype only. */
class LabProbeModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext)
  private val activity: Activity get() = requireNotNull(appContext.currentActivity)
  private val copyHandler by lazy { Handler(HandlerThread("lab-copy").apply { start() }.looper) }
  private val copyDispatcher by lazy { copyHandler.asCoroutineDispatcher() }
  private val store by lazy { context.getSharedPreferences("lab", Context.MODE_PRIVATE) }
  @Volatile private var monitor: Monitor? = null

  override fun definition() = ModuleDefinition {
    Name("LabProbe")

    Function("now") { SystemClock.uptimeMillis().toDouble() }
    Function("log") { text: String -> Log.i("PDFLAB", text); Unit }
    // commit() writes before returning, so the journal survives a crash of the next step.
    Function("save") { key: String, value: String -> store.edit().putString(key, value).commit() }
    Function("load") { key: String -> store.getString(key, null) }

    Function("device") {
      val memory = ActivityManager.MemoryInfo()
      val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      manager.getMemoryInfo(memory)
      mapOf(
        "maker" to Build.MANUFACTURER, "model" to Build.MODEL, "android" to Build.VERSION.RELEASE,
        "api" to Build.VERSION.SDK_INT, "build" to Build.DISPLAY, "abi" to Build.SUPPORTED_ABIS.first(),
        "ramMb" to (memory.totalMem / 1_048_576).toInt(), "heapMb" to manager.memoryClass
      )
    }

    AsyncFunction("prepareDocuments") Coroutine { -> withContext(Dispatchers.IO) { prepareDocuments() } }
    AsyncFunction("memory") Coroutine { -> withContext(Dispatchers.IO) { settledMemory() } }

    /** Waits until [page] is really visible. Returns the time it was seen, or null. */
    AsyncFunction("awaitPage") Coroutine { page: Int, timeout: Int ->
      val end = SystemClock.uptimeMillis() + timeout
      var seen: Double? = null
      while (seen == null && SystemClock.uptimeMillis() < end) {
        if (page in visiblePages()) seen = SystemClock.uptimeMillis().toDouble() else delay(6)
      }
      seen
    }
    AsyncFunction("visiblePages") Coroutine { -> visiblePages() }

    AsyncFunction("startMonitor") Coroutine { watchBlank: Boolean ->
      withContext(Dispatchers.Main) {
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        monitor?.stop()
        monitor = Monitor(watchBlank).also { it.start() }
      }
    }
    AsyncFunction("stopMonitor") Coroutine { ->
      withContext(Dispatchers.Main) { monitor?.stop().also { monitor = null } }
    }
    AsyncFunction("swipe") Coroutine { up: Boolean -> withContext(Dispatchers.Main) { swipe(up) } }

    AsyncFunction("platformInfo") Coroutine { path: String ->
      withContext(PlatformPdf.dispatcher) { PlatformPdf.info(path) }
    }
    AsyncFunction("platformThumbnail") Coroutine { path: String, index: Int, width: Int ->
      withContext(PlatformPdf.dispatcher) { saveJpeg(PlatformPdf.render(path, index, width)) }
    }
    AsyncFunction("platformClose") Coroutine { -> withContext(PlatformPdf.dispatcher) { PlatformPdf.close() } }
    AsyncFunction("pdfiumThumbnail") Coroutine { path: String, index: Int, width: Int ->
      withContext(Dispatchers.IO) { saveJpeg(pdfiumRender(path, index, width)) }
    }
    /** Reads a thumbnail back: size, page seen in its band, and whether it is blank. */
    AsyncFunction("inspectImage") Coroutine { path: String ->
      withContext(Dispatchers.IO) { inspectImage(path) }
    }

    View(LabPageView::class) {
      Events("onRenderError")
      Prop("source") { view: LabPageView, value: String -> view.source = value }
      Prop("page") { view: LabPageView, value: Int -> view.page = value }
      OnViewDidUpdateProps { view: LabPageView -> view.load() }
    }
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

  // --- Main thread and memory ---

  private inner class Monitor(private val watchBlank: Boolean) : Choreographer.FrameCallback {
    private val scope = CoroutineScope(Dispatchers.IO + Job())
    private val started = SystemClock.uptimeMillis()
    private var last = 0L
    private var frames = 0
    private var late = 0
    private var worst = 0L
    private var frozen = 0L
    @Volatile private var peak = 0
    @Volatile private var samples = 0
    @Volatile private var blank = 0

    fun start() {
      Choreographer.getInstance().postFrameCallback(this)
      scope.launch { while (isActive) { peak = maxOf(peak, pssMb()); delay(250) } }
      if (watchBlank) scope.launch {
        while (isActive) {
          val none = visiblePages().isEmpty()
          samples++
          if (none) blank++
          delay(60)
        }
      }
    }

    override fun doFrame(now: Long) {
      if (last != 0L) {
        val gap = (now - last) / 1_000_000
        frames++
        worst = maxOf(worst, gap)
        if (gap > 34) late++
        if (gap > 100) frozen += gap
      }
      last = now
      if (monitor === this) Choreographer.getInstance().postFrameCallback(this)
    }

    fun stop(): Map<String, Int> {
      scope.coroutineContext[Job]?.cancel()
      return mapOf(
        "ms" to (SystemClock.uptimeMillis() - started).toInt(), "frames" to frames, "late" to late,
        "worstMs" to worst.toInt(), "frozenMs" to frozen.toInt(), "peakMb" to peak,
        "samples" to samples, "blank" to blank
      )
    }
  }

  private fun pssMb(): Int = Debug.MemoryInfo().also { Debug.getMemoryInfo(it) }.totalPss / 1024

  private suspend fun settledMemory(): Int {
    repeat(2) {
      Runtime.getRuntime().gc()
      System.runFinalization()
      delay(250)
    }
    return pssMb()
  }

  private suspend fun swipe(up: Boolean) {
    val view = activity.window.decorView
    val (from, to) = if (up) 0.75f to 0.30f else 0.30f to 0.75f
    val down = SystemClock.uptimeMillis()
    fun send(action: Int, part: Float) {
      val y = view.height * (from + (to - from) * part)
      val event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, view.width * 0.5f, y, 0)
      activity.dispatchTouchEvent(event)
      event.recycle()
    }
    send(MotionEvent.ACTION_DOWN, 0f)
    for (step in 1..8) {
      delay(12)
      send(MotionEvent.ACTION_MOVE, step / 8f)
    }
    send(MotionEvent.ACTION_UP, 1f)
  }

  // --- Images ---

  private fun saveJpeg(bitmap: Bitmap): String = coded {
    val file = File.createTempFile("lab", ".jpg", File(context.cacheDir, "thumbs").apply { mkdirs() })
    file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 80, it) }
    bitmap.recycle()
    file.path
  }

  private fun pdfiumRender(path: String, index: Int, width: Int): Bitmap = coded {
    ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY).use { file ->
      val document = try {
        PdfiumCore(context).newDocument(file)
      } catch (error: PdfPasswordException) {
        throw LabException("PASSWORD", error.message, error)
      }
      document.use { pdf ->
        pdf.openPage(index).use { page ->
          val height = (width.toLong() * page.getPageHeightPoint() / page.getPageWidthPoint()).toInt().coerceIn(1, 8192)
          val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
          bitmap.eraseColor(Color.WHITE)
          page.renderPageBitmap(bitmap, 0, 0, width, height)
          bitmap
        }
      }
    }
  }

  private fun inspectImage(path: String): Map<String, Any?> = coded {
    val file = File(path.removePrefix("file://"))
    val bitmap = BitmapFactory.decodeFile(file.path) ?: throw LabException("BAD_IMAGE", "Cannot decode")
    var ink = 0
    for (y in 0 until bitmap.height step 4) for (x in 0 until bitmap.width step 4) {
      if (Color.green(bitmap.getPixel(x, y)) < 200) ink++
    }
    val result = mapOf(
      "width" to bitmap.width, "height" to bitmap.height, "blank" to (ink == 0),
      "page" to pageOf(bitmap.getPixel(bitmap.width * 3 / 100, bitmap.height / 2))
    )
    bitmap.recycle()
    file.delete()
    result
  }

  // --- Test documents ---

  private fun prepareDocuments(): Map<String, String> {
    val folder = File(context.cacheDir, "documents").apply { mkdirs() }
    val names = requireNotNull(context.assets.list("pdf"))
    for (name in names.filter { it.endsWith(".pdf") }) {
      context.assets.open("pdf/$name").use { input ->
        File(folder, name).outputStream().use { input.copyTo(it) }
      }
    }
    val scan = File(folder, "scan.pdf")
    if (!scan.exists()) {
      val draft = File(folder, "scan.tmp")
      val images = listOf("scan-1.jpg", "scan-2.jpg").map { name ->
        context.assets.open("pdf/$name").use { it.readBytes() }
      }
      BufferedOutputStream(draft.outputStream(), 1 shl 16).use { writeScan(it, images) }
      draft.renameTo(scan)
    }
    return (names.filter { it.endsWith(".pdf") } + "scan.pdf" + "absent.pdf")
      .associateWith { File(folder, it).path }
  }

  /** A PDF of full-page 300 dpi images, about 90 MB: too large to ship in the application file. */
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
