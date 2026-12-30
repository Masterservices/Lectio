#include "core.h"

#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <sys/stat.h>
#include <unistd.h>

#include "fpdf_annot.h"

LabCounters lab_counters;

double lab_start_ms = 0;

static double now(void) {
  struct timespec time;
  clock_gettime(CLOCK_MONOTONIC, &time);
  return time.tv_sec * 1000.0 + time.tv_nsec / 1e6;
}

/* Required by PDFium, but a page that is only drawn needs none of them. */
static void invalidate(FPDF_FORMFILLINFO* self, FPDF_PAGE page, double l, double t, double r, double b) {}
static void set_cursor(FPDF_FORMFILLINFO* self, int type) {}
static int set_timer(FPDF_FORMFILLINFO* self, int ms, TimerCallback callback) { return 0; }
static void kill_timer(FPDF_FORMFILLINFO* self, int id) {}
static FPDF_SYSTEMTIME local_time(FPDF_FORMFILLINFO* self) { return (FPDF_SYSTEMTIME){0}; }
static FPDF_PAGE get_page(FPDF_FORMFILLINFO* self, FPDF_DOCUMENT document, int index) { return NULL; }
static FPDF_PAGE current_page(FPDF_FORMFILLINFO* self, FPDF_DOCUMENT document) { return NULL; }
static int rotation(FPDF_FORMFILLINFO* self, FPDF_PAGE page) { return 0; }
static void named_action(FPDF_FORMFILLINFO* self, FPDF_BYTESTRING name) {}

static int read_block(void* file, unsigned long at, unsigned char* buffer, unsigned long size) {
  while (size) {
    ssize_t done = pread((int)(intptr_t)file, buffer, size, (off_t)at);
    if (done <= 0) return 0;
    buffer += done;
    at += (unsigned long)done;
    size -= (unsigned long)done;
  }
  return 1;
}

static FPDF_DOCUMENT load(const char* path, const char* password, FPDF_FILEACCESS* access) {
  if (strncmp(path, "fd:", 3)) return FPDF_LoadDocument(path, password);
  struct stat file;
  int number = atoi(path + 3);
  if (fstat(number, &file)) return NULL;
  *access = (FPDF_FILEACCESS){(unsigned long)file.st_size, read_block, (void*)(intptr_t)number};
  return FPDF_LoadCustomDocument(access, password);
}

void lab_start(void) {
  static int ready = 0;
  if (ready) return;
  double start = now();
  FPDF_LIBRARY_CONFIG config = {.version = 2};
  FPDF_InitLibraryWithConfig(&config);
  ready = 1;
  lab_start_ms = now() - start;
}

LabDocument* lab_open(const char* path, const char* password, unsigned long* error) {
  double ms[3];
  return lab_open_timed(path, password, error, ms);
}

LabDocument* lab_open_timed(const char* path, const char* password, unsigned long* error, double ms[3]) {
  double start = now();
  lab_start();
  double started = now();
  ms[0] = started - start;
  ms[1] = ms[2] = 0;
  *error = FPDF_ERR_SUCCESS;
  LabDocument* opened = calloc(1, sizeof *opened);
  if (!opened) {
    *error = FPDF_ERR_UNKNOWN;
    return NULL;
  }
  /* A document read from an open file keeps using "access" until it is closed. */
  FPDF_DOCUMENT document = load(path, password, &opened->access);
  if (!document) {
    *error = FPDF_GetLastError();
    free(opened);
    return NULL;
  }
  double loaded = now();
  ms[1] = loaded - started;
  opened->document = document;
  opened->callbacks = (FPDF_FORMFILLINFO){
      .version = 1,
      .FFI_Invalidate = invalidate,
      .FFI_SetCursor = set_cursor,
      .FFI_SetTimer = set_timer,
      .FFI_KillTimer = kill_timer,
      .FFI_GetLocalTime = local_time,
      .FFI_GetPage = get_page,
      .FFI_GetCurrentPage = current_page,
      .FFI_GetRotation = rotation,
      .FFI_ExecuteNamedAction = named_action,
  };
  lab_counters.documents++;
  /* The actions and scripts of the document are never started. */
  opened->form = FPDFDOC_InitFormFillEnvironment(document, &opened->callbacks);
  if (opened->form) {
    lab_counters.forms++;
    /* No blue tint over the fields: the document is shown as it was saved. */
    FPDF_SetFormFieldHighlightAlpha(opened->form, 0);
  }
  ms[2] = now() - loaded;
  return opened;
}

