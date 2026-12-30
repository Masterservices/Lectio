package lab.pdfium

import android.app.Service
import android.content.Intent
import android.os.Binder
import android.os.Debug
import android.os.IBinder
import android.os.Parcel
import android.os.ParcelFileDescriptor
import android.os.Process
import android.os.RemoteException
import android.os.SharedMemory
import android.system.Os
import android.system.OsConstants
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * PDFium in a process of its own, which Android isolates: no file, no permission, no data of the
 * application. It receives a document already open, and draws in a memory shared for one page.
 */
class SafePdfService : Service() {
  companion object {
    const val START = 1
    const val OPEN = 2
    const val RATIO = 3
    const val RENDER = 4
    const val CLOSE = 5
    const val STATE = 6
    const val LIMITS = 7
    const val CRASH = 8
    /** From here to the application. */
    const val ANSWER = 9
    const val PING = 10
    private const val SIGN_MS = 200L
    const val DONE = 0
    const val FAILED = -1
    /** This process holds no document, whatever the application believes. */
    const val LOST = -2
    /** The same rule as [Pdfium]: PDFium keeps every page read until the document is closed. */
    private const val PAGES_BEFORE_REOPENING = 8
  }

  private var file: ParcelFileDescriptor? = null
  private var handle = 0L
  private var drawn = 0

  private var status: ByteBuffer? = null
  private val signs = Object()
  private var busy = false

  /** While something is asked, shows the application that this process is still running. */
  private val pulse = Thread({
    while (true) {
      synchronized(signs) {
        while (!busy) signs.wait()
        status?.let { it.putInt(0, it.getInt(0) + 1) }
      }
      Thread.sleep(SIGN_MS)
    }
  }, "pulse").apply { isDaemon = true }

  private fun busy(value: Boolean) = synchronized(signs) {
    busy = value
    signs.notifyAll()
  }

  /** The application never waits inside a call: it gives a binder to receive the answer. */
  override fun onBind(intent: Intent): IBinder = object : Binder() {
    override fun onTransact(code: Int, data: Parcel, reply: Parcel?, flags: Int): Boolean {
      if (code !in START..CRASH && code != PING) return super.onTransact(code, data, reply, flags)
      val asker = data.readStrongBinder() ?: return false
      val result = Parcel.obtain()
      synchronized(this@SafePdfService) {
        busy(true)
        try {
          answer(code, data, result)
        } catch (error: Throwable) {
          if (error is OutOfMemoryError) status?.putInt(4, 1)
          result.setDataPosition(0)
          result.setDataSize(0)
          result.writeInt(FAILED)
        } finally {
          busy(false)
        }
      }
      try {
        asker.transact(ANSWER, result, null, IBinder.FLAG_ONEWAY)
      } catch (_: RemoteException) {
        // The application is gone. Android ends this process too.
      } finally {
        result.recycle()
      }
      return true
    }
  }

  private fun answer(code: Int, data: Parcel, reply: Parcel) {
    if (handle == 0L && code in RATIO..RENDER) return reply.writeInt(LOST)
    when (code) {
      START -> {
        val shared = SharedMemory.CREATOR.createFromParcel(data)
        val ceiling = data.readLong()
        val start = System.nanoTime()
        SafeCore.nativeStart(assets)
        val mapped = shared.mapReadWrite().order(ByteOrder.nativeOrder())
        shared.close()
        SafeCore.nativeCeiling(mapped, ceiling)
        status = mapped
        if (!pulse.isAlive) pulse.start()
        reply.writeInt(DONE)
        reply.writeInt(Process.myPid())
        reply.writeDouble((System.nanoTime() - start) / 1e6)
      }
      PING -> reply.writeInt(DONE)
      OPEN -> {
        close()
        file = ParcelFileDescriptor.CREATOR.createFromParcel(data)
        val error = open()
        reply.writeInt(error)
        if (error == DONE) reply.writeInt(SafeCore.nativePageCount(handle)) else close()
      }
      RATIO -> {
        reply.writeInt(DONE)
        reply.writeDouble(SafeCore.nativeRatio(handle, data.readInt()))
      }
      RENDER -> {
        val (index, width, height, mode) = List(4) { data.readInt() }
        val memory = SharedMemory.CREATOR.createFromParcel(data)
        if (drawn++ >= PAGES_BEFORE_REOPENING) {
          SafeCore.nativeClose(handle)
          if (open() != DONE) return reply.writeInt(LOST)
        }
        val pixels = memory.mapReadWrite()
        val start = System.nanoTime()
        val done = try {
          SafeCore.nativeRender(handle, index, pixels, width, height, mode)
        } finally {
          SharedMemory.unmap(pixels)
          memory.close()
        }
        reply.writeInt(if (done) DONE else FAILED)
        reply.writeDouble((System.nanoTime() - start) / 1e6)
      }
      CLOSE -> {
        close()
        reply.writeInt(DONE)
      }
      STATE -> {
        repeat(2) {
          Runtime.getRuntime().gc()
          System.runFinalization()
        }
        SafeCore.nativePurge()
        val info = Debug.MemoryInfo()
        Debug.getMemoryInfo(info)
        reply.writeInt(DONE)
        reply.writeIntArray(intArrayOf(Process.myPid(), info.totalPss / 1024, info.nativePss) + SafeCore.nativeCounters())
      }
      LIMITS -> {
        reply.writeInt(DONE)
        reply.writeStringList(limits(requireNotNull(data.readString())))
      }
      CRASH -> SafeCore.nativeCrash()
    }
  }

  private fun open(): Int {
    drawn = 0
    handle = SafeCore.nativeOpen(requireNotNull(file).fd)
    val error = if (handle in -8L..-1L) (-handle).toInt() else DONE
    if (error != DONE) handle = 0L
    return error
  }

  private fun close() {
    if (handle != 0L) SafeCore.nativeClose(handle)
    handle = 0L
    file?.close()
    file = null
  }

  /** Tries what a hijacked engine would try. Every line should say "refusé". */
  private fun limits(document: String): List<String> {
    fun attempt(name: String, task: () -> Unit) = "$name : " + try {
      task()
      "possible"
    } catch (error: Throwable) {
      "refusé (${error.javaClass.simpleName})"
    }
    return listOf(
      "utilisateur isolé ${Process.myUid()} : ${if (Process.isIsolated()) "oui" else "non"}",
      attempt("lire un document de l’application") { File(document).inputStream().use { check(it.read() >= 0) } },
      attempt("lister ses fichiers") { checkNotNull(File(applicationInfo.dataDir).list()) },
      attempt("y écrire") { File(applicationInfo.dataDir, "intrus").writeText("x") },
      attempt("écrire dans son cache") { File(document).resolveSibling("intrus").writeText("x") },
      attempt("créer une connexion réseau") {
        Os.close(Os.socket(OsConstants.AF_INET, OsConstants.SOCK_STREAM, 0))
      },
    )
  }

  override fun onDestroy() {
    super.onDestroy()
    Process.killProcess(Process.myPid())
  }
}
