/*
 * Where the time goes on a computer, with the unchanged C code of the lab. Times in ms, medians.
 * Usage: timing <font folder> <width> <pdf>...
 * For page 1 of each document: reading by path (P) or by open file (S), number of reads, then the drawing
 * in memory already used, in new memory (P) and in new shared memory (S), and the copy of the image.
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <time.h>
#include <unistd.h>

#include "core.h"

enum { ROUNDS = 31 };
static long preads, freads;

ssize_t pread(int file, void* to, size_t size, off_t at) {
  static ssize_t (*real)(int, void*, size_t, off_t);
  if (!real) real = dlsym(RTLD_NEXT, "pread");
  preads++;
  return real(file, to, size, at);
}
size_t fread(void* to, size_t size, size_t count, FILE* file) {
  static size_t (*real)(void*, size_t, size_t, FILE*);
  if (!real) real = dlsym(RTLD_NEXT, "fread");
  freads++;
  return real(to, size, count, file);
}

static double now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return t.tv_sec * 1e3 + t.tv_nsec / 1e6;
}
static int order(const void* a, const void* b) { return (*(double*)a > *(double*)b) - (*(double*)a < *(double*)b); }
static double median(double* v) { qsort(v, ROUNDS, sizeof *v, order); return v[ROUNDS / 2]; }

int main(int count, char** args) {
  int width = atoi(args[2]);
  lab_start();
  puts("document | open+close P | open+close S | reads P/S | draw, used memory | draw, new memory | draw, new shared memory | draw, same shared memory mapped again | copy | first page P | first page S");
  for (int i = 3; i < count; i++) {
    double v[10][ROUNDS], w, h;
    unsigned long error;
    char by_file[24];
    snprintf(by_file, sizeof by_file, "fd:%d", open(args[i], O_RDONLY));
    LabDocument* pdf = lab_open(args[i], NULL, &error);
    if (!pdf || !lab_page_size(pdf, 0, &w, &h)) continue;
    int height = (int)(width * (h / w));
    size_t size = (size_t)width * height * 4;
    unsigned char* used = malloc(size);
    unsigned char* target = malloc(size);
    memset(used, 1, size);
    memset(target, 1, size);
    lab_close(pdf);
    long reads[2];
    for (int r = 0; r < ROUNDS; r++) {
      for (int k = 0; k < 2; k++) {
        const char* path = k ? by_file : args[i];
        double t = now();
        lab_close(lab_open(path, NULL, &error));
        v[k][r] = now() - t;
        /* Like "firstPage": open, draw in new memory, copy for S, close. */
        long before = preads + freads;
        t = now();
        pdf = lab_open(path, NULL, &error);
        lab_page_size(pdf, 0, &w, &h);
        void* fresh = mmap(NULL, size, PROT_READ | PROT_WRITE, (k ? MAP_SHARED : MAP_PRIVATE) | MAP_ANONYMOUS, -1, 0);
        if (!k) memset(fresh, 255, size);
        lab_render(pdf, 0, fresh, width, height, width * 4, 0);
        if (k) {
          void* copy = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
          memcpy(copy, fresh, size);
          munmap(copy, size);
        }
        munmap(fresh, size);
        lab_close(pdf);
        v[7 + k][r] = now() - t;
        reads[k] = preads + freads - before;
      }
      pdf = lab_open(args[i], NULL, &error);
      lab_render(pdf, 0, used, width, height, width * 4, 0);
      for (int k = 0; k < 3; k++) {
        void* to = k ? mmap(NULL, size, PROT_READ | PROT_WRITE, (k == 2 ? MAP_SHARED : MAP_PRIVATE) | MAP_ANONYMOUS, -1, 0) : used;
        double t = now();
        lab_render(pdf, 0, to, width, height, width * 4, 0);
        v[2 + k][r] = now() - t;
        if (k) munmap(to, size);
      }
      /* What S does from the second page on: the memory exists, but is mapped again for each page. */
      int kept = memfd_create("page", 0);
      ftruncate(kept, (off_t)size);
      void* first = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, kept, 0);
      memset(first, 1, size);
      munmap(first, size);
      void* again = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, kept, 0);
      double t = now();
      lab_render(pdf, 0, again, width, height, width * 4, 0);
      v[9][r] = now() - t;
      munmap(again, size);
      close(kept);
      t = now();
      memcpy(target, used, size);
      v[5][r] = now() - t;
      lab_close(pdf);
    }
    printf("%s | %.2f | %.2f | %ld/%ld | %.2f | %.2f | %.2f | %.2f | %.2f | %.2f | %.2f\n", strrchr(args[i], '/') + 1, median(v[0]),
           median(v[1]), reads[0], reads[1], median(v[2]), median(v[3]), median(v[4]), median(v[9]), median(v[5]), median(v[7]), median(v[8]));
  }
}
