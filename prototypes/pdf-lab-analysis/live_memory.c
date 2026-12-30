/*
 * What PDFium still holds once every document is closed, with the unchanged C code of the lab.
 * Usage: live_memory <font folder or ""> <passes> <pdf>...
 * live: bytes asked and not given back. kept: bytes the allocator got from the system but that nobody uses.
 */
#include <malloc.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "core.h"
#include "fonts.h"

static const char* folder;
static size_t font_bytes;

static const unsigned char* read_font(const char* name, size_t* size) {
  char path[512];
  snprintf(path, sizeof path, "%s/%s.ttf", folder, name);
  FILE* file = fopen(path, "rb");
  if (!file) return NULL;
  fseek(file, 0, SEEK_END);
  *size = (size_t)ftell(file);
  rewind(file);
  unsigned char* data = malloc(*size);
  *size = fread(data, 1, *size, file);
  fclose(file);
  font_bytes += *size;
  return data;
}

static size_t live(void) {
  struct mallinfo2 m = mallinfo2();
  return m.uordblks + m.hblkhd - font_bytes; /* On Android the fonts of the lab are a file of the APK, not the heap. */
}
static void show(const char* name, size_t before) {
  struct mallinfo2 m = mallinfo2();
  printf("%-34s live %7.1f KB (%+7.1f) | kept unused %8.1f KB | after giving back ", name, live() / 1024., ((double)live() - before) / 1024., m.fordblks / 1024.);
  malloc_trim(0);
  m = mallinfo2();
  printf("%8.1f KB\n", (m.arena - m.uordblks) / 1024. - (m.fordblks - (m.arena - m.uordblks)) / 1024.);
}

int main(int count, char** args) {
  folder = args[1];
  size_t zero = live();
  lab_start();
  if (*folder) lab_use_fonts(read_font);
  show("PDFium started", zero);
  unsigned char* pixels = malloc(1080L * 8192 * 4);
  size_t own = live();
  for (int pass = 1; pass <= atoi(args[2]); pass++) {
    size_t begin = live();
    for (int i = 3; i < count; i++) {
      size_t before = live();
      unsigned long error;
      LabDocument* pdf = lab_open(args[i], NULL, &error);
      if (!pdf) continue;
      size_t top = 0;
      for (int page = 0; page < lab_page_count(pdf) && page < 20; page++) {
        double w, h;
        if (!lab_page_size(pdf, page, &w, &h)) continue;
        int height = (int)(1080 * h / w);
        lab_render(pdf, page, pixels, 1080, height > 8192 ? 8192 : height, 4320, 0);
        if (live() > top) top = live();
      }
      lab_close(pdf);
      if (pass == 1 && (live() > before + 2048)) {
        char name[64];
        snprintf(name, sizeof name, "  after %.24s", strrchr(args[i], '/') + 1);
        show(name, before);
        printf("      while open: +%.1f KB\n", (top - before) / 1024.);
      }
    }
    if (pass <= 3 || pass % 10 == 0) {
      char name[32];
      snprintf(name, sizeof name, "pass %d", pass);
      show(name, begin);
    }
  }
  (void)own;
  printf("fonts of the lab in memory: %.1f KB\n", font_bytes / 1024.);
}
