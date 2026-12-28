"""Builds the complex documents used to check thumbnails, and their reference images.

The references are drawn by Poppler, which is independent from Android's engine. `zones.json` lists,
for each page, the places where a precise feature must be visible.
"""

import io
import json
import pathlib
import random
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader, PdfWriter
from pypdf.generic import (
    ArrayObject, DictionaryObject, FloatObject, NameObject, NumberObject, StreamObject, TextStringObject,
)
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

HERE = pathlib.Path(__file__).resolve().parent.parent
FONTS = HERE.parent.parent / 'node_modules/@expo-google-fonts'
ASSETS = HERE / 'modules/lab-probe/android/src/main/assets'
WIDTH, HEIGHT = 595, 842
LATIN = next(FONTS.glob('literata/400Regular/*.ttf'))
NASKH = next(FONTS.glob('noto-naskh-arabic/400Regular/*.ttf'))
pages: list[dict] = []


def page(document: str, number: int, title: str, zones: dict[str, tuple] | None = None) -> None:
    """Zones are given in PDF points from the bottom left: x, y, width, height."""
    pages.append({
        'document': document, 'page': number, 'title': title,
        'zones': [
            {'name': name, 'box': [x / WIDTH, 1 - (y + h) / HEIGHT, (x + w) / WIDTH, 1 - y / HEIGHT]}
            for name, (x, y, w, h) in (zones or {}).items()
        ],
    })


def new(buffer):
    pdf = canvas.Canvas(buffer, pagesize=(WIDTH, HEIGHT), invariant=1)
    pdf.setFont('Helvetica', 11)
    return pdf


def heading(pdf, text: str) -> None:
    pdf.setFillColorRGB(0, 0, 0)
    pdf.setFont('Helvetica-Bold', 20)
    pdf.drawString(50, 785, text)
    pdf.setFont('Helvetica', 11)


# --- Arabic ---

def arabic(work: pathlib.Path) -> bytes:
    text = 'تنتظر الصفحة الهادئة قارئها، ويتحرك الضوء فوقها ببطء. '
    marked = 'كَتَبَ الطَّالِبُ الدَّرْسَ فِي الدَّفْتَرِ ثُمَّ قَرَأَهُ بِصَوْتٍ وَاضِحٍ. '
    mixed = 'صدر الكتاب عام ٢٠٢٤ في 320 صفحة، ومعه ملف PDF باسم Lectio. '
    html = work / 'arabe.html'
    html.write_text(f"""<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><style>
    @font-face {{ font-family: Naskh; src: url("file://{NASKH}") }}
    @font-face {{ font-family: Latin; src: url("file://{LATIN}") }}
    @page {{ size: 595pt 842pt; margin: 0 }}
    body {{ margin: 0; font: 15pt/1.8 Naskh, Latin }}
    section {{ box-sizing: border-box; height: 841pt; padding: 40pt 50pt; overflow: hidden; break-after: page }}
    section:last-child {{ break-after: auto }} .two {{ columns: 2; column-gap: 24pt; font-size: 13pt }}
    td {{ border: 1pt solid #333; padding: 4pt 10pt }} table {{ border-collapse: collapse }}
    </style><section><h1>القراءة بالعربية</h1><p>{text * 4}</p><h2>نص مشكول</h2><p>{marked * 3}</p>
    <h2>أرقام ولاتينية</h2><p>{mixed * 3}</p></section>
    <section><h1>عمودان وجدول</h1><div class="two"><p>{text * 6}</p><p>{marked * 4}</p></div>
    <table><tr><td>الشهر</td><td>الصفحات</td></tr><tr><td>يناير</td><td>١٢٠</td></tr>
    <tr><td>فبراير</td><td>٩٥</td></tr></table></section></html>""", encoding='utf-8')
    target = work / 'arabe.pdf'
    script = (
        "const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();"
        "const p=await b.newPage();await p.goto('file://'+process.argv[1]);"
        "await p.evaluate(()=>document.fonts.ready);"
        "await p.pdf({path:process.argv[2],preferCSSPageSize:true,printBackground:true});await b.close()})()"
    )
    subprocess.run(['node', '-e', script, str(html), str(target)], check=True)
    page('arabe', 1, 'Arabe, voyelles et chiffres', {
        'titre': (380, 745, 170, 45), 'texte': (50, 640, 495, 90), 'voyelles': (50, 460, 495, 90),
    })
    page('arabe', 2, 'Arabe, colonnes et tableau', {
        'colonne droite': (310, 480, 235, 220), 'colonne gauche': (50, 480, 235, 220),
    })
    return target.read_bytes()


# --- Forms ---

