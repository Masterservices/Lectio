"""Draws pages with the unchanged C code of the lab, in one configuration, and keeps raw pixels.

Usage: render.py <direct|isolated|no-font|direct-fd> <output folder> <width> <pdf#page>...
direct: like P. isolated: like S (fonts, file already open). no-font: like S, but no font is given.
direct-fd: like P, but the file is read like S. Needs LAB_CORE (core.c + fonts.c) and LAB_FONT_FOLDER.
"""

import ctypes as c
import json
import os
import sys

import numpy as np

config, folder, width = sys.argv[1], sys.argv[2], int(sys.argv[3])
lab = c.CDLL(os.environ['LAB_CORE'])
lab.lab_open.restype = c.c_void_p
lab.lab_open.argtypes = [c.c_char_p, c.c_char_p, c.POINTER(c.c_ulong)]
lab.lab_close.argtypes = [c.c_void_p]
lab.lab_page_size.argtypes = [c.c_void_p, c.c_int, c.POINTER(c.c_double), c.POINTER(c.c_double)]
lab.lab_render.argtypes = [c.c_void_p, c.c_int, c.c_void_p, c.c_int, c.c_int, c.c_int, c.c_int]
kept, asked = {}, []


@c.CFUNCTYPE(c.c_void_p, c.c_char_p, c.POINTER(c.c_size_t))
def reader(name, size):
    asked.append(name.decode())
    if config == 'no-font':
        return None
    data = open(f"{os.environ['LAB_FONT_FOLDER']}/{name.decode()}.ttf", 'rb').read()
    kept[name] = c.create_string_buffer(data, len(data))
    size[0] = len(data)
    return c.addressof(kept[name])


lab.lab_start()
if config in ('isolated', 'no-font'):
    lab.lab_use_fonts(reader)
os.makedirs(folder, exist_ok=True)
for item in sys.argv[4:]:
    path, page = item.rsplit('#', 1)
    before = len(asked)
    name = path if config == 'direct' else f'fd:{os.open(path, os.O_RDONLY)}'
    pdf = lab.lab_open(name.encode(), None, c.byref(c.c_ulong()))
    w, h = c.c_double(), c.c_double()
    lab.lab_page_size(pdf, int(page) - 1, c.byref(w), c.byref(h))
    height = min(8192, max(1, int(width * (h.value / w.value))))
    pixels = np.empty((height, width, 4), np.uint8)
    assert lab.lab_render(pdf, int(page) - 1, pixels.ctypes.data, width, height, width * 4, 0)
    lab.lab_close(pdf)
    np.save(f'{folder}/{os.path.basename(path)[:-4]}-{page}.npy', pixels)
json.dump(sorted(set(asked)), open(f'{folder}/fonts.json', 'w'))
