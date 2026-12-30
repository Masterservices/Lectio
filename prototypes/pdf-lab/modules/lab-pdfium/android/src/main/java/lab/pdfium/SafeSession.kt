package lab.pdfium

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Binder
import android.os.Build
import android.os.IBinder
import android.os.Parcel
import android.os.RemoteException
import android.os.SharedMemory
import android.util.Log
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import lab.probe.LabException

/**
 * One isolated process, from its birth to its end. It is never used again afterwards: what was open in it is
 * forgotten with this object, so a new process can never be taken for the old one.
 *
 * No call waits for the other process: each request is sent, then this side waits by its own clock.
 */
@SuppressLint("NewApi") // As in SafePdf.
internal class SafeSession(private val context: Context, private val onLost: (SafeSession) -> Unit) {
  companion object {
    private const val TICK_MS = 50L
    /** Without any sign of life for this long, the process is frozen. A long drawing keeps giving signs. */
    const val SILENCE_MS = 5_000L
    /** A request nobody needs any more is only abandoned after this long: ending the process costs more than a normal page. */
    private const val PATIENCE_MS = 1_000L
    private const val START_MS = 15_000L
    private const val END_MS = 3_000L
    private val numbers = AtomicInteger()
    private val now = Executor { it.run() }

    fun note(text: String) {
      Log.i("LABSAFE", text)
    }
  }

  val number = numbers.incrementAndGet()
  /** The document open in this process, and its pages. Empty as long as the process has not said so. */
  var document = ""
  var pages = 0
  private var image: SharedMemory? = null
  var pixels: ByteBuffer? = null
    private set

  private val status = SharedMemory.create("status", 16)
  private val signs = status.mapReadOnly().order(ByteOrder.nativeOrder())
  @Volatile private var binder: IBinder? = null
  private val answered = CountDownLatch(1)
  private val gone = CountDownLatch(1)
  private val lost = AtomicBoolean()
  private var bound = false
  @Volatile private var waiting: Answer<*>? = null

  val alive get() = binder != null && !lost.get()
  val refused get() = signs.getInt(4) != 0
  val peakMb get() = signs.getInt(12) / 1024

  private val link = object : ServiceConnection {
    override fun onServiceConnected(name: ComponentName, service: IBinder) {
      // A second process, started again by Android itself, holds no document: it is refused.
      if (binder != null || lost.get()) return
      try {
        service.linkToDeath({ die() }, 0)
        binder = service
        answered.countDown()
      } catch (_: RemoteException) {
        die()
      }
    }
    override fun onServiceDisconnected(name: ComponentName) = die()
    override fun onBindingDied(name: ComponentName) = die()
    override fun onNullBinding(name: ComponentName) = die()
  }

  private fun die() {
    gone.countDown()
    if (!lost.compareAndSet(false, true)) return
    answered.countDown()
    waiting?.wake()
    onLost(this)
  }

  /** Time in ms to get the process, then to start PDFium in it. */
  fun start(ceiling: Long): List<Double> {
    val start = System.nanoTime()
    val intent = Intent(context, SafePdfService::class.java)
    // Not on the main thread when Android allows it: a busy screen must not delay the engine.
    bound = true // To be released in any case, as Android asks.
    val asked = if (Build.VERSION.SDK_INT >= 29) context.bindService(intent, Context.BIND_AUTO_CREATE, now, link)
      else context.bindService(intent, link, Context.BIND_AUTO_CREATE)
    if (!asked || !answered.await(START_MS, TimeUnit.MILLISECONDS) || !alive) throw LabException("START", "Processus isolé non démarré")
    val connected = (System.nanoTime() - start) / 1e6
    val (process, ready) = call(SafePdfService.START, START_MS, START_MS, {
      status.writeToParcel(it, 0)
      it.writeLong(ceiling)
    }) { it.readInt() to it.readDouble() }
    note("session $number: process $process ready")
    return listOf(connected, ready)
  }

  /** The answer comes on another thread of this process, only once, and is read there. */
  private class Answer<T>(private val read: (Parcel) -> T) : Binder() {
    private val latch = CountDownLatch(1)
    @Volatile var state: Int? = null
      private set
    var value: T? = null
      private set

