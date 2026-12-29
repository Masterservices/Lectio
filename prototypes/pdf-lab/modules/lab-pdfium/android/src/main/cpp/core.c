#include "core.h"

#include <stdlib.h>

LabCounters lab_counters;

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

LabDocument* lab_open(const char* path, const char* password, unsigned long* error) {
  static int ready = 0;
  if (!ready) {
    FPDF_LIBRARY_CONFIG config = {.version = 2};
    FPDF_InitLibraryWithConfig(&config);
    ready = 1;
  }
  *error = FPDF_ERR_SUCCESS;
  FPDF_DOCUMENT document = FPDF_LoadDocument(path, password);
  if (!document) {
    *error = FPDF_GetLastError();
    return NULL;
  }
  LabDocument* opened = calloc(1, sizeof *opened);
  if (!opened) {
    FPDF_CloseDocument(document);
    *error = FPDF_ERR_UNKNOWN;
    return NULL;
  }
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
  FPDF_PAGE page = FPDF_LoadPage(opened->document, index);
  if (!page) return 0;
  lab_counters.pages++;
  FPDF_FORMHANDLE form = mode == MODE_PLAIN ? NULL : opened->form;
  if (form) FORM_OnAfterLoadPage(page, form);

  FPDF_BITMAP bitmap = FPDFBitmap_CreateEx(width, height, FPDFBitmap_BGRA, pixels, stride);
  if (bitmap) {
    /* Android stores red first, PDFium blue first. LCD text is what Android asks for on screen. */
    int flags = FPDF_REVERSE_BYTE_ORDER | (mode == MODE_PRINT ? FPDF_PRINTING : FPDF_LCD_TEXT);
    if (mode != MODE_PLAIN) flags |= FPDF_ANNOT;
    FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xFFFFFFFF);
    FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, flags);
    if (form) FPDF_FFLDraw(form, bitmap, page, 0, 0, width, height, 0, flags);
    FPDFBitmap_Destroy(bitmap); /* The pixels belong to the caller. */
  }

  if (form) FORM_OnBeforeClosePage(page, form);
  FPDF_ClosePage(page);
  lab_counters.pages--;
  return bitmap != NULL;
}
