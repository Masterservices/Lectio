#include <android/bitmap.h>
#include <jni.h>
#include <stdint.h>

#include "core.h"

#define CALL(type, name) JNIEXPORT type JNICALL Java_lab_pdfium_Pdfium_##name

/* A handle, or minus the FPDF_ERR_ value. The path is the application's own ASCII path. */
CALL(jlong, nativeOpen)(JNIEnv* env, jobject self, jstring path) {
  const char* text = (*env)->GetStringUTFChars(env, path, NULL);
  if (!text) return -FPDF_ERR_UNKNOWN;
  unsigned long error = 0;
  LabDocument* opened = lab_open(text, NULL, &error);
  (*env)->ReleaseStringUTFChars(env, path, text);
  if (opened) return (jlong)(intptr_t)opened;
  return -(jlong)(error ? error : FPDF_ERR_UNKNOWN);
}

CALL(void, nativeClose)(JNIEnv* env, jobject self, jlong handle) { lab_close((LabDocument*)(intptr_t)handle); }

CALL(jint, nativePageCount)(JNIEnv* env, jobject self, jlong handle) {
  return lab_page_count((LabDocument*)(intptr_t)handle);
}

/* Height divided by width, or 0. */
CALL(jdouble, nativeRatio)(JNIEnv* env, jobject self, jlong handle, jint index) {
  double width, height;
  return lab_page_size((LabDocument*)(intptr_t)handle, index, &width, &height) ? height / width : 0;
}

CALL(jboolean, nativeRender)(JNIEnv* env, jobject self, jlong handle, jint index, jobject bitmap, jint mode) {
  AndroidBitmapInfo info;
  void* pixels;
  if (AndroidBitmap_getInfo(env, bitmap, &info) || info.format != ANDROID_BITMAP_FORMAT_RGBA_8888) return JNI_FALSE;
  if (AndroidBitmap_lockPixels(env, bitmap, &pixels)) return JNI_FALSE;
  int done = lab_render((LabDocument*)(intptr_t)handle, index, pixels, (int)info.width, (int)info.height,
                        (int)info.stride, mode);
  AndroidBitmap_unlockPixels(env, bitmap);
  return done ? JNI_TRUE : JNI_FALSE;
}

/* Documents, form environments and pages still open. */
CALL(jintArray, nativeCounters)(JNIEnv* env, jobject self) {
  jint values[3] = {lab_counters.documents, lab_counters.forms, lab_counters.pages};
  jintArray result = (*env)->NewIntArray(env, 3);
  if (result) (*env)->SetIntArrayRegion(env, result, 0, 3, values);
  return result;
}
