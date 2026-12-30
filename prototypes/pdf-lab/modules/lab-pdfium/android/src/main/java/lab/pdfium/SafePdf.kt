package lab.pdfium

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.os.Parcel
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import java.io.File
import java.io.IOException
import java.lang.ref.WeakReference
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.asCoroutineDispatcher
import lab.pdfium.SafeSession.Companion.note
import lab.probe.LabException
import lab.probe.coded

/**
 * The application's side of [SafePdfService]. It never loads PDFium. A document that takes too long, needs too much
 * memory, or ends the other process, gives an error; that process is ended from here, and the next call starts another.
 */
@SuppressLint("NewApi") // SharedMemory needs Android 8.1. The lab only runs on later versions.
object SafePdf {
  const val LIMIT_MS = 10_000L
  /** What PDFium may hold at once. The heaviest document of the lab that is not a trap needs 175 MB. */
  const val CEILING = 256L shl 20
  /** Codes after which the process is no longer used. */
  private val INTERRUPTIONS = setOf("STOPPED", "TIMEOUT", "FROZEN", "MEMORY", "START", "CANCELLED")
  /** Within a minute: more ends than this, and nothing is tried again unless the person asks. */
  private const val RETRIES_PER_MINUTE = 8
  private const val IDLE_RESTARTS_PER_MINUTE = 3
  /** While a document is on the screen, the process is asked this often whether it still answers. */
  private const val WATCH_S = 5L
  private const val MOST_PAGES = 0xFFFFF // The limit of PDFium itself.

  @Volatile var limitMs = LIMIT_MS
  lateinit var context: Context

  private val executor = Executors.newSingleThreadScheduledExecutor { Thread(it, "lab-safe") }
    .also { it.scheduleWithFixedDelay(::watch, WATCH_S, WATCH_S, TimeUnit.SECONDS) }
  val dispatcher = executor.asCoroutineDispatcher()

  private var session: SafeSession? = null
  /** What the person is reading. Known here, whatever happens to the other process. */
  private var reading = ""
  private val ends = ArrayDeque<Long>()
  /** Whether the request being answered is still of use to someone. */
  private var needed: () -> Boolean = { true }
  /** Changes when a document is left, even while a request is running. */
  @Volatile private var visit = 0
  /** Native time of the last page, inside the other process. */
  var lastDrawing = 0.0
    private set

  private val made = ArrayList<WeakReference<Bitmap>>()
  private var total = 0

  fun run(task: () -> Unit) = executor.execute(task)

  /** All the functions below: on [dispatcher] only. Time in ms to get the process, then to start PDFium. */
  fun connect(): List<Double> {
    session?.let { if (it.alive) return listOf(0.0, 0.0) else drop(it, "STOPPED") }
    val fresh = SafeSession(context) { lost -> executor.execute { recover(lost) } }
    session = fresh
    return attempt(fresh) { fresh.start(CEILING) }
  }

  private fun connected(): SafeSession {
    connect()
    return requireNotNull(session)
  }

  private fun <T> attempt(on: SafeSession, task: () -> T): T = try {
    task()
  } catch (error: LabException) {
    if (error.code in INTERRUPTIONS) drop(on, error.code)
    throw error
  }

  private fun <T> call(on: SafeSession, code: Int, write: (Parcel) -> Unit = {}, read: (Parcel) -> T): T =
    attempt(on) { on.call(code, limitMs, write = write, needed = needed, read = read) }

  private fun drop(old: SafeSession, why: String) {
    if (session !== old) return
    session = null
    if (why != "CANCELLED") synchronized(ends) { ends.addLast(SystemClock.elapsedRealtime()) }
    old.end(why)
  }

  private fun recentEnds(): Int = synchronized(ends) {
    while (ends.isNotEmpty() && ends.first() < SystemClock.elapsedRealtime() - 60_000) ends.removeFirst()
    ends.size
  }

  /** Whether an interrupted request may be sent once more without the person asking. */
  fun mayRetry(code: String) = code in INTERRUPTIONS && code != "CANCELLED" && recentEnds() <= RETRIES_PER_MINUTE

  /** The process ended while nothing was asked of it. The document is opened again, so that the next page is ready. */
  private fun recover(lost: SafeSession) {
    if (session !== lost) return // Already seen by the request that was waiting.
    drop(lost, "STOPPED, at rest")
    reopen()
  }

  /** A process frozen while nobody asks for a page gives no other sign: without this, it would stay until the next page. */
  private fun watch() {
    val on = session
    if (on == null || !on.alive || !shown()) return
    try {
      call(on, SafePdfService.PING) {}
    } catch (error: LabException) {
      if (error.code in INTERRUPTIONS) reopen()
    }
  }

