/* Direct calls to PDFium. No Android code here, so that the same file is tested on a computer. */
#pragma once
#include "fpdf_formfill.h"
#include "fpdfview.h"

/* What is drawn. "plain" repeats what Android 12 and 14 ask for: it draws no field and no annotation. */
enum {
  MODE_COMPLETE = 0,
  MODE_PRINT = 1,
  MODE_PLAIN = 2,
  /* Each of the two missing requests alone, to know what each one brings. */
  MODE_ANNOTS_ONLY = 3,
  MODE_FIELDS_ONLY = 4,
};

typedef struct {
  FPDF_FORMFILLINFO callbacks; /* First, so that a callback can find its document. */
  FPDF_DOCUMENT document;
  FPDF_FORMHANDLE form;
  FPDF_FILEACCESS access; /* Only for a file received already open. */
} LabDocument;

/* One field of a page, compared with what is really drawn. */
typedef struct {
  int type;       /* FPDF_FORMFIELD_ value */
  int flags;      /* FPDF_ANNOT_FLAG_ values */
  int has_value;  /* a text, or a box that is ticked */
  int checked;    /* boxes only: what the file says of the state shown */
  int has_look;   /* a saved appearance that can be read */
  int visible;    /* drawing the fields changes the page at this place */
  char value[64]; /* UTF-8, shortened */
  char name[64];
  char raw[64];   /* boxes only: the value in the file, before PDFium corrects it to "Off" */
} LabField;

/* Everything opened and not closed yet, to detect a leak. */
typedef struct { int documents, forms, pages; } LabCounters;
extern LabCounters lab_counters;

/* Starts the library. Done by lab_open when it was not done before. */
void lab_start(void);
/* A path, or "fd:12" for a file received already open, by a process that cannot open files itself.
 * NULL on failure, with a FPDF_ERR_ value in error. */
LabDocument* lab_open(const char* path, const char* password, unsigned long* error);
void lab_close(LabDocument* opened);
/* Time taken to start the library, once per process, in ms. */
extern double lab_start_ms;
/* As lab_open. Time in ms: starting the library, opening the file, preparing the fields. */
LabDocument* lab_open_timed(const char* path, const char* password, unsigned long* error, double ms[3]);
int lab_page_count(LabDocument* opened);
/* In points, after the rotation of the page. 0 on failure. */
int lab_page_size(LabDocument* opened, int index, double* width, double* height);
/* RGBA, 4 bytes per pixel. 0 on failure. */
int lab_render(LabDocument* opened, int index, void* pixels, int width, int height, int stride, int mode);
/* As lab_render. Time in ms: reading the page, drawing it, drawing the fields, releasing it. */
int lab_render_timed(LabDocument* opened, int index, void* pixels, int width, int height, int stride, int mode,
                     double ms[4]);
/* Fields of a page, at most limit. Returns how many were written, or -1. */
int lab_fields(LabDocument* opened, const char* path, int index, LabField* fields, int limit);
