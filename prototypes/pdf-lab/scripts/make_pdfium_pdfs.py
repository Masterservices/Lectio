"""Builds the extra documents of the A / C / direct PDFium comparison, and its reference images.

References are drawn by MuPDF, which shares no code with PDFium or Android. Usage:
make_pdfium_pdfs.py <work folder>. Needs pymupdf, pypdf, reportlab and Pillow.
"""

import io
import json
import math
import pathlib
import sys

import pymupdf
from PIL import Image
from pypdf import PdfReader
from pypdf.generic import ArrayObject, DictionaryObject, NameObject, NumberObject, TextStringObject
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfgen import canvas

from make_audit_pdfs import ASSETS as AUDIT, attach, base, case, numbers, picture, place

N = NameObject
HERE = pathlib.Path(__file__).resolve().parent.parent
MODULE = HERE / 'modules/lab-pdfium/android/src/main/assets'
DOCUMENTS = MODULE / 'pdfium-documents'
KINDS = [
    ('soulignement', '/Underline'), ('barre', '/StrikeOut'), ('ondule', '/Squiggly'), ('ligne', '/Line'),
    ('ellipse', '/Circle'), ('polygone', '/Polygon'), ('ligne-brisee', '/PolyLine'), ('insertion', '/Caret'),
    ('fichier-joint', '/FileAttachment'),
]
MORE = [('lien', '/Link'), ('filigrane', '/Watermark'), ('caviardage', '/Redact'), ('son', '/Sound'),
        ('fenetre', '/Popup'), ('ecran', '/Screen')]
COLUMNS = ['Apparence|enregistrée', 'Sans|apparence']


def annotations(name: str, kinds: list[tuple[str, str]], cases: list[dict]) -> None:
    writer = base('Autres annotations', COLUMNS, [kind for kind, _ in kinds], set())
    for row, (kind, subtype) in enumerate(kinds):
        for column in range(2):
            x1, y1, x2, y2 = box = place(row, column)
            item = DictionaryObject({
                N('/Type'): N('/Annot'), N('/Subtype'): N(subtype), N('/Rect'): numbers(*box),
                N('/F'): NumberObject(4), N('/C'): numbers(0, 0.3, 0.9), N('/Contents'): TextStringObject('NOTE 42'),
                N('/BS'): DictionaryObject({N('/W'): NumberObject(5)}),
            })
            if subtype in ('/Underline', '/StrikeOut', '/Squiggly', '/Redact'):
                item[N('/QuadPoints')] = numbers(x1, y2, x2, y2, x1, y1, x2, y1)
            elif subtype == '/Line':
                item[N('/L')] = numbers(x1 + 5, y1 + 5, x2 - 5, y2 - 5)
            elif subtype in ('/Polygon', '/PolyLine'):
                item[N('/Vertices')] = numbers(x1 + 5, y1 + 5, x1 + 45, y2 - 5, x2 - 5, y1 + 5)
            elif subtype == '/Popup':
                item[N('/Open')] = __import__('pypdf').generic.BooleanObject(True)
            if column == 0:
                item[N('/AP')] = DictionaryObject({N('/N'): picture(writer)})
            attach(writer, item)
            cases.append(case(name, kind, COLUMNS[column], row, column, {
                'type': subtype, 'value': '', 'state': '',
                'appearance': 'enregistrée' if column == 0 else 'absente', 'flags': 4,
            }))
    with (DOCUMENTS / f'{name}.pdf').open('wb') as file:
        writer.write(file)
    assert len(PdfReader(DOCUMENTS / f'{name}.pdf').pages[0]['/Annots']) == 2 * len(kinds)


def fonts() -> None:
    """Text whose fonts are only named in the file: the phone must find a replacement."""
    pdfmetrics.registerFont(UnicodeCIDFont('HeiseiMin-W3'))
    pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(595, 842), invariant=1)
    y = 780
    for font, text in (
        ('Helvetica-Bold', 'Polices non incluses dans le fichier'), ('Helvetica', 'Helvetica : lecture, été, œuvre, 0123456789'),
        ('Times-Roman', 'Times : lecture, été, œuvre, 0123456789'), ('Courier', 'Courier : lecture, été, 0123456789'),
        ('HeiseiMin-W3', '日本語の文章を読む。静かな朝、本を開く。'), ('STSong-Light', '阅读一本安静的书。早晨的光线很美。'),
    ):
        pdf.setFont(font, 18)
        pdf.drawString(40, y, text)
        y -= 50
    pdf.save()
    (DOCUMENTS / 'pdfium-polices.pdf').write_bytes(buffer.getvalue())


def vectors() -> None:
    """A dense plan: 30 000 strokes, clipping and transparency on one page."""
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(595, 842), invariant=1)
    for index in range(30000):
        angle = index * 0.37
        radius = 20 + index % 260
        x, y = 297 + radius * math.cos(angle), 421 + radius * 1.4 * math.sin(angle)
        pdf.setStrokeColorRGB(index % 7 / 7, index % 11 / 11, index % 5 / 5, alpha=0.6)
        pdf.setLineWidth(0.3 + index % 3 * 0.3)
        pdf.line(x, y, x + 14 * math.cos(angle * 2), y + 14 * math.sin(angle * 3))
    for index in range(40):
        pdf.saveState()
        path = pdf.beginPath()
        path.circle(80 + index % 8 * 62, 90 + index // 8 * 160, 28)
        pdf.clipPath(path, stroke=0)
        pdf.linearGradient(50, 50, 545, 790, ((1, 0.4, 0.1), (0.3, 0.2, 0.8)))
        pdf.restoreState()
    pdf.save()
    (DOCUMENTS / 'pdfium-plan.pdf').write_bytes(buffer.getvalue())


def main() -> None:
    work = pathlib.Path(sys.argv[1])
    work.mkdir(parents=True, exist_ok=True)
    cases: list[dict] = []
    annotations('pdfium-annotations-1', KINDS, cases)
    annotations('pdfium-annotations-2', MORE, cases)
    fonts()
    vectors()
    (HERE / 'src/pdfium/cases.json').write_text(json.dumps(cases, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    names = ['langues', 'arabe', 'formulaire', 'annotations', 'transparence', 'scans-varies', 'audit-formulaire',
             'audit-formulaire-reconstruire', 'audit-annotations']
    sources = [AUDIT / f'{name}.pdf' for name in names] + sorted(DOCUMENTS.glob('*.pdf'))
    pages = []
    for source in sources:
        document = pymupdf.open(source)
        for index, page in enumerate(document):
            for width in (480, 1080):
                scale = width / page.rect.width
                pixels = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), annots=True, alpha=False)
                image = Image.frombytes('RGB', (pixels.width, pixels.height), pixels.samples)
                image.resize((width, round(width * page.rect.height / page.rect.width))).save(
                    MODULE / 'pdfium-references' / f'{source.stem}-{index + 1}-{width}.webp', quality=88, method=6)
            pages.append({'document': source.stem, 'page': index + 1})
    (HERE / 'src/pdfium/pages.json').write_text(json.dumps(pages, indent=1) + '\n')
    print(len(pages), 'pages,', sum(f.stat().st_size for f in MODULE.rglob('*.*')) // 1024, 'Ko')


main()