def form() -> bytes:
    buffer = io.BytesIO()
    pdf = new(buffer)
    heading(pdf, 'Formulaire rempli')
    for y, label in ((720, 'Nom'), (670, 'Remarque'), (610, 'Cases'), (560, 'Choix'), (500, 'Liste')):
        pdf.drawString(50, y, label)
    form = pdf.acroForm
    form.textfield(name='nom', value='Lectrice Exemple', x=150, y=710, width=300, height=26, fontSize=14)
    form.textfield(name='remarque', value='Valeur saisie dans le champ', x=150, y=660, width=300, height=26, fontSize=14)
    form.checkbox(name='oui', checked=True, x=150, y=600, size=26, buttonStyle='check')
    form.checkbox(name='non', checked=False, x=200, y=600, size=26, buttonStyle='check')
    form.radio(name='rythme', value='lent', selected=True, x=150, y=550, size=26, buttonStyle='circle')
    form.radio(name='rythme', value='vite', selected=False, x=200, y=550, size=26, buttonStyle='circle')
    form.choice(name='langue', value='Français', options=['Français', 'العربية'], x=150, y=490, width=200, height=26)
    pdf.drawString(50, 430, 'Ce texte est imprimé dans la page, pas dans un champ.')
    pdf.save()
    page('formulaire', 1, 'Formulaire rempli', {
        'champ de texte': (154, 713, 130, 20), 'second champ': (154, 663, 190, 20),
        'case cochée': (150, 600, 26, 26), 'bouton choisi': (150, 550, 26, 26),
        'liste': (150, 490, 200, 26), 'texte imprimé': (50, 425, 280, 18),
    })
    return buffer.getvalue()


# --- Annotations ---

def annotations() -> bytes:
    buffer = io.BytesIO()
    pdf = new(buffer)
    heading(pdf, 'Annotations')
    for y in (720, 640, 560, 480, 400, 320, 240):
        pdf.drawString(50, y, 'Phrase de référence sous une annotation, écrite dans la page elle-même.')
    pdf.save()
    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(buffer.getvalue())))
    sheet = writer.pages[0]
    helvetica = DictionaryObject({
        NameObject('/Type'): NameObject('/Font'), NameObject('/Subtype'): NameObject('/Type1'),
        NameObject('/BaseFont'): NameObject('/Helvetica'),
    })

    def add(kind: str, box: tuple, drawing: str | None, extra: dict) -> None:
        x, y, w, h = box
        note = DictionaryObject({
            NameObject('/Type'): NameObject('/Annot'), NameObject('/Subtype'): NameObject(kind),
            NameObject('/Rect'): ArrayObject(FloatObject(value) for value in (x, y, x + w, y + h)),
            NameObject('/F'): NumberObject(4), NameObject('/Contents'): TextStringObject('Note'),
            **{NameObject(key): value for key, value in extra.items()},
        })
        if drawing is not None:
            look = StreamObject()
            look._data = drawing.encode()
            look.update({
                NameObject('/Type'): NameObject('/XObject'), NameObject('/Subtype'): NameObject('/Form'),
                NameObject('/BBox'): ArrayObject(FloatObject(value) for value in (0, 0, w, h)),
                NameObject('/Resources'): DictionaryObject({
                    NameObject('/Font'): DictionaryObject({NameObject('/F1'): helvetica}),
                    NameObject('/ExtGState'): DictionaryObject({NameObject('/M'): DictionaryObject({
                        NameObject('/BM'): NameObject('/Multiply'),
                    })}),
                }),
                NameObject('/Group'): DictionaryObject({NameObject('/S'): NameObject('/Transparency')}),
            })
            note[NameObject('/AP')] = DictionaryObject({NameObject('/N'): writer._add_object(look)})
        if '/Annots' not in sheet:
            sheet[NameObject('/Annots')] = ArrayObject()
        sheet['/Annots'].append(writer._add_object(note))

    def quad(x, y, w, h):
        return ArrayObject(FloatObject(v) for v in (x, y + h, x + w, y + h, x, y, x + w, y))

    def color(*values):
        return ArrayObject(FloatObject(v) for v in values)

    add('/Highlight', (50, 715, 300, 18), '/M gs 1 0.9 0 rg 0 0 300 18 re f',
        {'/QuadPoints': quad(50, 715, 300, 18), '/C': color(1, 0.9, 0)})
    add('/Highlight', (50, 635, 300, 18), None,
        {'/QuadPoints': quad(50, 635, 300, 18), '/C': color(0, 0.9, 0.3)})
    add('/Ink', (380, 545, 150, 50), '0.8 0 0 RG 5 w 5 5 m 50 45 l 95 5 l 145 45 l S', {
        '/C': color(0.8, 0, 0),
        '/InkList': ArrayObject([color(385, 550, 430, 590, 475, 550, 525, 590)]),
    })
    add('/FreeText', (380, 465, 170, 40),
        '1 1 0.8 rg 0 0 170 40 re f 0 0 0.8 rg BT /F1 15 Tf 8 14 Td (Texte ajoute) Tj ET',
        {'/DA': TextStringObject('/Helv 15 Tf 0 0 0.8 rg')})
    add('/Stamp', (380, 380, 150, 45),
        '0 0.5 0.2 RG 4 w 2 2 146 41 re S 0 0.5 0.2 rg BT /F1 22 Tf 28 15 Td (VALIDE) Tj ET', {})
    add('/Square', (380, 300, 150, 45), '0 0 0.9 RG 5 w 3 3 144 39 re S', {'/C': color(0, 0, 0.9)})
    add('/Text', (380, 230, 26, 26), '1 0.6 0 rg 0 0 26 26 re f', {'/Name': NameObject('/Note')})
    result = io.BytesIO()
    writer.write(result)
    page('annotations', 1, 'Annotations', {
        'surlignage': (50, 715, 300, 18), 'surlignage sans dessin fourni': (50, 635, 300, 18),
        'dessin à la main': (380, 545, 150, 50), 'texte ajouté': (380, 465, 170, 40),
        'tampon': (380, 380, 150, 45), 'cadre': (380, 300, 150, 45), 'note': (380, 230, 26, 26),
        'texte de la page': (50, 555, 300, 18),
    })
    return result.getvalue()


