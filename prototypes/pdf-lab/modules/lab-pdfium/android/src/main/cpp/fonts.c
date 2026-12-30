#include "fonts.h"

#include <ctype.h>
#include <stdio.h>
#include <string.h>

#include "fpdf_edit.h"
#include "fpdf_sysfontinfo.h"

typedef struct {
  char name[24];
  const unsigned char* data;
  size_t size;
} Font;

static LabFontReader read_font;
static FPDF_SYSFONTINFO* platform;
static Font fonts[10];

static int is_ours(const void* font) { return (const Font*)font >= fonts && (const Font*)font < fonts + 10; }

static int contains(const char* text, const char* part) {
  size_t length = strlen(part);
  for (; *text; text++) {
    size_t i = 0;
    while (i < length && tolower((unsigned char)text[i]) == part[i]) i++;
    if (i == length) return 1;
  }
  return 0;
}

static Font* load(const char* name) {
  for (int i = 0; i < 10; i++) {
    if (!fonts[i].data) {
      snprintf(fonts[i].name, sizeof fonts[i].name, "%s", name);
      fonts[i].data = read_font(name, &fonts[i].size);
      return fonts[i].data ? &fonts[i] : NULL;
    }
    if (!strcmp(fonts[i].name, name)) return &fonts[i];
  }
  return NULL;
}

static void* map_font(FPDF_SYSFONTINFO* self, int weight, FPDF_BOOL italic, int charset, int pitch, const char* face,
                      FPDF_BOOL* exact) {
  int other = charset == FXFONT_SYMBOL_CHARSET || charset == FXFONT_SHIFTJIS_CHARSET || charset == FXFONT_HANGEUL_CHARSET ||
              charset == FXFONT_GB2312_CHARSET || charset == FXFONT_CHINESEBIG5_CHARSET || contains(face, "symbol") ||
              contains(face, "dingbats");
  /* Symbols and Asian writings are not in our fonts: Android's own answer is kept. */
  if (other) return platform ? platform->MapFont(platform, weight, italic, charset, pitch, face, exact) : NULL;
  const char* family = "Sans";
  if (contains(face, "cour") || contains(face, "mono") || contains(face, "consolas") || pitch & FXFONT_FF_FIXEDPITCH) {
    family = "Mono";
  } else if (contains(face, "times") || contains(face, "serif") || contains(face, "georgia") || contains(face, "garamond") ||
             contains(face, "cambria") || contains(face, "roman") || contains(face, "book") || contains(face, "palatino") ||
             pitch & FXFONT_FF_ROMAN) {
    family = contains(face, "sans") ? "Sans" : "Serif";
  }
  int bold = weight >= 600 || contains(face, "bold");
  int slanted = (italic || contains(face, "italic") || contains(face, "oblique")) && strcmp(family, "Mono");
  char name[24];
  snprintf(name, sizeof name, "%s-%s", family, bold ? (slanted ? "BoldItalic" : "Bold") : (slanted ? "Italic" : "Regular"));
  return load(name);
}

static unsigned long number(const unsigned char* at, int bytes) {
  unsigned long value = 0;
  while (bytes--) value = value << 8 | *at++;
  return value;
}

static unsigned long font_data(FPDF_SYSFONTINFO* self, void* handle, unsigned table, unsigned char* buffer, unsigned long room) {
  if (!is_ours(handle)) return platform->GetFontData(platform, handle, table, buffer, room);
  Font* font = handle;
  size_t start = 0, size = font->size;
  if (table) {
    unsigned long count = font->size >= 12 ? number(font->data + 4, 2) : 0;
    size = 0;
    for (unsigned long i = 0; i < count && 28 + 16 * i <= font->size; i++) {
      const unsigned char* entry = font->data + 12 + 16 * i;
      if (number(entry, 4) != table) continue;
      start = number(entry + 8, 4);
      size = number(entry + 12, 4);
    }
    if (start > font->size || size > font->size - start) return 0;
  }
  if (buffer && room >= size) memcpy(buffer, font->data + start, size);
  return size;
}

static void delete_font(FPDF_SYSFONTINFO* self, void* handle) {
  if (!is_ours(handle)) platform->DeleteFont(platform, handle);
}

static void list_fonts(FPDF_SYSFONTINFO* self, void* mapper) { platform->EnumFonts(platform, mapper); }

/*
 * The platform finds nothing until it has listed its fonts. PDFium only asks for the list with version 1,
 * at the first font it needs. Without this, Chinese, Japanese and Korean fonts absent from the file are lost.
 */
static void list_platform_fonts(void) {
  static FPDF_SYSFONTINFO once = {.version = 1, .EnumFonts = list_fonts};
  FPDF_SetSystemFontInfo(&once);
  FPDF_DOCUMENT document = FPDF_CreateNewDocument();
  FPDFFont_Close(FPDFText_LoadStandardFont(document, "Helvetica"));
  FPDF_CloseDocument(document);
}

void lab_use_fonts(LabFontReader reader) {
  static FPDF_SYSFONTINFO info = {.version = 2, .MapFont = map_font, .GetFontData = font_data, .DeleteFont = delete_font};
  read_font = reader;
  platform = FPDF_GetDefaultSystemFontInfo();
  if (platform) list_platform_fonts();
  FPDF_SetSystemFontInfo(&info);
}