void lab_close(LabDocument* opened) {
  if (!opened) return;
  if (opened->form) {
    FPDFDOC_ExitFormFillEnvironment(opened->form);
    lab_counters.forms--;
  }
  FPDF_CloseDocument(opened->document);
  lab_counters.documents--;
  free(opened);
}

int lab_page_count(LabDocument* opened) { return FPDF_GetPageCount(opened->document); }

int lab_page_size(LabDocument* opened, int index, double* width, double* height) {
  FS_SIZEF size;
  if (!FPDF_GetPageSizeByIndexF(opened->document, index, &size)) return 0;
  *width = size.width;
  *height = size.height;
  return size.width > 0 && size.height > 0;
}

int lab_render(LabDocument* opened, int index, void* pixels, int width, int height, int stride, int mode) {
  double ms[4];
  return lab_render_timed(opened, index, pixels, width, height, stride, mode, ms);
}

int lab_render_timed(LabDocument* opened, int index, void* pixels, int width, int height, int stride, int mode,
                     double ms[4]) {
  double start = now();
  FPDF_PAGE page = FPDF_LoadPage(opened->document, index);
  if (!page) return 0;
  lab_counters.pages++;
  FPDF_FORMHANDLE form = mode == MODE_PLAIN || mode == MODE_ANNOTS_ONLY ? NULL : opened->form;
  if (form) FORM_OnAfterLoadPage(page, form);

  double loaded = now();
  double drawn = loaded;
  double filled = loaded;
  FPDF_BITMAP bitmap = FPDFBitmap_CreateEx(width, height, FPDFBitmap_BGRA, pixels, stride);
  if (bitmap) {
    /* Android stores red first, PDFium blue first. LCD text is what Android asks for on screen. */
    int flags = FPDF_REVERSE_BYTE_ORDER | (mode == MODE_PRINT ? FPDF_PRINTING : FPDF_LCD_TEXT);
    if (mode != MODE_PLAIN && mode != MODE_FIELDS_ONLY) flags |= FPDF_ANNOT;
    FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xFFFFFFFF);
    FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, flags);
    drawn = now();
    if (form) FPDF_FFLDraw(form, bitmap, page, 0, 0, width, height, 0, flags);
    filled = now();
    FPDFBitmap_Destroy(bitmap); /* The pixels belong to the caller. */
  }

  if (form) FORM_OnBeforeClosePage(page, form);
  FPDF_ClosePage(page);
  lab_counters.pages--;
  ms[0] = loaded - start;
  ms[1] = drawn - loaded;
  ms[2] = filled - drawn;
  ms[3] = now() - filled;
  return bitmap != NULL;
}

/* PDFium gives UTF-16. Enough for a label: what does not fit is cut. */
static void to_utf8(const FPDF_WCHAR* text, unsigned long bytes, char* target, int room) {
  int used = 0;
  for (unsigned long i = 0; i + 1 < bytes / 2 && text[i]; i++) {
    unsigned c = text[i];
    if (used + 4 >= room) break;
    if (c < 0x80) target[used++] = (char)c;
    else if (c < 0x800) { target[used++] = (char)(0xC0 | c >> 6); target[used++] = (char)(0x80 | (c & 63)); }
    else {
      target[used++] = (char)(0xE0 | c >> 12);
      target[used++] = (char)(0x80 | (c >> 6 & 63));
      target[used++] = (char)(0x80 | (c & 63));
    }
  }
  target[used] = 0;
}

/* The value as written in the file, on the field or on the group it belongs to. */
static void raw_value(FPDF_ANNOTATION annotation, char* target, int room) {
  FPDF_WCHAR text[64] = {0};
  unsigned long bytes = 0;
  if (FPDFAnnot_HasKey(annotation, "V")) bytes = FPDFAnnot_GetStringValue(annotation, "V", text, sizeof text);
  if (bytes <= 2) {
    FPDF_ANNOTATION parent = FPDFAnnot_GetLinkedAnnot(annotation, "Parent");
    if (parent) {
      bytes = FPDFAnnot_GetStringValue(parent, "V", text, sizeof text);
      FPDFPage_CloseAnnot(parent);
    }
  }
  to_utf8(text, bytes < sizeof text ? bytes : sizeof text, target, room);
}

