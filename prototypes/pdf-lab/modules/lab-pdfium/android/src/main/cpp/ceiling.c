/*
 * The memory PDFium may use. The library of the isolated engine is loaded with PDFium behind it, so the functions
 * below are the ones PDFium finds. PDFium itself is unchanged, and direct PDFium, in another library, is not concerned.
 */
#include "ceiling.h"

#include <errno.h>
#include <malloc.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/resource.h>

#define EXPORT __attribute__((visibility("default")))

#ifdef __ANDROID__
#include <dlfcn.h>
/* The real function, taken from the C library by name: a plain call would come back here. */
#define REAL(name, type, ...)                                             \
  static type real_##name(__VA_ARGS__);                                   \
  static type (*found_##name)(__VA_ARGS__);                               \
  static void find_##name(void) {                                         \
    if (!found_##name) *(void**)&found_##name = dlsym(library(), #name);  \
  }
static void* library(void) {
  static void* handle;
  if (!handle) handle = dlopen("libc.so", RTLD_NOW);
  return handle;
}
REAL(malloc, void*, size_t)
REAL(calloc, void*, size_t, size_t)
REAL(realloc, void*, void*, size_t)
REAL(memalign, void*, size_t, size_t)
REAL(free, void, void*)
static void* real_malloc(size_t size) { find_malloc(); return found_malloc(size); }
static void* real_calloc(size_t count, size_t size) { find_calloc(); return found_calloc(count, size); }
static void* real_realloc(void* old, size_t size) { find_realloc(); return found_realloc(old, size); }
static void* real_memalign(size_t align, size_t size) { find_memalign(); return found_memalign(align, size); }
static void real_free(void* old) { find_free(); found_free(old); }
#else /* On a computer, for the tests. */
void* __libc_malloc(size_t);
void* __libc_calloc(size_t, size_t);
void* __libc_realloc(void*, size_t);
void* __libc_memalign(size_t, size_t);
void __libc_free(void*);
#define real_malloc __libc_malloc
#define real_calloc __libc_calloc
#define real_realloc __libc_realloc
#define real_memalign __libc_memalign
#define real_free __libc_free
#endif

static _Atomic int64_t live;
static _Atomic int64_t ceiling = INT64_MAX;
static LabStatus unread;
static LabStatus* _Atomic status = &unread;

static void note(int64_t now) {
  LabStatus* target = status;
  int32_t kb = (int32_t)(now >> 10);
  target->live_kb = kb;
  if (kb > target->peak_kb) target->peak_kb = kb;
}

static int refuse(size_t size) {
  if (size <= INT64_MAX / 2 && live + (int64_t)size <= ceiling) return 0;
  status->refused = 1;
  errno = ENOMEM;
  return 1;
}

static void* count(void* memory) {
  if (memory) note(live += (int64_t)malloc_usable_size(memory));
  else status->refused = 1; /* The system itself had no more. */
  return memory;
}

EXPORT void* malloc(size_t size) { return refuse(size) ? NULL : count(real_malloc(size)); }

EXPORT void* calloc(size_t number, size_t size) {
  size_t total;
  if (__builtin_mul_overflow(number, size, &total)) total = SIZE_MAX;
  return refuse(total) ? NULL : count(real_calloc(number, size));
}

EXPORT void* memalign(size_t align, size_t size) { return refuse(size) ? NULL : count(real_memalign(align, size)); }

EXPORT int posix_memalign(void** result, size_t align, size_t size) {
  void* memory = memalign(align, size);
  if (!memory) return ENOMEM;
  *result = memory;
  return 0;
}

#ifndef __ANDROID__
void* aligned_alloc(size_t align, size_t size) { return memalign(align, size); }
#endif

EXPORT void free(void* old) {
  if (!old) return;
  live -= (int64_t)malloc_usable_size(old);
  real_free(old);
}

EXPORT void* realloc(void* old, size_t size) {
  if (!old) return malloc(size);
  if (!size) {
    free(old);
    return NULL;
  }
  int64_t before = (int64_t)malloc_usable_size(old);
  if ((int64_t)size > before && refuse(size - (size_t)before)) return NULL;
  void* memory = real_realloc(old, size);
  if (!memory) return count(NULL);
  note(live += (int64_t)malloc_usable_size(memory) - before);
  return memory;
}

static long data_kb(void) {
  char line[128];
  long value = 0;
  FILE* file = fopen("/proc/self/status", "r");
  if (!file) return 0;
  while (fgets(line, sizeof line, file)) if (!strncmp(line, "VmData:", 7)) value = atol(line + 7);
  fclose(file);
  return value;
}

void lab_set_ceiling(LabStatus* target, size_t bytes) {
  status = target;
  note(live);
  ceiling = live + (int64_t)bytes;
  /* Only the soft limit: an isolated process may not change the other one. */
  struct rlimit limit;
  long used = data_kb();
  if (!used || getrlimit(RLIMIT_DATA, &limit)) return;
  rlim_t wanted = ((rlim_t)used << 10) + 2 * (rlim_t)bytes;
  if (limit.rlim_max != RLIM_INFINITY && wanted > limit.rlim_max) return;
  limit.rlim_cur = wanted;
  setrlimit(RLIMIT_DATA, &limit);
}
