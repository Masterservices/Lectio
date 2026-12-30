#ifndef LAB_CEILING_H
#define LAB_CEILING_H

#include <stddef.h>
#include <stdint.h>

/* Written in memory shared with the application: it can be read even after this process has ended. */
typedef struct {
  _Atomic int32_t beat;    /* Changes while a request is being answered. Written by SafePdfService. */
  _Atomic int32_t refused; /* 1 once PDFium was refused memory: the page may then lack a part, without any error. */
  _Atomic int32_t live_kb;
  _Atomic int32_t peak_kb;
} LabStatus;

/*
 * From now on PDFium gets no more than "bytes" at a time. A second limit, higher and kept by the system, covers what
 * does not go through malloc. The status must stay valid until the process ends.
 */
void lab_set_ceiling(LabStatus* status, size_t bytes);

#endif
