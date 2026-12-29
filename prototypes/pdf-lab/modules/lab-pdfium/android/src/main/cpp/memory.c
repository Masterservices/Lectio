#include <dlfcn.h>
#include <jni.h>

/* Gives back to Android the memory that is free but kept for later, so that what remains is really used.
 * A separate library: it must not load PDFium in the process of another engine. */
JNIEXPORT jboolean JNICALL Java_lab_pdfium_LabFinalModule_nativePurge(JNIEnv* env, jobject self) {
  int (*mallopt)(int, int) = dlsym(RTLD_DEFAULT, "mallopt");
  /* M_PURGE_ALL since Android 14, M_PURGE since Android 9. */
  return mallopt && (mallopt(-104, 0) | mallopt(-101, 0)) ? JNI_TRUE : JNI_FALSE;
}