# --- Transparency ---

def transparency() -> bytes:
    buffer = io.BytesIO()
    pdf = new(buffer)
    heading(pdf, 'Transparence')
    for y in range(120, 740, 26):
        pdf.drawString(50, y, 'Texte visible à travers les formes transparentes, ligne après ligne, sur toute la largeur.')
    pdf.setFillColorRGB(0.9, 0.1, 0.1, alpha=0.5)
    pdf.circle(170, 620, 80, stroke=0, fill=1)
    pdf.setFillColorRGB(0.1, 0.2, 0.9, alpha=0.5)
    pdf.circle(270, 620, 80, stroke=0, fill=1)
    fade = Image.new('RGBA', (400, 200))
    for x in range(400):
        for y in range(200):
            fade.putpixel((x, y), (0, 130, 70, x * 255 // 399))
    pdf.setFillAlpha(1)
    pdf.drawImage(ImageReader(fade), 50, 360, 400, 130, mask='auto')
    pdf.save()
    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(buffer.getvalue())))
    sheet = writer.pages[0]
    states = sheet['/Resources'].get_object().setdefault(NameObject('/ExtGState'), DictionaryObject()).get_object()
    states[NameObject('/Mult')] = DictionaryObject({NameObject('/BM'): NameObject('/Multiply')})
    extra = StreamObject()
    extra._data = b'\nq /Mult gs 1 0.85 0 rg 50 200 200 100 re f 0 0.8 0.9 rg 170 170 200 100 re f Q\n'
    contents = sheet['/Contents']
    contents = contents.get_object() if not isinstance(contents, ArrayObject) else contents
    original = sheet.raw_get('/Contents')
    parts = list(contents) if isinstance(contents, ArrayObject) else [original]
    sheet[NameObject('/Contents')] = ArrayObject([*parts, writer._add_object(extra)])
    result = io.BytesIO()
    writer.write(result)
    page('transparence', 1, 'Transparence', {
        'rouge à moitié transparent': (100, 580, 60, 80), 'mélange des deux ronds': (195, 590, 50, 60),
        'dégradé, côté transparent': (55, 365, 80, 120), 'dégradé, côté plein': (360, 365, 80, 120),
        'mode « produit »': (175, 205, 70, 60),
    })
    return result.getvalue()


# --- Scans ---

def sheet_image(mode: str, seed: int) -> Image.Image:
    rand = random.Random(seed)
    words = 'lecture page lumière mémoire regard phrase livre temps calme ligne idée chemin'.split()
    image = Image.new('RGB', (1654, 2339), (238, 230, 212) if mode == 'color' else 'white')
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(str(LATIN), 34)
    for row in range(38):
        draw.text((150, 190 + row * 52), ' '.join(rand.choice(words) for _ in range(9)), font=font, fill=(45, 38, 34))
    if mode == 'color':
        draw.ellipse((1050, 1700, 1450, 2100), outline=(170, 30, 40), width=22)
        image = Image.blend(image, Image.effect_noise(image.size, 40).convert('RGB'), 0.12).rotate(
            0.8, fillcolor=(120, 112, 100))
    return image


