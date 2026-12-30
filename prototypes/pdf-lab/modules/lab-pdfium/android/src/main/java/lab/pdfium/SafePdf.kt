package lab.pdfium

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.graphics.Bitmap
import android.os.IBinder
import android.os.Parcel
import android.os.ParcelFileDescriptor
import android.os.RemoteException
import android.os.SharedMemory
import java.io.File
import java.lang.ref.WeakReference
import java.nio.ByteBuffer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.asCoroutineDispatcher
import lab.probe.LabException
import lab.probe.coded

/**
 * The application's side of [SafePdfService]. It never loads PDFium. A document that takes longer
 * than [limitMs], or that ends the other process, gives an error, and the next call starts a new one.
 */
@SuppressLint("NewApi") // SharedMemory needs Android 8.1. The lab only runs on later versions.
object SafePdf {
  const val LIMIT_MS = 10_000L
  @Volatile var limitMs = LIMIT_MS
  lateinit var context: Context

  private val executor = Executors.newSingleThreadExecutor { Thread(it, "lab-safe") }
  val dispatcher = executor.asCoroutineDispatcher()
  private val guard = Executors.newSingleThreadScheduledExecutor { Thread(it, "lab-safe-guard") }

  private var connection: ServiceConnection? = null
  @Volatile private var service: IBinder? = null
  private var path = ""
  private var pages = 0
  private var memory: SharedMemory? = null
  private var pixels: ByteBuffer? = null
  /** Native time of the last page, inside the other process. */
  var lastDrawing = 0.0
    private set

  private val made = ArrayList<WeakReference<Bitmap>>()
  private var total = 0

  fun run(task: () -> Unit) = executor.execute(task)

  /** All the functions below: on [dispatcher] only. Time in ms to get the process, then to start PDFium. */
  fun connect(): List<Double> {
    if (service?.isBinderAlive == true) return listOf(0.0, 0.0)
    disconnect()
    val start = System.nanoTime()
    val ready = CountDownLatch(1)
    val link = object : ServiceConnection {
      override fun onServiceConnected(name: ComponentName, binder: IBinder) {
        if (connection === this) service = binder
        ready.countDown()
      }
      override fun onServiceDisconnected(name: ComponentName) = Unit
    }
    connection = link
    val asked = context.bindService(Intent(context, SafePdfService::class.java), link, Context.BIND_AUTO_CREATE)
    if (!asked || !ready.await(15, TimeUnit.SECONDS)) {
      disconnect()
      throw LabException("START", "Processus isolé non démarré")
    }
    val connected = (System.nanoTime() - start) / 1e6
    return listOf(connected, call(SafePdfService.START) { it.readDouble() })
  }

  /** The service ends its own process when nothing is bound to it. */
  fun disconnect() {
    connection?.let { context.unbindService(it) }
    connection = null
    service = null
    path = ""
  }

  private fun stop(binder: IBinder) {
    val data = Parcel.obtain()
    try { binder.transact(SafePdfService.DIE, data, null, IBinder.FLAG_ONEWAY) } catch (_: RemoteException) {} finally { data.recycle() }
  }

  private fun <T> call(code: Int, write: (Parcel) -> Unit = {}, read: (Parcel) -> T): T {
    if (code != SafePdfService.START) connect()
    val binder = service ?: throw LabException("START", "Processus isolé absent")
    val data = Parcel.obtain()
    val reply = Parcel.obtain()
    val late = AtomicBoolean()
    val alarm = guard.schedule({ late.set(true); stop(binder) }, limitMs, TimeUnit.MILLISECONDS)
    try {
      write(data)
      binder.transact(code, data, reply, 0)
      return when (val status = reply.readInt()) {
        SafePdfService.DONE -> read(reply)
        SafePdfService.FAILED -> throw LabException("PAGE", "Page illisible")
        // The same codes as the other engines. 4 is a password, 2 a file that cannot be read.
        else -> throw LabException(if (status == 4) "PASSWORD" else "INVALID", "PDFium, erreur $status")
      }
    } catch (error: RemoteException) {
      disconnect()
      throw if (late.get()) LabException("TIMEOUT", "Document trop long : arrêté après ${limitMs / 1000} s", error)
        else LabException("STOPPED", "Le processus isolé s’est arrêté", error)
    } finally {
      alarm.cancel(false)
      data.recycle()
      reply.recycle()
    }
  }

  private fun open(source: String) {
    if (path == source && service?.isBinderAlive == true) return
    ParcelFileDescriptor.open(File(source), ParcelFileDescriptor.MODE_READ_ONLY).use { file ->
      pages = call(SafePdfService.OPEN, { file.writeToParcel(it, 0) }) { it.readInt() }
    }
    path = source
  }

  private fun ratio(index: Int) = call(SafePdfService.RATIO, { it.writeInt(index) }) { it.readDouble() }

  fun close() {
    if (path.isNotEmpty() && service?.isBinderAlive == true) call(SafePdfService.CLOSE) {}
    path = ""
    pixels?.let { SharedMemory.unmap(it) }
    pixels = null
    memory?.close()
    memory = null
  }

  fun info(source: String): Map<String, Any> = coded {
    open(source)
    val ratio = if (pages > 0) ratio(0) else 0.0
    if (ratio <= 0) throw LabException("INVALID", "Première page illisible")
    mapOf("pages" to pages, "ratio" to ratio)
  }

  fun render(source: String, index: Int, width: Int, mode: Int = Pdfium.COMPLETE): Bitmap = coded {
    open(source)
    val ratio = ratio(index)
    if (ratio <= 0) throw LabException("PAGE", "Page ${index + 1} illisible")
    val height = (width * ratio).toInt().coerceIn(1, 8192)
    val size = width * height * 4
    if ((memory?.size ?: 0) < size) {
      pixels?.let { SharedMemory.unmap(it) }
      memory?.close()
      memory = SharedMemory.create("page", size).also { pixels = it.mapReadOnly() }
    }
    lastDrawing = call(SafePdfService.RENDER, { data ->
      intArrayOf(index, width, height, mode).forEach(data::writeInt)
      requireNotNull(memory).writeToParcel(data, 0)
    }) { it.readDouble() }
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val source4 = requireNotNull(pixels)
    source4.position(0).limit(size)
    bitmap.copyPixelsFromBuffer(source4)
    source4.clear()
    synchronized(made) { made.add(WeakReference(bitmap)); total++ }
    bitmap
  }

  /** Process number, total MB, native KB, then documents, fields and pages open in the other process. */
  fun state(): List<Int> = coded { call(SafePdfService.STATE) { requireNotNull(it.createIntArray()).toList() } }

  fun limits(document: String): List<String> = coded {
    call(SafePdfService.LIMITS, { it.writeString(document) }) { requireNotNull(it.createStringArrayList()) }
  }

  /** Makes the other process crash, as a dangerous document could. */
  fun crash(): String = try {
    call(SafePdfService.CRASH) {}
    "aucune"
  } catch (error: LabException) {
    error.code
  }

  fun images(): Pair<Int, Int> = synchronized(made) {
    made.removeAll { it.get()?.isRecycled != false }
    total to made.size
  }
}
