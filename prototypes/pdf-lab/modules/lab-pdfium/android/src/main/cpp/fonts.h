#pragma once
#include <stddef.h>

/* Fonts used when a document only names its font. The data must stay in place until the process ends. */
typedef const unsigned char* (*LabFontReader)(const char* name, size_t* size);
/* Call after the library has started, before a document is opened. */
void lab_use_fonts(LabFontReader reader);
