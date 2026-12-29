"""Extra form and annotation cases of the final PDFium audit. Usage, with PyMuPDF installed: make_final_pdfs.py <latin.ttf> <arabic.ttf>

Same code of colours as make_audit_pdfs.py: a saved appearance is magenta and never shows the value.
"""

import json
import pathlib
import sys

import pymupdf
from PIL import Image
from pypdf import PdfReader
from pypdf.generic import ArrayObject, BooleanObject, DictionaryObject, NameObject, NumberObject, StreamObject, TextStringObject

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from make_audit_pdfs import LEFT, ROW, STEP, TOP, attach, base, case, numbers, picture, place  # noqa: E402

N = NameObject
S = TextStringObject
HERE = pathlib.Path(__file__).resolve().parent.parent.parent
ASSETS = HERE / 'modules/lab-pdfium/android/src/main/assets'
TARGET = ASSETS / 'pdfium-documents'


def fonts(writer):
    return DictionaryObject({N('/Font'): DictionaryObject({
        N('/Helv'): writer._add_object(DictionaryObject({
            N('/Type'): N('/Font'), N('/Subtype'): N('/Type1'), N('/BaseFont'): N('/Helvetica'),
            N('/Encoding'): N('/WinAnsiEncoding')})),
        N('/ZaDb'): writer._add_object(DictionaryObject({
            N('/Type'): N('/Font'), N('/Subtype'): N('/Type1'), N('/BaseFont'): N('/ZapfDingbats')})),
    })})


def names(*pairs):
    return DictionaryObject({N(key): value for key, value in pairs})


def forms(cases):
    """(name, what the file holds, function giving the keys of the field)"""
    def text(value, **extra):
        return {'/FT': N('/Tx'), '/V': S(value), **extra}

    def look(writer, drawing=None):
        return {'/AP': names(('/N', picture(writer, drawing) if drawing is not None else picture(writer)))}

    def box(writer, value, state, states=('/Oui', '/Off'), radio=False):
        item = {'/FT': N('/Btn'), '/V': N(value), '/MK': names(('/CA', S('l' if radio else '4')))}
        if state:
            item['/AS'] = N(state)
        if states:
            item['/AP'] = names(('/N', names(*((s, picture(writer) if s != '/Off' else picture(writer, '')) for s in states))))
        if radio:
            item['/Ff'] = NumberObject(1 << 15 | 1 << 14)
        return item

    options = ArrayObject([ArrayObject([S('c1'), S('VALEUR 42')]), ArrayObject([S('c2'), S('AUTRE')])])
    combo = {'/FT': N('/Ch'), '/Ff': NumberObject(1 << 17), '/Opt': options}
    several = {'/FT': N('/Ch'), '/Ff': NumberObject(1 << 21), '/Opt': ArrayObject([S('UN'), S('DEUX'), S('TROIS')]),
               '/V': ArrayObject([S('UN'), S('TROIS')]), '/I': ArrayObject([NumberObject(0), NumberObject(2)])}
    items = [
        ('Texte, apparence périmée', 'vaut 42, montre 10', lambda w: {**text('42'), **look(w, 'BT /Helv 20 Tf 5 8 Td (10) Tj ET')}),
        ('Texte, apparence vide', 'vaut VALEUR 42', lambda w: {**text('VALEUR 42'), **look(w, '')}),
        ('Texte long, plusieurs lignes', 'sans apparence', lambda w: text('PREMIERE LIGNE\nDEUXIEME', **{'/Ff': NumberObject(1 << 12)})),
        ('Texte arabe', 'sans apparence', lambda w: text('مرحبا بالقراءة')),
        ('Texte russe', 'sans apparence', lambda w: text('Привет')),
        ('Texte allemand', 'sans apparence', lambda w: text('Größe, Übung')),
        ('Mot de passe', 'sans apparence', lambda w: text('SECRET', **{'/Ff': NumberObject(1 << 13)})),
        ('Cases de caractères', 'sans apparence', lambda w: text('12345', **{'/Ff': NumberObject(1 << 24), '/MaxLen': NumberObject(5)})),
        ('Champ marqué caché', 'vaut VALEUR 42', lambda w: {**text('VALEUR 42'), **look(w), '/F': NumberObject(2)}),
        ('Impression seulement', 'vaut VALEUR 42', lambda w: {**text('VALEUR 42'), **look(w), '/F': NumberObject(4 | 32)}),
        ('Case : oui, état absent', 'avec apparence', lambda w: box(w, '/Oui', None)),
        ('Case : non, état oui', 'avec apparence', lambda w: box(w, '/Off', '/Oui')),
        ('Case : oui, état inconnu', 'avec apparence', lambda w: box(w, '/Oui', '/Yes')),
        ('Radio : oui, état non', 'avec apparence', lambda w: box(w, '/Oui', '/Off', radio=True)),
        ('Menu, code et libellé', 'vaut c1', lambda w: {**combo, '/V': S('c1')}),
        ('Menu, valeur hors liste', 'vaut LIBRE', lambda w: {**combo, '/Ff': NumberObject(1 << 17 | 1 << 18), '/V': S('LIBRE')}),
        ('Liste, deux choix', 'UN et TROIS', lambda w: several),
        ('Champ sans police', 'vaut VALEUR 42', lambda w: text('VALEUR 42', **{'/DA': S('')})),
        ('Signature', 'avec apparence', lambda w: {'/FT': N('/Sig'), **look(w)}),
        ('Signature', 'sans apparence', lambda w: {'/FT': N('/Sig'), '/V': names(('/Type', N('/Sig')), ('/Name', S('Lectrice')))}),
    ]
    half = 10
    writer = base('Formulaire, cas réels', ['Cas 1 à 10', '', 'Cas 11 à 20'], [], set())
    fields = ArrayObject()
    for index, (kind, column, make) in enumerate(items):
        row, side = index % half, index // half * 2
        item = DictionaryObject({
            N('/Type'): N('/Annot'), N('/Subtype'): N('/Widget'), N('/Rect'): numbers(*place(row, side)),
            N('/F'): NumberObject(4), N('/T'): S(f'cas-{index + 1}'), N('/DA'): S('/Helv 13 Tf 0 0 0 rg'),
        })
        for key, value in make(writer).items():
            item[N(key)] = value
        fields.append(attach(writer, item))
        cases.append(case('final-formulaire', kind, column, row, side, {'value': str(item.get('/V', '')), 'flags': int(item['/F'])}))
    writer._root_object[N('/AcroForm')] = names(('/Fields', fields), ('/DA', S('/Helv 0 Tf 0 g')), ('/DR', fonts(writer)))
    save(writer, 'final-formulaire', [f'{i + 1}. {k}' for i, (k, _, _) in enumerate(items)])