  private fun shown(): Boolean {
    val state = ActivityManager.RunningAppProcessInfo().also(ActivityManager::getMyMemoryState)
    return reading.isNotEmpty() && state.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE
  }

  private fun reopen() {
    if (!shown()) return
    if (recentEnds() > IDLE_RESTARTS_PER_MINUTE) return note("too many ends: waiting for the next page")
    try {
      val fresh = whileNeeded(visiting()) { open(reading) }
      note("session ${fresh.number}: document open again, at rest")
    } catch (error: LabException) {
      note("document not open again: ${error.code}")
    } catch (error: IOException) { // The file is no longer there.
      note("document not open again: ${error.javaClass.simpleName}")
    }
  }

  /** Ends the process on purpose. */
  fun disconnect() {
    session?.end("closed")
    session = null
  }

  private fun open(source: String): SafeSession {
    val on = connected()
    if (on.document == source) return on
    on.document = ""
    ParcelFileDescriptor.open(File(source), ParcelFileDescriptor.MODE_READ_ONLY).use { file ->
      note("session ${on.number}: opening")
      on.pages = call(on, SafePdfService.OPEN, { file.writeToParcel(it, 0) }) { it.readInt() }
    }
    if (on.pages !in 0..MOST_PAGES) throw LabException("INVALID", "Nombre de pages impossible")
    on.document = source
    return on
  }

  private fun ratio(on: SafeSession, index: Int): Double =
    call(on, SafePdfService.RATIO, { it.writeInt(index) }) { it.readDouble() }.let { if (it.isFinite() && it > 0) it else 0.0 }

  private fun <T> whileNeeded(test: () -> Boolean, task: () -> T): T {
    needed = test
    return try { task() } finally { needed = { true } }
  }

  /** On any thread, as soon as the document is left: what is being prepared for it is abandoned. Then [close]. */
  fun leave() { visit++ }

  /** On any thread, when the document is asked for: true until it is left. */
  fun visiting(): () -> Boolean {
    val current = visit
    return { current == visit }
  }

  fun close() {
    reading = ""
    val on = session ?: return
    if (on.document.isNotEmpty() && on.alive) call(on, SafePdfService.CLOSE) {}
    on.document = ""
    on.dropImage()
  }

  /** Opens the document to read. If the process ends meanwhile, one other attempt is made. */
  fun info(source: String, needed: () -> Boolean = { true }): Map<String, Any> = coded { whileNeeded(needed) {
    try {
      describe(source)
    } catch (error: LabException) {
      if (!mayRetry(error.code)) throw error
      note("opening again after ${error.code}")
      describe(source)
    }
  } }

  private fun describe(source: String): Map<String, Any> {
    val on = open(source)
    val ratio = if (on.pages > 0) ratio(on, 0) else 0.0
    if (ratio <= 0) throw LabException("INVALID", "Première page illisible")
    reading = source
    return mapOf("pages" to on.pages, "ratio" to ratio)
  }

  fun render(source: String, index: Int, width: Int, needed: () -> Boolean): Bitmap =
    whileNeeded(needed) { render(source, index, width) }

  fun render(source: String, index: Int, width: Int, mode: Int = Pdfium.COMPLETE): Bitmap = coded {
    val on = open(source)
    val ratio = ratio(on, index)
    if (ratio <= 0) throw LabException("PAGE", "Page ${index + 1} illisible")
    val height = (width * ratio).toInt().coerceIn(1, 8192)
    val size = width * height * 4
    val memory = on.image(size)
    lastDrawing = call(on, SafePdfService.RENDER, { data ->
      intArrayOf(index, width, height, mode).forEach(data::writeInt)
      memory.writeToParcel(data, 0)
    }) { it.readDouble() }
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val drawn = requireNotNull(on.pixels)
    drawn.position(0).limit(size)
    bitmap.copyPixelsFromBuffer(drawn)
    drawn.clear()
    synchronized(made) { made.add(WeakReference(bitmap)); total++ }
    bitmap
  }

  /** Process number, total MB, native KB, then documents, fields and pages open in the other process. */
  fun state(): List<Int> = coded { call(connected(), SafePdfService.STATE) { requireNotNull(it.createIntArray()).toList() } }

  fun limits(document: String): List<String> = coded {
    call(connected(), SafePdfService.LIMITS, { it.writeString(document) }) { requireNotNull(it.createStringArrayList()) }
  }

  /** Makes the other process crash, as a dangerous document could. */
  fun crash(): String = try {
    call(connected(), SafePdfService.CRASH) {}
    "aucune"
  } catch (error: LabException) {
    error.code
  }

  fun images(): Pair<Int, Int> = synchronized(made) {
    made.removeAll { it.get()?.isRecycled != false }
    total to made.size
  }
}
