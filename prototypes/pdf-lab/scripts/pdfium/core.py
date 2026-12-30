"""Calls the C code of the lab from Python. LAB_CORE is the path of the compiled core.c."""

import ctypes as c
import os

import numpy as np

library = c.CDLL(os.environ['LAB_CORE'])
if os.environ.get('LAB_FONTS'):
    # The fallback fonts of the isolated engine, given like in the lab.
    kept = {}

    @c.CFUNCTYPE(c.c_void_p, c.c_char_p, c.POINTER(c.c_size_t))
    def read_font(name, size):
        with open(f"{os.environ['LAB_FONTS']}/{name.decode()}.ttf", 'rb') as file:
            data = file.read()
        kept[name] = c.create_string_buffer(data, len(data))
        size[0] = len(data)
        return c.addressof(kept[name])

    library.lab_start()
    library.lab_use_fonts(read_font)
library.lab_open_timed.restype = c.c_void_p
library.lab_open_timed.argtypes = [c.c_char_p, c.c_char_p, c.POINTER(c.c_ulong), c.POINTER(c.c_double)]
library.lab_close.argtypes = [c.c_void_p]
library.lab_page_count.argtypes = [c.c_void_p]
library.lab_page_size.argtypes = [c.c_void_p, c.c_int, c.POINTER(c.c_double), c.POINTER(c.c_double)]
library.lab_render_timed.argtypes = [c.c_void_p, c.c_int, c.c_void_p, c.c_int, c.c_int, c.c_int, c.c_int, c.POINTER(c.c_double)]
MODES = {'complete': 0, 'print': 1, 'plain': 2, 'annots': 3, 'fields': 4}
TYPES = ['?', 'bouton', 'case', 'radio', 'menu', 'liste', 'texte', 'signature']


class Field(c.Structure):
    _fields_ = [('type', c.c_int), ('flags', c.c_int), ('has_value', c.c_int), ('checked', c.c_int),
                ('has_look', c.c_int), ('visible', c.c_int), ('value', c.c_char * 64), ('name', c.c_char * 64), ('raw', c.c_char * 64)]


library.lab_fields.argtypes = [c.c_void_p, c.c_char_p, c.c_int, c.POINTER(Field), c.c_int]


class Document:
    def __init__(self, path):
        error, self.opening = c.c_ulong(), (c.c_double * 3)()
        self.path = os.fsencode(path)
        self.handle = library.lab_open_timed(os.fsencode(path), None, c.byref(error), self.opening)
        if not self.handle:
            raise ValueError(f'PDFium {error.value}')
        self.pages = library.lab_page_count(self.handle)

    def size(self, index):
        w, h = c.c_double(), c.c_double()
        if not library.lab_page_size(self.handle, index, c.byref(w), c.byref(h)):
            raise ValueError('page')
        return w.value, h.value

    def render(self, index, width, height, mode='complete'):
        pixels = np.empty((height, width, 4), np.uint8)
        self.phases = (c.c_double * 4)()
        if not library.lab_render_timed(self.handle, index, pixels.ctypes.data, width, height, width * 4, MODES[mode], self.phases):
            raise ValueError('page')
        return pixels[:, :, :3]

    def fields(self, index):
        found = (Field * 400)()
        return list(found[:max(0, library.lab_fields(self.handle, self.path, index, found, 400))])

    def alarms(self, index):
        """Fields that hold a value the reader cannot see. A group of radio buttons counts once."""
        fields = self.fields(index)
        ticked = {f.name for f in fields if f.checked}
        found = {}
        for f in fields:
            if not f.has_value:
                continue
            if f.type in (2, 3):
                if f.name not in ticked:
                    found[f.name.decode()] = f'{TYPES[f.type]} « {f.raw.decode()} » semble non cochée'
            elif not f.visible:
                reason = 'marquée cachée' if f.flags & (2 | 32) else 'invisible'
                found[f.name.decode()] = f'{TYPES[f.type]} « {f.value.decode()} » {reason}'
        return found

    def close(self):
        library.lab_close(self.handle)