    override fun onTransact(code: Int, data: Parcel, reply: Parcel?, flags: Int): Boolean {
      if (code != SafePdfService.ANSWER || latch.count == 0L) return false
      state = try {
        data.readInt().also { if (it == SafePdfService.DONE) value = read(data) }
      } catch (_: RuntimeException) {
        SafePdfService.FAILED
      }
      latch.countDown()
      return true
    }

    fun wake() = latch.countDown()
    fun await(ms: Long) = latch.await(ms, TimeUnit.MILLISECONDS)
  }

  /**
   * STOPPED, TIMEOUT, FROZEN, MEMORY, CANCELLED: the process must then be ended by [end]. Time is counted in short waits, so
   * that a pause of the whole application by Android is not taken for silence.
   */
  fun <T> call(
    code: Int,
    limitMs: Long,
    silenceMs: Long = SILENCE_MS,
    write: (Parcel) -> Unit = {},
    needed: () -> Boolean = { true },
    read: (Parcel) -> T,
  ): T {
    val answer = Answer(read)
    waiting = answer
    val data = Parcel.obtain()
    try {
      data.writeStrongBinder(answer)
      write(data)
      if (!alive || binder?.transact(code, data, null, IBinder.FLAG_ONEWAY) != true) throw stopped()
    } catch (_: RemoteException) {
      throw stopped()
    } finally {
      data.recycle()
    }
    var waited = 0L
    var silent = 0L
    var sign = signs.getInt(0)
    while (!answer.await(TICK_MS)) {
      if (lost.get()) break
      waited += TICK_MS
      val latest = signs.getInt(0)
      silent = if (latest == sign) silent + TICK_MS else 0
      sign = latest
      if (waited >= PATIENCE_MS && !needed()) throw LabException("CANCELLED", "Demande abandonnée")
      if (silent >= silenceMs) throw LabException("FROZEN", "Le processus isolé ne répond plus")
      if (waited >= limitMs) throw LabException("TIMEOUT", "Document trop long : arrêté après ${limitMs / 1000} s")
    }
    waiting = null
    val state = answer.state
    // Asked even when there is an answer: PDFium may have drawn an incomplete page without an error.
    if (refused) throw LabException("MEMORY", "Document trop lourd : mémoire refusée")
    @Suppress("UNCHECKED_CAST")
    return when (state) {
      null, SafePdfService.LOST -> throw stopped()
      SafePdfService.DONE -> answer.value as T
      SafePdfService.FAILED -> throw LabException("PAGE", "Page illisible")
      // The same codes as the other engines. 4 is a password, 2 a file that cannot be read.
      else -> throw LabException(if (state == 4) "PASSWORD" else "INVALID", "PDFium, erreur $state")
    }
  }

  private fun stopped() =
    if (refused) LabException("MEMORY", "Document trop lourd : mémoire refusée") else LabException("STOPPED", "Le processus isolé s’est arrêté")

  /** The memory in which a page is drawn. */
  fun image(size: Int): SharedMemory {
    image?.let { if (it.size >= size) return it }
    dropImage()
    return SharedMemory.create("page", size).also {
      image = it
      pixels = it.mapReadOnly()
    }
  }

  fun dropImage() {
    pixels?.let { SharedMemory.unmap(it) }
    pixels = null
    image?.close()
    image = null
  }

  /**
   * Ends the process from this side. Once nothing is bound to it, Android itself kills an isolated process: it is not
   * asked anything, so a frozen one ends too. Returns whether the end was seen.
   */
  fun end(why: String): Boolean {
    val start = System.nanoTime()
    lost.set(true)
    if (bound) context.unbindService(link)
    bound = false
    val ended = binder == null || gone.await(END_MS, TimeUnit.MILLISECONDS)
    note("session $number: ended ($why), process ${if (ended) "gone" else "STILL THERE"} after ${(System.nanoTime() - start) / 1_000_000} ms, PDFium peak $peakMb MB")
    document = ""
    dropImage()
    SharedMemory.unmap(signs)
    status.close()
    return ended
  }
}
