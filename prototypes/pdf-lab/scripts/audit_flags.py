"""Shows the cause on a computer: the same PDFium engine, with and without the two calls that
Android 12 and 14 never make. Usage: audit_flags.py <output folder>. Needs pypdfium2 and pdftoppm."""

import ctypes
import json
import pathlib
import subprocess
import sys

import pypdfium2 as pdfium
import pypdfium2.raw as raw
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent.parent
ASSETS = HERE / 'modules/lab-probe/android/src/main/assets/pdf'
REVERSE, LCD, PRINTING, ANNOT = 0x10, 0x02, 0x800, 0x01


def classify(image: Image.Image, box: list[float]) -> str:
    """Must match classify() in LabAuditModule.kt."""
    w, h = image.size
    area = image.convert('RGB').crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
    pixels = list(area.getdata())
    magenta = sum(r > 150 and g < 110 and 90 < b < 220 for r, g, b in pixels) / len(pixels)
    w, h = area.size
    dark = [(i % w, i // w, p) for i, p in enumerate(pixels) if min(p) < 225]
    drawn = sum((w // 6 <= x <= w * 5 // 6 and h // 5 <= y <= h * 4 // 5) and min(p) < 200
                or max(p) - min(p) > 60 for x, y, p in dark)
    if magenta > 0.5:
        return 'apparence'
    if drawn > len(pixels) / 200:
        return 'reconstruit'
    return 'cadre vide' if len(dark) > len(pixels) / 100 else 'rien'


def draw(name: str, flags: int, fields: bool, width: int = 1080) -> Image.Image:
    document = pdfium.PdfDocument(ASSETS / f'{name}.pdf')
    if fields:
        document.init_forms()
    page = document[0]
    height = round(width * page.get_height() / page.get_width())
    pixels = bytearray(b'\xff' * (width * height * 4))
    buffer = (ctypes.c_char * len(pixels)).from_buffer(pixels)
    bitmap = raw.FPDFBitmap_CreateEx(width, height, raw.FPDFBitmap_BGRA, buffer, width * 4)
    scale = width / page.get_width()
    # The very call made by nativeRenderPage() in Android's PdfRenderer.cpp.
    raw.FPDF_RenderPageBitmapWithMatrix(
        bitmap, page, raw.FS_MATRIX(scale, 0, 0, scale, 0, 0), raw.FS_RECTF(0, 0, width, height), flags)
    if fields:
        raw.FPDF_FFLDraw(document.formenv, bitmap, page, 0, 0, width, height, 0, flags)
    return Image.frombytes('RGBA', (width, height), bytes(pixels)).convert('RGB')


def main() -> None:
    out = pathlib.Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    cases = json.loads((HERE / 'src/audit-cases.json').read_text())
    result = []
    for name in dict.fromkeys(case['document'] for case in cases):
        images = {
            'android_ecran': draw(name, REVERSE | LCD, False),
            'android_impression': draw(name, REVERSE | PRINTING, False),
            'plus_annot': draw(name, REVERSE | LCD | ANNOT, False),
            'plus_annot_impression': draw(name, REVERSE | PRINTING | ANNOT, False),
            'plus_champs': draw(name, REVERSE | LCD | ANNOT, True),
        }
        subprocess.run(['pdftoppm', '-r', '130.7', '-png', '-singlefile', ASSETS / f'{name}.pdf', out / 'poppler'], check=True)
        images['poppler'] = Image.open(out / 'poppler.png').convert('RGB')
        for label, image in images.items():
            image.save(out / f'{name}-{label}.png')
        for case in cases:
            if case['document'] == name:
                result.append({k: case[k] for k in ('document', 'kind', 'column')} | {
                    label: classify(image, case['box']) for label, image in images.items()})
    (out / 'flags.json').write_text(json.dumps(result, ensure_ascii=False, indent=1))
    labels = [key for key in result[0] if key not in ('document', 'kind', 'column')]
    print(f'{"":62}', *(f'{label[:14]:14}' for label in labels))
    for row in result:
        print(f"{row['document'][6:26]:21}{row['kind']:20}{row['column'][:20]:21}", *(f'{row[label]:14}' for label in labels))


main()
