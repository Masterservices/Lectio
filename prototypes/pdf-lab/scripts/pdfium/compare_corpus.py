"""Compares PDFium 8230 with MuPDF and Poppler on many PDFs, and sorts the differences by nature.

Usage: LAB_CORE=<libcore.so> compare_corpus.py <results.jsonl> <image folder> <pages per file> <pdf>...
Each file runs in its own process: a crash or a very slow file is a result, not the end of the run.

A pixel differs when a colour is more than 48 levels away. It is then
- smoothing: its colour lies between those the other image has one pixel away, in both directions;
- otherwise part of a zone, if at least 40 such pixels touch each other. The zone is
  - missing: one of the two images has nothing drawn there;
  - colour: the same shape with another colour;
  - shape: another drawing, most often another font.
"""

import concurrent.futures
import json
import os
import pathlib
import subprocess
import sys

import numpy as np

LEVEL, ZONE, WIDTH = 48, 40, 800


def near(a, b):
    """Pixels of a that lie between the colours b has within one pixel: a softer or shifted edge."""
    from scipy import ndimage
    low = ndimage.minimum_filter(b, (3, 3, 1)) - LEVEL
    high = ndimage.maximum_filter(b, (3, 3, 1)) + LEVEL
    return ((a >= low) & (a <= high)).all(2)


def sort(p, m):
    from scipy import ndimage
    p, m = p.astype(np.int16), m.astype(np.int16)
    differs = np.abs(p - m).max(2) > LEVEL
    rest = differs & ~(near(p, m) & near(m, p))
    labels, _ = ndimage.label(ndimage.binary_dilation(rest, iterations=2))
    labels[~rest] = 0
    result = {'pixels': round(100 * float(differs.mean()), 3), 'smoothing': round(100 * float((differs & ~rest).mean()), 3),
              'missing': 0.0, 'extra': 0.0, 'colour': 0.0, 'shape': 0.0}
    biggest = 0
    for index, where in enumerate(ndimage.find_objects(labels), 1):
        if where is None:
            continue
        zone = labels[where] == index
        size = int(zone.sum())
        if size < ZONE:
            continue
        biggest = max(biggest, size)
        a, b = p[where][zone], m[where][zone]
        # Nothing drawn: a single flat colour over the whole zone.
        flat_a, flat_b = a.std(0).max() < 6, b.std(0).max() < 6
        if flat_a and not flat_b:
            kind = 'missing'
        elif flat_b and not flat_a:
            kind = 'extra'
        elif flat_a and flat_b:
            around = tuple(slice(max(0, s.start - 8), s.stop + 8) for s in where)
            outside = ndimage.binary_dilation(labels[around] == index, iterations=7) & (labels[around] == 0)
            back_a = np.median(p[around][outside], 0) if outside.any() else np.array([255] * 3)
            blend_a, blend_b = np.abs(a.mean(0) - back_a).max() < 12, np.abs(b.mean(0) - back_a).max() < 12
            kind = 'missing' if blend_a and not blend_b else 'extra' if blend_b and not blend_a else 'colour'
        else:
            light_a, light_b = a.mean(1), b.mean(1)
            same = np.corrcoef(light_a, light_b)[0, 1] if light_a.std() and light_b.std() else 0
            kind = 'colour' if same > 0.9 else 'shape'
        result[kind] += 100 * size / differs.size
    for kind in ('missing', 'extra', 'colour', 'shape'):
        result[kind] = round(result[kind], 3)
    return result | {'biggest': biggest}


def one(path, pages, folder):
    from io import BytesIO

    import pymupdf
    from PIL import Image

    from core import Document
    pymupdf.TOOLS.mupdf_display_errors(False)
    name = pathlib.Path(path).stem
    found = {'file': name, 'pages': []}
    try:
        pdf = Document(path)
        found['count'] = pdf.pages
    except ValueError as error:
        found['pdfium'] = str(error)
        pdf = None
    try:
        other = pymupdf.open(path)
        if other.needs_pass:
            raise ValueError('mot de passe')
        found['mupdf_count'] = len(other)
    except Exception as error:
        found['mupdf'] = str(error)[:80]
        other = None
    if not pdf or not other:
        print(json.dumps(found))
        return
    for index in range(min(pages, pdf.pages, len(other))):
        try:
            w, h = pdf.size(index)
            height = max(1, round(WIDTH * h / w))
            if height > 6000:
                raise ValueError('trop haute')
            p = pdf.render(index, WIDTH, height)
            page = other[index]
            pixels = page.get_pixmap(matrix=pymupdf.Matrix(WIDTH / page.rect.width, height / page.rect.height), alpha=False)
            m = np.asarray(Image.frombytes('RGB', (pixels.width, pixels.height), pixels.samples).resize((WIDTH, height)))
            row = {'page': index + 1, 'mupdf': sort(p, m)}
            made = subprocess.run(['pdftoppm', '-f', str(index + 1), '-l', str(index + 1), '-scale-to-x', str(WIDTH), '-scale-to-y',
                                   str(height), '-cropbox', path], capture_output=True, timeout=30).stdout
            if made:
                x = np.asarray(Image.open(BytesIO(made)).convert('RGB').resize((WIDTH, height)))
                row['poppler'] = sort(p, x)
                row['others'] = sort(m, x)
            row['alarms'] = pdf.alarms(index)
            found['pages'].append(row)
            if folder and sum(row['mupdf'][k] for k in ('missing', 'extra', 'colour', 'shape')) > 0.05:
                images = [m, p] + ([x] if made else [])
                Image.fromarray(np.hstack(images)).save(f'{folder}/{name}-{index + 1}.jpg', quality=80)
        except Exception as error:
            found['pages'].append({'page': index + 1, 'error': f'{type(error).__name__} {error}'[:100]})
    pdf.close()
    print(json.dumps(found, ensure_ascii=False))


def main():
    target, folder, pages, paths = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]

    def run(path):
        try:
            done = subprocess.run([sys.executable, __file__, '--one', path, pages, folder], capture_output=True, text=True, timeout=120)
            last = done.stdout.strip().splitlines()
            if done.returncode == 0 and last:
                return last[-1]
            return json.dumps({'file': pathlib.Path(path).stem, 'crash': done.returncode, 'error': done.stderr[-300:]})
        except subprocess.TimeoutExpired:
            return json.dumps({'file': pathlib.Path(path).stem, 'crash': 'plus de 120 s'})

    with concurrent.futures.ThreadPoolExecutor(os.cpu_count()) as pool, open(target, 'w') as file:
        for line in pool.map(run, paths):
            file.write(line + '\n')
            file.flush()


if sys.argv[1] == '--one':
    one(sys.argv[2], int(sys.argv[3]), sys.argv[4])
else:
    main()
