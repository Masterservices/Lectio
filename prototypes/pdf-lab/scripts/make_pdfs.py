"""Builds the test PDFs. All content is written for this project.

Every page has a coloured band on its left edge. The colour encodes the page number, so the app can
read on the real screen which page is visible, in the same way for every PDF engine.
"""

import io
import pathlib
import random
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, StreamObject
from reportlab.lib.colors import Color
from reportlab.pdfgen import canvas

HERE = pathlib.Path(__file__).resolve().parent.parent
OUT = HERE / 'modules/lab-probe/android/src/main/assets/pdf'
FONTS = HERE.parent.parent / 'node_modules/@expo-google-fonts'
A4 = (595, 842)
WORDS = (
    'lecture page lumière mémoire regard phrase livre temps calme ligne idée chemin matin voix '
    'histoire silence papier marge chapitre attention rythme question réponse fenêtre jardin'
).split()


def band(page: int) -> tuple[int, int, int]:
    """Must match pageOf() in LabProbeModule.kt."""
    return tuple(12 + 24 * digit for digit in (page // 100 % 10, page // 10 % 10, page % 10))


def text_pdf(pages: int, size=lambda page: A4, seed: int = 1) -> bytes:
    rand = random.Random(seed)
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, invariant=1)
    pdf.setTitle('Document de test Lectio')
    for page in range(1, pages + 1):
        width, height = size(page)
        pdf.setPageSize((width, height))
        pdf.setFillColor(Color(*(value / 255 for value in band(page))))
        pdf.rect(0, 0, width * 0.08, height, stroke=0, fill=1)
        pdf.setFillColorRGB(0.1, 0.1, 0.1)
        unit = min(width, height) / 595
        pdf.setFont('Helvetica-Bold', 22 * unit)
        pdf.drawString(width * 0.14, height - 70 * unit, f'Page {page} sur {pages}')
        pdf.setFont('Helvetica', 11 * unit)
        y = height - 110 * unit
        while y > 60 * unit:
            line = ' '.join(rand.choice(WORDS) for _ in range(11))
            pdf.drawString(width * 0.14, y, line.capitalize() + '.')
            y -= 17 * unit
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def scan(number: int) -> bytes:
    """A noisy grey A4 page at 300 dpi, like a scanned sheet."""
    rand = random.Random(number)
    image = Image.new('L', (2480, 3508), 244)
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(next(FONTS.glob('literata/400Regular/*.ttf')), 42)
    for row in range(48):
        line = ' '.join(rand.choice(WORDS) for _ in range(11))
        draw.text((330 + rand.randint(-3, 3), 260 + row * 64), line, font=font, fill=rand.randint(25, 60))
    noise = Image.effect_noise((2480, 3508), 14)
    image = Image.blend(image, noise, 0.10)
    buffer = io.BytesIO()
    image.save(buffer, 'JPEG', quality=62)
    return buffer.getvalue()


LANGUAGES = [
    ('fr', 'ltr', 'La lecture en français', 'Où êtes-vous allé cet été ? Le garçon a reçu un cœur en bois, déjà ancien. '),
    ('en', 'ltr', 'Reading in English', 'The quiet page waits for its reader, and the light moves slowly over it. '),
    ('ar', 'rtl', 'القراءة بالعربية', 'تنتظر الصفحة الهادئة قارئها، ويتحرك الضوء فوقها ببطء. كُتِبَ هذا النص للتجربة. '),
    ('ru', 'ltr', 'Чтение на русском', 'Тихая страница ждёт своего читателя, и свет медленно движется по ней. '),
    ('de', 'ltr', 'Lesen auf Deutsch', 'Die ruhige Seite wartet auf ihre Leserin, und das Licht wandert größer über die Straße. '),
]


def languages(work: pathlib.Path) -> bytes:
    """Printed by Chromium, which shapes Arabic and embeds the fonts."""
    literata = next(FONTS.glob('literata/400Regular/*.ttf'))
    naskh = next(FONTS.glob('noto-naskh-arabic/400Regular/*.ttf'))
    sections = ''.join(
        f'<section lang="{code}" dir="{way}"><i style="background:rgb{band(index)}"></i>'
        f'<h1>{title}</h1>' + f'<p>{text * 4}</p>' * 3 + '</section>'
        for index, (code, way, title, text) in enumerate(LANGUAGES, 1)
    )
    html = work / 'langues.html'
    html.write_text(
        f"""<!doctype html><meta charset="utf-8"><style>
        @font-face {{ font-family: Latin; src: url("file://{literata}") }}
        @font-face {{ font-family: Naskh; src: url("file://{naskh}") }}
        @page {{ size: A4; margin: 0 }}
        * {{ -webkit-print-color-adjust: exact }}
        body {{ margin: 0; font: 15pt/1.7 Latin, Naskh }}
        section {{ position: relative; box-sizing: border-box; height: 290mm; padding: 25mm 30mm; break-after: page }}
        section:last-child {{ break-after: auto }}
        i {{ position: absolute; left: 0; top: 0; width: 8%; height: 100% }}
        </style>{sections}""",
        encoding='utf-8',
    )
    target = work / 'langues.pdf'
    script = (
        "const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();"
        "const p=await b.newPage();await p.goto('file://'+process.argv[1]);"
        "await p.evaluate(()=>document.fonts.ready);"
        "await p.pdf({path:process.argv[2],preferCSSPageSize:true,printBackground:true});"
        'await b.close()})()'
    )
    subprocess.run(['node', '-e', script, str(html), str(target)], check=True)
    return target.read_bytes()


def corrupt_pages(source: bytes) -> bytes:
    """Valid structure, but the drawing instructions of every page are garbage."""
    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(source)))
    for page in writer.pages:
        stream = StreamObject()
        stream._data = bytes(random.Random(3).randrange(256) for _ in range(900))
        stream[NameObject('/Filter')] = NameObject('/FlateDecode')
        page[NameObject('/Contents')] = writer._add_object(stream)
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def locked(source: bytes, user: str) -> bytes:
    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(source)))
    writer.encrypt(user_password=user, owner_password='proprietaire', algorithm='RC4-128')
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def main() -> None:
    work = pathlib.Path(sys.argv[1])
    work.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    short = text_pdf(5)
    files = {
        'court.pdf': short,
        'long.pdf': text_pdf(1000, seed=2),
        'langues.pdf': languages(work),
        'mixte.pdf': text_pdf(6, lambda page: [A4, (842, 595), (420, 595), (595, 1400)][page % 4], 3),
        'geante.pdf': text_pdf(1, lambda page: (14400, 14400), 4),
        'vide.pdf': b'',
        'faux.pdf': 'Ceci est un simple texte, pas un PDF.\n'.encode() * 40,
        'tronque.pdf': short[: len(short) * 6 // 10],
        'pages-abimees.pdf': corrupt_pages(short),
        'protege.pdf': locked(short, 'secret'),
        'verrou-proprietaire.pdf': locked(short, ''),
        **{f'scan-{number}.jpg': scan(number) for number in range(1, 3)},
    }
    for name, data in files.items():
        (OUT / name).write_bytes(data)
        print(f'{name:26}{len(data) / 1024:9.0f} Ko')


main()
