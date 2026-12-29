#include <android/bitmap.h>
#include <jni.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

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

/* Version 0.3.1: the same work, with the time of each step in ms. */
CALL(jlong, nativeOpenTimed)(JNIEnv* env, jobject self, jstring path, jdoubleArray times) {
  const char* text = (*env)->GetStringUTFChars(env, path, NULL);
  if (!text) return -FPDF_ERR_UNKNOWN;
  unsigned long error = 0;
  double ms[3];
  LabDocument* opened = lab_open_timed(text, NULL, &error, ms);
  (*env)->ReleaseStringUTFChars(env, path, text);
  (*env)->SetDoubleArrayRegion(env, times, 0, 3, ms);
  if (opened) return (jlong)(intptr_t)opened;
  return -(jlong)(error ? error : FPDF_ERR_UNKNOWN);
}

CALL(jboolean, nativeRenderTimed)(JNIEnv* env, jobject self, jlong handle, jint index, jobject bitmap, jint mode,
                                  jdoubleArray times) {
  AndroidBitmapInfo info;
  void* pixels;
  double ms[4];
  if (AndroidBitmap_getInfo(env, bitmap, &info) || info.format != ANDROID_BITMAP_FORMAT_RGBA_8888) return JNI_FALSE;
  if (AndroidBitmap_lockPixels(env, bitmap, &pixels)) return JNI_FALSE;
  int done = lab_render_timed((LabDocument*)(intptr_t)handle, index, pixels, (int)info.width, (int)info.height,
                              (int)info.stride, mode, ms);
  AndroidBitmap_unlockPixels(env, bitmap);
  if (done) (*env)->SetDoubleArrayRegion(env, times, 0, 4, ms);
  return done ? JNI_TRUE : JNI_FALSE;
}

/* One string per field: type, flags, has a value, ticked, saved appearance, visible, value, raw value, name. */
CALL(jobjectArray, nativeFields)(JNIEnv* env, jobject self, jlong handle, jstring path, jint index) {
  enum { LIMIT = 400 };
  LabField* fields = calloc(LIMIT, sizeof *fields);
  const char* text = (*env)->GetStringUTFChars(env, path, NULL);
  int count = fields && text ? lab_fields((LabDocument*)(intptr_t)handle, text, index, fields, LIMIT) : 0;
  if (text) (*env)->ReleaseStringUTFChars(env, path, text);
  if (count < 0) count = 0;
  jobjectArray result = (*env)->NewObjectArray(env, count, (*env)->FindClass(env, "[B"), NULL);
  for (int i = 0; result && i < count; i++) {
    LabField* f = &fields[i];
    char line[320];
    int size = snprintf(line, sizeof line, "%d\t%d\t%d\t%d\t%d\t%d\t%s\t%s\t%s", f->type, f->flags, f->has_value,
                        f->checked, f->has_look, f->visible, f->value, f->raw, f->name);
    /* Bytes, because Java refuses some valid UTF-8 in a string made here. */
    jbyteArray bytes = (*env)->NewByteArray(env, size);
    if (!bytes) break;
    (*env)->SetByteArrayRegion(env, bytes, 0, size, (const jbyte*)line);
    (*env)->SetObjectArrayElement(env, result, i, bytes);
    (*env)->DeleteLocalRef(env, bytes);
  }
  free(fields);
  return result;
}

CALL(jdouble, nativeStartMs)(JNIEnv* env, jobject self) { return lab_start_ms; }
