/*
 * Computer only. On Linux, PDFium's own font list stays empty with version 2 of FPDF_SYSFONTINFO, and
 * Asian text disappears. Android fills its list by itself. This is for the comparison of the corpus:
 * in a copy of fonts.c, replace FPDF_GetDefaultSystemFontInfo() by warm().
 */
#include <stddef.h>
#include "fpdf_edit.h"
#include "fpdf_sysfontinfo.h"
static FPDF_SYSFONTINFO* real;
static void enumerate(FPDF_SYSFONTINFO* self, void* mapper) { real->EnumFonts(real, mapper); }
FPDF_SYSFONTINFO* warm(void) {
  static FPDF_SYSFONTINFO once = {.version = 1, .EnumFonts = enumerate};
  real = FPDF_GetDefaultSystemFontInfo();
  FPDF_SetSystemFontInfo(&once);
  FPDF_DOCUMENT document = FPDF_CreateNewDocument(); /* The list is only filled by a first font. */
  FPDFFont_Close(FPDFText_LoadStandardFont(document, "Helvetica"));
  FPDF_CloseDocument(document);
  return real;
}
