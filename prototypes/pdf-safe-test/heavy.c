/*
 * One page drawn under a memory ceiling, with the unchanged C code of the lab.
 * Usage: heavy <ceiling in MB above the start, 0 for none> <pdf> [image.ppm]
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/time.h>
#include <sys/mman.h>

#include "ceiling.h"
#include "core.h"

static long status(const char* key) {
  char line[128];
  long value = 0;
  FILE* file = fopen("/proc/self/status", "r");
  while (fgets(line, sizeof line, file)) if (!strncmp(line, key, strlen(key))) value = atol(line + strlen(key) + 1);
  fclose(file);
  return value; /* KB */
}

int main(int count, char** args) {
  lab_start();
  int width = 1080;
  static LabStatus state;
  lab_set_ceiling(&state, atol(args[1]) ? (size_t)atol(args[1]) << 20 : (size_t)64 << 30);
  unsigned long error = 0;
  LabDocument* pdf = lab_open(args[2], NULL, &error);
  double w = 0, h = 0;
  int done = 0, height = 1;
  unsigned long sum = 0;
  struct timeval a, b;
  gettimeofday(&a, NULL);
  if (pdf && lab_page_size(pdf, 0, &w, &h)) {
    height = (int)(width * h / w);
    if (height > 8192) height = 8192;
    unsigned char* pixels = mmap(NULL, (size_t)width * height * 4, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    done = lab_render(pdf, 0, pixels, width, height, width * 4, 0);
    for (long i = 0; i < (long)width * height * 4; i++) sum = sum * 31 + pixels[i];
    if (count > 3) {
      FILE* file = fopen(args[3], "wb");
      fprintf(file, "P6 %d %d 255\n", width, height);
      for (long i = 0; i < (long)width * height; i++) fwrite(pixels + 4 * i, 1, 3, file);
      fclose(file);
    }
  }
  gettimeofday(&b, NULL);
  printf("opened %d drawn %d image %016lx refused %d PDFium %d MB process %ld MB, %.1f s\n", pdf != NULL, done, sum, state.refused, state.peak_kb / 1024, status("VmHWM") / 1024,
         b.tv_sec - a.tv_sec + (b.tv_usec - a.tv_usec) / 1e6);
  return 0;
}
