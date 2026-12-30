package lab.pdfium

import android.content.res.AssetManager
import java.nio.ByteBuffer

/** The native calls of the isolated process. Never loaded by the application itself. */
object SafeCore {
  init {
    System.loadLibrary("labsafe")
  }

  external fun nativeStart(assets: AssetManager)
  /** Status: the four numbers of ceiling.h. */
  external fun nativeCeiling(status: ByteBuffer, bytes: Long)
  external fun nativeOpen(file: Int): Long
  external fun nativeClose(handle: Long)
  external fun nativePageCount(handle: Long): Int
  external fun nativeRatio(handle: Long, index: Int): Double
  external fun nativeRender(handle: Long, index: Int, pixels: ByteBuffer, width: Int, height: Int, mode: Int): Boolean
  external fun nativeCounters(): IntArray
  external fun nativePurge()
  external fun nativeCrash()
}