def scans() -> bytes:
    writer = PdfWriter()

    def add(image: Image.Image, data: bytes, space: str, bits: int, filters: str, extra: dict, rotate: int = 0):
        picture = StreamObject()
        picture._data = data
        picture.update({
            NameObject('/Type'): NameObject('/XObject'), NameObject('/Subtype'): NameObject('/Image'),
            NameObject('/Width'): NumberObject(image.width), NameObject('/Height'): NumberObject(image.height),
            NameObject('/ColorSpace'): NameObject(space), NameObject('/BitsPerComponent'): NumberObject(bits),
            NameObject('/Filter'): NameObject(filters), **extra,
        })
        sheet = writer.add_blank_page(HEIGHT if rotate else WIDTH, WIDTH if rotate else HEIGHT)
        w, h = (HEIGHT, WIDTH) if rotate else (WIDTH, HEIGHT)
        drawing = StreamObject()
        drawing._data = f'q {w} 0 0 {h} 0 0 cm /I Do Q'.encode()
        sheet[NameObject('/Resources')] = DictionaryObject({
            NameObject('/XObject'): DictionaryObject({NameObject('/I'): writer._add_object(picture)})})
        sheet[NameObject('/Contents')] = writer._add_object(drawing)
        if rotate:
            sheet[NameObject('/Rotate')] = NumberObject(rotate)

    def encoded(image: Image.Image, **options) -> bytes:
        out = io.BytesIO()
        image.save(out, **options)
        return out.getvalue()

    color = sheet_image('color', 1)
    add(color, encoded(color, format='JPEG', quality=60), '/DeviceRGB', 8, '/DCTDecode', {})

    black = sheet_image('plain', 2).convert('L').point(lambda value: 255 if value > 150 else 0).convert('1')
    tiff = encoded(black, format='TIFF', compression='group4', strip_size=10**9)
    with Image.open(io.BytesIO(tiff)) as opened:
        offsets, sizes = opened.tag_v2[273], opened.tag_v2[279]
        photometric = opened.tag_v2[262]
    assert len(offsets) == 1
    add(black, tiff[offsets[0]:offsets[0] + sizes[0]], '/DeviceGray', 1, '/CCITTFaxDecode', {
        NameObject('/DecodeParms'): DictionaryObject({
            NameObject('/K'): NumberObject(-1), NameObject('/Columns'): NumberObject(black.width),
            NameObject('/Rows'): NumberObject(black.height),
            NameObject('/BlackIs1'): __import__('pypdf').generic.BooleanObject(photometric == 1),
        })})

    third = sheet_image('color', 3)
    add(third, encoded(third, format='JPEG2000', quality_mode='rates', quality_layers=[40]),
        '/DeviceRGB', 8, '/JPXDecode', {})

    turned = sheet_image('color', 4).rotate(90, expand=True)
    add(turned, encoded(turned, format='JPEG', quality=60), '/DeviceRGB', 8, '/DCTDecode', {}, rotate=90)

    result = io.BytesIO()
    writer.write(result)
    stamp = (375, 80, 150, 155)
    page('scans-varies', 1, 'Scan couleur, JPEG', {'tampon rouge': stamp, 'texte': (55, 500, 400, 200)})
    page('scans-varies', 2, 'Scan noir et blanc, fax G4', {'texte': (55, 500, 400, 200)})
    page('scans-varies', 3, 'Scan couleur, JPEG 2000', {'tampon rouge': stamp, 'texte': (55, 500, 400, 200)})
    page('scans-varies', 4, 'Scan tourné de 90°', {'tampon rouge': stamp, 'texte': (55, 500, 400, 200)})
    return result.getvalue()


def main() -> None:
    work = pathlib.Path(sys.argv[1])
    work.mkdir(parents=True, exist_ok=True)
    (ASSETS / 'reference').mkdir(parents=True, exist_ok=True)
    documents = {
        'arabe': arabic(work), 'formulaire': form(), 'annotations': annotations(),
        'transparence': transparency(), 'scans-varies': scans(),
    }
    for name, data in documents.items():
        (ASSETS / 'pdf' / f'{name}.pdf').write_bytes(data)
        subprocess.run(['pdftoppm', '-r', str(480 / WIDTH * 72), '-png',
                        ASSETS / 'pdf' / f'{name}.pdf', work / f'ref-{name}'], check=True)
        for index, image in enumerate(sorted(work.glob(f'ref-{name}-*.png')), 1):
            Image.open(image).convert('RGB').save(ASSETS / 'reference' / f'{name}-{index}.jpg', quality=92)
        print(f'{name:16}{len(data) / 1024:8.0f} Ko')
    (HERE / 'src/zones.json').write_text(json.dumps(pages, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


main()