def marks(cases):
    items = [
        ('Surlignage multiplié', 'apparence avec transparence', '/Highlight', 4, None),
        ('Surlignage, opacité 40 %', 'sans apparence', '/Highlight', 4, {'/CA': numbers(0.4)[0]}),
        ('Tampon, impression seulement', 'avec apparence', '/Stamp', 4 | 32, None),
        ('Tampon, invisible si inconnu', 'avec apparence', '/Stamp', 1 | 4, None),
        ('Type inconnu', 'avec apparence', '/Inconnu', 4, None),
        ('Calque masqué', 'avec apparence', '/Square', 4, 'calque'),
        ('Texte ajouté français', 'sans apparence', '/FreeText', 4, {'/DA': S('/Helv 13 Tf 0 0 0 rg')}),
        ('Texte ajouté arabe', 'sans apparence', '/FreeText', 4, {'/DA': S('/Helv 13 Tf 0 0 0 rg'), '/Contents': S('مرحبا')}),
        ('Tampon tourné', 'avec apparence', '/Stamp', 4 | 16, {'/Rotate': NumberObject(90)}),
        ('Note repliée', 'sans apparence', '/Text', 4 | 8 | 16, {'/Name': N('/Comment'), '/Open': BooleanObject(False)}),
    ]
    writer = base('Annotations, cas réels', ['Cas 1 à 10'], [], set())
    layer = writer._add_object(names(('/Type', N('/OCG')), ('/Name', S('Masqué'))))
    writer._root_object[N('/OCProperties')] = names(
        ('/OCGs', ArrayObject([layer])), ('/D', names(('/OFF', ArrayObject([layer])), ('/Order', ArrayObject([layer])))))
    for row, (kind, column, subtype, flags, extra) in enumerate(items):
        x1, y1, x2, y2 = where = place(row, 0)
        item = DictionaryObject({
            N('/Type'): N('/Annot'), N('/Subtype'): N(subtype), N('/Rect'): numbers(*where), N('/F'): NumberObject(flags),
            N('/C'): numbers(0, 0.3, 0.9) if subtype != '/FreeText' else numbers(0.8, 0.9, 1), N('/Contents'): S('TEXTE 42'),
        })
        if subtype == '/Highlight':
            item[N('/QuadPoints')] = numbers(x1, y2, x2, y2, x1, y1, x2, y1)
        if isinstance(extra, dict):
            for key, value in extra.items():
                item[N(key)] = value
        if extra == 'calque':
            item[N('/OC')] = layer
        if 'avec' in column.split() or row == 0:
            look = picture(writer) if row else picture(writer, '/M gs 0.9 0 0.6 rg 0 0 92 36 re f')
            if not row:
                look.get_object()[N('/Resources')] = names(('/ExtGState', names(('/M', names(('/BM', N('/Multiply')))))))
            item[N('/AP')] = names(('/N', look))
        attach(writer, item)
        cases.append(case('final-annotations', kind, column, row, 0, {'type': subtype, 'flags': flags}))
    save(writer, 'final-annotations', [f'{i + 1}. {item[0]}' for i, item in enumerate(items)])