int lab_fields(LabDocument* opened, const char* path, int index, LabField* fields, int limit) {
  double page_width, page_height;
  if (!opened->form || !lab_page_size(opened, index, &page_width, &page_height)) return -1;
  /* The page twice, without then with its fields: a field nobody can see changes nothing. */
  int width = 900;
  int height = (int)(width * page_height / page_width);
  if (height < 1 || height > 4096) return -1;
  size_t size = (size_t)width * height * 4;
  unsigned char* without = malloc(size);
  unsigned char* with = malloc(size);
  int count = 0;
  FPDF_PAGE page = NULL;
  if (without && with && lab_render(opened, index, without, width, height, width * 4, MODE_PLAIN) &&
      lab_render(opened, index, with, width, height, width * 4, MODE_COMPLETE)) {
    page = FPDF_LoadPage(opened->document, index);
  }
  if (!page) {
    free(without);
    free(with);
    return -1;
  }
  lab_counters.pages++;
  FORM_OnAfterLoadPage(page, opened->form);
  int total = FPDFPage_GetAnnotCount(page);
  /* A second copy, whose fields are never prepared, still has the original values. */
  FPDF_FILEACCESS access;
  FPDF_DOCUMENT original = load(path, NULL, &access);
  FPDF_PAGE original_page = original ? FPDF_LoadPage(original, index) : NULL;
  for (int i = 0; i < total && count < limit; i++) {
    FPDF_ANNOTATION annotation = FPDFPage_GetAnnot(page, i);
    if (!annotation) continue;
    if (FPDFAnnot_GetSubtype(annotation) == FPDF_ANNOT_WIDGET) {
      LabField* field = &fields[count++];
      memset(field, 0, sizeof *field);
      field->type = FPDFAnnot_GetFormFieldType(opened->form, annotation);
      field->flags = FPDFAnnot_GetFlags(annotation);
      FPDF_WCHAR text[256] = {0};
      unsigned long bytes = FPDFAnnot_GetFormFieldValue(opened->form, annotation, text, sizeof text);
      to_utf8(text, bytes < sizeof text ? bytes : sizeof text, field->value, sizeof field->value);
      memset(text, 0, sizeof text);
      bytes = FPDFAnnot_GetFormFieldName(opened->form, annotation, text, sizeof text);
      to_utf8(text, bytes < sizeof text ? bytes : sizeof text, field->name, sizeof field->name);
      int box = field->type == FPDF_FORMFIELD_CHECKBOX || field->type == FPDF_FORMFIELD_RADIOBUTTON;
      FPDF_ANNOTATION source = box && original_page ? FPDFPage_GetAnnot(original_page, i) : NULL;
      if (source) {
        raw_value(source, field->raw, sizeof field->raw);
        FPDFPage_CloseAnnot(source);
      }
      field->checked = box && FPDFAnnot_IsChecked(opened->form, annotation);
      const char* value = box ? field->raw : field->value;
      field->has_value = value[0] && !(box && !strcmp(value, "Off"));
      field->has_look = FPDFAnnot_GetAP(annotation, FPDF_ANNOT_APPEARANCEMODE_NORMAL, NULL, 0) > 2;
      FS_RECTF rect;
      if (FPDFAnnot_GetRect(annotation, &rect)) {
        int x1, y1, x2, y2;
        FPDF_PageToDevice(page, 0, 0, width, height, 0, rect.left, rect.top, &x1, &y1);
        FPDF_PageToDevice(page, 0, 0, width, height, 0, rect.right, rect.bottom, &x2, &y2);
        if (x1 > x2) { int swap = x1; x1 = x2; x2 = swap; }
        if (y1 > y2) { int swap = y1; y1 = y2; y2 = swap; }
        for (int y = y1 < 0 ? 0 : y1; y < y2 && y < height && !field->visible; y++)
          for (int x = x1 < 0 ? 0 : x1; x < x2 && x < width; x++) {
            size_t at = ((size_t)y * width + x) * 4;
            if (memcmp(without + at, with + at, 3)) { field->visible = 1; break; }
          }
      }
    }
    FPDFPage_CloseAnnot(annotation);
  }
  if (original_page) FPDF_ClosePage(original_page);
  if (original) FPDF_CloseDocument(original);
  FORM_OnBeforeClosePage(page, opened->form);
  FPDF_ClosePage(page);
  lab_counters.pages--;
  free(without);
  free(with);
  return count;
}
