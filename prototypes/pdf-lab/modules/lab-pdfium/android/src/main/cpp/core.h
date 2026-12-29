/* Direct calls to PDFium. No Android code here, so that the same file is tested on a computer. */
#pragma once
#include "fpdf_formfill.h"
#include "fpdfview.h"

/* What is drawn. "plain" repeats what Android 12 and 14 ask for: it draws no field and no annotation. */
enum { MODE_COMPLETE = 0, MODE_PRINT = 1, MODE_PLAIN = 2 };

typedef struct {
  FPDF_FORMFILLINFO callbacks; /* First, so that a callback can find its document. */
  FPDF_DOCUMENT document;
  FPDF_FORMHANDLE form;
} LabDocument;

/* Everything opened and not closed yet, to detect a leak. */
typedef struct { int documents, forms, pages; } LabCounters;
extern LabCounters lab_counters;

/* NULL on failure, with a FPDF_ERR_ value in error. */
LabDocument* lab_open(const char* path, const char* password, unsigned long* error);
void lab_close(LabDocument* opened);
int lab_page_count(LabDocument* opened);
/* In points, after the rotation of the page. 0 on failure. */
int lab_page_size(LabDocument* opened, int index, double* width, double* height);
/* RGBA, 4 bytes per pixel. 0 on failure. */
int lab_render(LabDocument* opened, int index, void* pixels, int width, int height, int stride, int mode);
