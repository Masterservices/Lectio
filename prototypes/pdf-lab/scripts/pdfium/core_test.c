/* Runs the C code of the lab on a computer, with memory checks. Usage: core_test <image folder> <pdf>... */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "core.h"

int main(int count, char** args) {
  for (int round = 0; round < 3; round++)
    for (int i = 2; i < count; i++) {
      unsigned long error;
      LabDocument* pdf = lab_open(args[i], NULL, &error);
      const char* name = strrchr(args[i], '/') + 1;
      if (!pdf) {
        if (!round) printf("%s: error %lu\n", name, error);
        continue;
      }
      int pages = lab_page_count(pdf), failed = 0;
      for (int page = 0; page < pages && page < 40; page++)
        for (int mode = 0; mode < 5; mode++) {
          double w, h;
          if (!lab_page_size(pdf, page, &w, &h)) { failed++; continue; }
          int width = 480, height = (int)(width * h / w);
          if (height > 8192) height = 8192;
          unsigned char* pixels = malloc((size_t)width * height * 4);
          if (!lab_render(pdf, page, pixels, width, height, width * 4, mode)) failed++;
          else if (!round && !page) {
            char path[512];
            snprintf(path, sizeof path, "%s/%s-%d.ppm", args[1], name, mode);
            FILE* out = fopen(path, "wb");
            fprintf(out, "P6 %d %d 255\n", width, height);
            for (int p = 0; p < width * height; p++) fwrite(pixels + p * 4, 1, 3, out);
            fclose(out);
          }
          free(pixels);
        }
      for (int page = 0; page < pages && page < 3; page++) {
        LabField fields[50];
        int found = lab_fields(pdf, args[i], page, fields, 50);
        for (int f = 0; f < found; f++)
          if (!round && fields[f].has_value && !fields[f].visible) printf("  hidden value: %s = %s\n", fields[f].name, fields[f].value);
      }
      if (!round) printf("%s: %d pages, %d failed, form type %d\n", name, pages, failed, FPDF_GetFormType(pdf->document));
      lab_close(pdf);
    }
  printf("left open: %d %d %d\n", lab_counters.documents, lab_counters.forms, lab_counters.pages);
  return lab_counters.documents || lab_counters.forms || lab_counters.pages;
}
