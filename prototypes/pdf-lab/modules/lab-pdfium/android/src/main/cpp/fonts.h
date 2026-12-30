#pragma once
#include <stddef.h>

/* Fonts used when a document only names its font. The data must stay in place until the process ends. */
typedef const unsigned char* (*LabFontReader)(const char* name, size_t* size);
/* Call after the library has started, before a document is opened. */
/* What the platform answers for Asian writings: found and size for each, for a check. */
void lab_asian_fonts(char* text, size_t room);

void lab_use_fonts(LabFontReader reader);
