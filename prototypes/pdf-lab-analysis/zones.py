"""Where two drawings differ. Usage, with PyMuPDF: zones.py <folder of render.py> <image folder> <pdf#page>...

Every differing pixel is compared with the text whose font is absent from the file (page, fields and
annotations). The image shows direct PDFium, isolated PDFium, then the differing pixels in red.
"""

import os
import sys

import numpy as np
import pymupdf
from PIL import Image, ImageDraw

pymupdf.TOOLS.mupdf_display_errors(False)
root, images = sys.argv[1:3]
os.makedirs(images, exist_ok=True)
for item in sys.argv[3:]:
    path, number = item.rsplit('#', 1)
    name = f'{os.path.basename(path)[:-4]}-{number}'
    a, b = (np.load(f'{root}/{k}/{name}.npy').astype(int) for k in ('direct', 'isolated'))
    different = (a != b).any(2)
    if not different.any():
        continue
    page = pymupdf.open(path)[int(number) - 1]
    scale = a.shape[1] / page.rect.width
    absent = {f[3].split('+')[-1] for f in page.get_fonts(full=True) if f[1] == 'n/a'}
    text = np.zeros(different.shape, bool)
    fields = np.zeros(different.shape, bool)
    lines = []
    def mark(target, rect, margin=2):
        x0, y0, x1, y1 = (v * scale for v in rect)
        target[max(0, int(y0) - margin):int(y1) + margin + 1, max(0, int(x0) - margin):int(x1) + margin + 1] = True
    for block in page.get_text('dict')['blocks']:
        for line in block.get('lines', []):
            for span in line['spans']:
                mark(text, span['bbox'])
                x0, y0, x1, y1 = (int(v * scale) for v in span['bbox'])
                lines.append((int(different[max(0, y0):y1 + 1, max(0, x0):x1 + 1].sum()), span['font'], round(span['size'], 1), span['text'][:40]))
    for one in list(page.widgets() or []) + list(page.annots() or []):
        mark(fields, one.rect)
    total = different.sum()
    # A picture between two levels has no other explanation than smoothing: how far does each colour move?
    shift = np.abs(a - b)[..., :3].max(2)[different]
    dark = lambda x: int((x[..., :3].min(2) < 128).sum())
    print(f'{name}: {100 * different.mean():.3f} % | in page text {100 * (different & text).sum() / total:.1f} %'
          f' | in fields or annotations {100 * (different & fields & ~text).sum() / total:.1f} %'
          f' | elsewhere {(different & ~text & ~fields).sum()} px | strong (>48 levels) {100 * (shift > 48).sum() / a[..., 0].size:.3f} %'
          f' | dark pixels {dark(a)} / {dark(b)} | absent {sorted(absent)}')
    for line in sorted(lines, reverse=True)[:4]:
        print('    ', line)
    third = np.full(a.shape[:2] + (3,), 255, np.uint8)
    third[:] = (255 - (255 - a[..., :3].min(2, keepdims=True)) // 6).astype(np.uint8)
    third[different] = (220, 0, 0)
    sheet = Image.fromarray(np.concatenate([a[..., :3].astype(np.uint8), b[..., :3].astype(np.uint8), third], 1))
    sheet.save(f'{images}/{name}.png')