def missing_fonts():
    """Text whose font is only named. Its characters are given apart (ToUnicode), as Word or Excel do."""
    from fontTools.ttLib import TTFont
    writer = base('Polices absentes du fichier', [], [], set())
    page = writer.pages[0]
    table = page['/Resources']['/Font']
    lines = [
        ('Français', 'Arial', 'La lecture, l’été, un œuf'), ('Anglais', 'Arial,Bold', 'A quiet reading page'),
        ('Allemand', 'TimesNewRoman', 'Größe, Übung, schön'), ('Russe', 'Arial', 'Тихая страница для чтения'),
        ('Russe gras', 'TimesNewRoman,Bold', 'Номер полиса'), ('Polonais', 'Calibri', 'Zażółć gęślą jaźń'),
        ('Arabe', 'Arial', 'ﺔﻗﺭﻮﻟﺍ ءﺮﻗﺃ'),
    ]
    source = TTFont(sys.argv[1])
    arabic = TTFont(sys.argv[2])
    drawing = []
    for row, (label, font, text) in enumerate(lines):
        glyphs = (arabic if label == 'Arabe' else source).getBestCmap()
        order = (arabic if label == 'Arabe' else source).getReverseGlyphMap()
        codes = [order[glyphs[ord(letter)]] for letter in text]
        pairs = '\n'.join(f'<{code:04X}> <{ord(letter):04X}>' for code, letter in sorted(set(zip(codes, text))))
        unicode = StreamObject()
        unicode._data = ('/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /A def /CMapType 2 def\n'
                         '1 begincodespacerange <0000> <FFFF> endcodespacerange\n'
                         f'{len(set(codes))} beginbfchar\n{pairs}\nendbfchar endcmap end end').encode()
        bold = 'Bold' in font
        descriptor = writer._add_object(names(
            ('/Type', N('/FontDescriptor')), ('/FontName', N(f'/{font}')), ('/Flags', NumberObject(32)),
            ('/FontBBox', numbers(-600, -300, 2000, 1000)), ('/ItalicAngle', NumberObject(0)), ('/Ascent', NumberObject(900)),
            ('/Descent', NumberObject(-200)), ('/CapHeight', NumberObject(700)), ('/StemV', NumberObject(120 if bold else 80))))
        child = writer._add_object(names(
            ('/Type', N('/Font')), ('/Subtype', N('/CIDFontType2')), ('/BaseFont', N(f'/{font}')), ('/CIDToGIDMap', N('/Identity')),
            ('/CIDSystemInfo', names(('/Registry', S('Adobe')), ('/Ordering', S('Identity')), ('/Supplement', NumberObject(0)))),
            ('/DW', NumberObject(560)), ('/FontDescriptor', descriptor)))
        table[N(f'/M{row}')] = writer._add_object(names(
            ('/Type', N('/Font')), ('/Subtype', N('/Type0')), ('/BaseFont', N(f'/{font}')), ('/Encoding', N('/Identity-H')),
            ('/DescendantFonts', ArrayObject([child])), ('/ToUnicode', writer._add_object(unicode))))
        drawing.append(f'BT /M{row} 22 Tf 150 {TOP - row * ROW} Td <{"".join(f"{code:04X}" for code in codes)}> Tj ET')
    stream = StreamObject()
    stream._data = '\n'.join(drawing).encode()
    page[N('/Contents')] = ArrayObject([page.raw_get('/Contents'), writer._add_object(stream)])
    save(writer, 'final-polices', [f'{label}, {font}' for label, font, _ in lines])


def save(writer, name, labels):
    """Writes the labels above the boxes, in the page itself."""
    from io import BytesIO

    from reportlab.pdfgen import canvas
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(595, 842), invariant=1)
    pdf.setFont('Helvetica', 7)
    for index, label in enumerate(labels):
        pdf.drawString(LEFT + index // 10 * 2 * STEP, TOP - index % 10 * ROW + 39, label)
    pdf.save()
    writer.pages[0].merge_page(PdfReader(BytesIO(buffer.getvalue())).pages[0])
    with (TARGET / f'{name}.pdf').open('wb') as file:
        writer.write(file)
    page = pymupdf.open(TARGET / f'{name}.pdf')[0]
    for width in (480, 1080):
        scale = width / page.rect.width
        pixels = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), annots=True, alpha=False)
        image = Image.frombytes('RGB', (pixels.width, pixels.height), pixels.samples)
        image.resize((width, round(width * page.rect.height / page.rect.width))).save(
            ASSETS / 'pdfium-references' / f'{name}-1-{width}.webp', quality=88, method=6)


if __name__ == '__main__':
    found: list[dict] = []
    forms(found)
    marks(found)
    missing_fonts()
    (HERE / 'src/final').mkdir(exist_ok=True)
    (HERE / 'src/final/cases.json').write_text(json.dumps(found, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(found), 'cases')
