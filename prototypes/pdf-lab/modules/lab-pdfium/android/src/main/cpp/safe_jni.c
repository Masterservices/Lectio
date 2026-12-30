#include <android/asset_manager_jni.h>
#include <dlfcn.h>
#include <jni.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>

#include "ceiling.h"
#include "core.h"
#include "fonts.h"

#define CALL(type, name) JNIEXPORT type JNICALL Java_lab_pdfium_SafeCore_##name

static AAssetManager* assets;

static const unsigned char* read_asset(const char* name, size_t* size) {
  char path[64];
  snprintf(path, sizeof path, "pdfium-fonts/%s.ttf", name);
  AAsset* asset = AAssetManager_open(assets, path, AASSET_MODE_BUFFER);
  if (!asset) return NULL;
  *size = (size_t)AAsset_getLength64(asset);
  return AAsset_getBuffer(asset); /* Never closed: PDFium may ask for it until the process ends. */
}

CALL(void, nativeStart)(JNIEnv* env, jobject self, jobject manager) {
  assets = AAssetManager_fromJava(env, (*env)->NewGlobalRef(env, manager));
  lab_start();
  lab_use_fonts(read_asset);
}

/* To be called once PDFium has started. */
CALL(void, nativeCeiling)(JNIEnv* env, jobject self, jobject status, jlong bytes) {
  LabStatus* shared = (*env)->GetDirectBufferAddress(env, (*env)->NewGlobalRef(env, status));
  if (shared && (*env)->GetDirectBufferCapacity(env, status) >= (jlong)sizeof *shared) lab_set_ceiling(shared, (size_t)bytes);
}

/* A handle, or minus the FPDF_ERR_ value. */
CALL(jlong, nativeOpen)(JNIEnv* env, jobject self, jint file) {
  char path[24];
  snprintf(path, sizeof path, "fd:%d", (int)file);
  unsigned long error = 0;
  LabDocument* opened = lab_open(path, NULL, &error);
  if (opened) return (jlong)(intptr_t)opened;
  return -(jlong)(error ? error : FPDF_ERR_UNKNOWN);
}

CALL(void, nativeClose)(JNIEnv* env, jobject self, jlong handle) { lab_close((LabDocument*)(intptr_t)handle); }

CALL(jint, nativePageCount)(JNIEnv* env, jobject self, jlong handle) {
  return lab_page_count((LabDocument*)(intptr_t)handle);
}

CALL(jdouble, nativeRatio)(JNIEnv* env, jobject self, jlong handle, jint index) {
  double width, height;
  return lab_page_size((LabDocument*)(intptr_t)handle, index, &width, &height) ? height / width : 0;
}

/* Draws in memory shared with the application. */
CALL(jboolean, nativeRender)(JNIEnv* env, jobject self, jlong handle, jint index, jobject buffer, jint width, jint height,
                             jint mode) {
  void* pixels = (*env)->GetDirectBufferAddress(env, buffer);
  if (!pixels || width < 1 || height < 1 || (*env)->GetDirectBufferCapacity(env, buffer) < (jlong)width * height * 4) {
    return JNI_FALSE;
  }
  return lab_render((LabDocument*)(intptr_t)handle, index, pixels, width, height, width * 4, mode) ? JNI_TRUE : JNI_FALSE;
}

CALL(jintArray, nativeCounters)(JNIEnv* env, jobject self) {
  jint values[3] = {lab_counters.documents, lab_counters.forms, lab_counters.pages};
  jintArray result = (*env)->NewIntArray(env, 3);
  if (result) (*env)->SetIntArrayRegion(env, result, 0, 3, values);
  return result;
}

CALL(void, nativePurge)(JNIEnv* env, jobject self) {
  int (*mallopt)(int, int) = dlsym(RTLD_DEFAULT, "mallopt"); /* As in memory.c. */
  if (mallopt && !mallopt(-104, 0)) mallopt(-101, 0);
}

/* What a dangerous document could cause, on request, to check that only this process ends. */
CALL(void, nativeCrash)(JNIEnv* env, jobject self) { raise(SIGSEGV); }
