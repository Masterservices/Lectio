"""Builds the audit documents: one place per kind of form field or annotation, and per appearance.

A PDF viewer can show a field in two ways: draw the saved picture (its "appearance"), or rebuild one
from the value. To tell them apart, saved appearances here are MAGENTA and never contain the value;
what a viewer rebuilds is not magenta. A green frame marks the page edges, to find it on a screen.

It then reads the files back with another library and writes what they really contain.
"""

import io
import json
import pathlib

from pypdf import PdfReader, PdfWriter
from pypdf.generic import (
    ArrayObject, BooleanObject, DictionaryObject, FloatObject, NameObject, NumberObject, StreamObject,
    TextStringObject,
)
from reportlab.pdfgen import canvas

HERE = pathlib.Path(__file__).resolve().parent.parent
ASSETS = HERE / 'modules/lab-probe/android/src/main/assets/pdf'
WIDTH, HEIGHT = 595, 842
LEFT, STEP, TOP, ROW = 150, 108, 720, 74
BOX = (92, 36)
MAGENTA = '0.9 0 0.6'
N = NameObject


def numbers(*values) -> ArrayObject:
    return ArrayObject(FloatObject(value) for value in values)


def base(title: str, columns: list[str], rows: list[str], flat: set[tuple[int, int]]) -> PdfWriter:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(WIDTH, HEIGHT), invariant=1)
    pdf.setStrokeColorRGB(0, 0.6, 0.2)
    pdf.setLineWidth(6)
    pdf.rect(3, 3, WIDTH - 6, HEIGHT - 6)
    pdf.setFillColorRGB(0, 0, 0)
    pdf.setFont('Helvetica-Bold', 15)
    pdf.drawString(24, 806, title)
    pdf.setFont('Helvetica', 8)
    for index, column in enumerate(columns):
        for line, text in enumerate(column.split('|')):
            pdf.drawString(LEFT + index * STEP, 782 - line * 10, text)
    for index, row in enumerate(rows):
        pdf.drawString(20, TOP - index * ROW + 14, row)
    pdf.setFillColorRGB(0.9, 0, 0.6)
    for row, column in flat:
        pdf.rect(LEFT + column * STEP, TOP - row * ROW, *BOX, stroke=0, fill=1)
    pdf.save()
    return PdfWriter(clone_from=PdfReader(io.BytesIO(buffer.getvalue())))


def place(row: int, column: int) -> tuple[float, float, float, float]:
    x, y = LEFT + column * STEP, TOP - row * ROW
    return x, y, x + BOX[0], y + BOX[1]


def picture(writer: PdfWriter, drawing: str = f'{MAGENTA} rg 0 0 92 36 re f') -> object:
    stream = StreamObject()
    stream._data = drawing.encode()
    stream.update({
        N('/Type'): N('/XObject'), N('/Subtype'): N('/Form'), N('/BBox'): numbers(0, 0, *BOX),
        N('/Resources'): DictionaryObject(),
    })
    return writer._add_object(stream)


def attach(writer: PdfWriter, item: DictionaryObject):
    sheet = writer.pages[0]
    if '/Annots' not in sheet:
        sheet[N('/Annots')] = ArrayObject()
    reference = writer._add_object(item)
    sheet['/Annots'].append(reference)
    return reference


FORM_COLUMNS = [
    'Valeur +|apparence', 'Valeur, sans|apparence', 'Valeur, apparence|invalide', 'Aplati dans|la page',
]
FORM_ROWS = [
    'Champ texte', 'Case cochée', 'Case : oui, état non', 'Bouton radio choisi', 'Liste déroulante', 'Liste ouverte',
    'Bouton', 'Champ vide',
]
KINDS = ['texte', 'case', 'case-contradictoire', 'radio', 'deroulante', 'liste', 'bouton', 'vide']


def form(need: bool) -> PdfWriter:
    title = f'Formulaire, « reconstruire les apparences » : {"oui" if need else "non"}'
    writer = base(title, FORM_COLUMNS, FORM_ROWS, {(row, 3) for row in range(len(KINDS)) if KINDS[row] != 'vide'})
    fields = ArrayObject()
    for row, kind in enumerate(KINDS):
        for column in range(3):
            box = place(row, column)
            item = DictionaryObject({
                N('/Type'): N('/Annot'), N('/Subtype'): N('/Widget'), N('/Rect'): numbers(*box),
                N('/F'): NumberObject(4), N('/T'): TextStringObject(f'{kind}-{column}'),
                N('/DA'): TextStringObject('/Helv 13 Tf 0 0 0 rg'),
            })
            toggle = kind in ('case', 'case-contradictoire', 'radio')
            if kind in ('texte', 'vide'):
                item[N('/FT')] = N('/Tx')
                if kind == 'texte':
                    item[N('/V')] = TextStringObject('VALEUR 42')
            elif toggle:
                item[N('/FT')] = N('/Btn')
                item[N('/V')] = N('/Oui')
                item[N('/AS')] = N('/Off' if kind == 'case-contradictoire' else '/Oui')
                item[N('/MK')] = DictionaryObject({N('/CA'): TextStringObject('l' if kind == 'radio' else '4')})
                if kind == 'radio':
                    item[N('/Ff')] = NumberObject(1 << 15 | 1 << 14)
            elif kind == 'bouton':
                item[N('/FT')] = N('/Btn')
                item[N('/Ff')] = NumberObject(1 << 16)
                item[N('/MK')] = DictionaryObject({
                    N('/CA'): TextStringObject('ENVOYER'), N('/BG'): numbers(0.8, 0.8, 0.8),
                })
            else:
                item[N('/FT')] = N('/Ch')
                item[N('/Ff')] = NumberObject(1 << 17 if kind == 'deroulante' else 0)
                item[N('/Opt')] = ArrayObject(TextStringObject(text) for text in ('VALEUR 42', 'AUTRE'))
                item[N('/V')] = TextStringObject('VALEUR 42')
            if column == 0:
                drawn = picture(writer)
                empty = picture(writer, '')
                item[N('/AP')] = DictionaryObject({
                    N('/N'): DictionaryObject({N('/Oui'): drawn, N('/Off'): empty}) if toggle else drawn,
                })
            elif column == 2:
                # A state or a stream that does not exist.
                broken = DictionaryObject({N('/Absent'): picture(writer)}) if toggle else DictionaryObject()
                item[N('/AP')] = DictionaryObject({N('/N'): broken})
            fields.append(attach(writer, item))
    font = DictionaryObject({
        N('/Type'): N('/Font'), N('/Subtype'): N('/Type1'), N('/BaseFont'): N('/Helvetica'),
        N('/Encoding'): N('/WinAnsiEncoding'),
    })
    dingbats = DictionaryObject({N('/Type'): N('/Font'), N('/Subtype'): N('/Type1'), N('/BaseFont'): N('/ZapfDingbats')})
    writer._root_object[N('/AcroForm')] = DictionaryObject({
        N('/Fields'): fields, N('/NeedAppearances'): BooleanObject(need),
        N('/DA'): TextStringObject('/Helv 13 Tf 0 0 0 rg'),
        N('/DR'): DictionaryObject({N('/Font'): DictionaryObject({
            N('/Helv'): writer._add_object(font), N('/ZaDb'): writer._add_object(dingbats),
        })}),
    })
    return writer


NOTE_COLUMNS = ['Apparence|enregistrée', 'Sans|apparence', 'Apparence, sans|droit d’impression', 'Aplati dans|la page']
NOTES = [
    ('surlignage', '/Highlight', 'Surlignage'), ('dessin', '/Ink', 'Dessin à main levée'),
    ('texte', '/FreeText', 'Texte ajouté'), ('tampon', '/Stamp', 'Tampon'), ('cadre', '/Square', 'Cadre'),
    ('note', '/Text', 'Note'), ('surlignage-masque', '/Highlight', 'Surlignage masqué'),
]


def notes() -> PdfWriter:
    writer = base('Annotations', NOTE_COLUMNS, [label for _, _, label in NOTES],
                  {(row, 3) for row in range(len(NOTES) - 1)})
    for row, (kind, subtype, _) in enumerate(NOTES):
        for column in range(3):
            x1, y1, x2, y2 = box = place(row, column)
            flags = 0 if column == 2 else 4
            if kind == 'surlignage-masque':
                flags |= 2
            item = DictionaryObject({
                N('/Type'): N('/Annot'), N('/Subtype'): N(subtype), N('/Rect'): numbers(*box),
                N('/F'): NumberObject(flags), N('/C'): numbers(0, 0.3, 0.9), N('/Contents'): TextStringObject('NOTE 42'),
                N('/BS'): DictionaryObject({N('/W'): NumberObject(5)}),
            })
            if subtype == '/Highlight':
                item[N('/QuadPoints')] = numbers(x1, y2, x2, y2, x1, y1, x2, y1)
            elif subtype == '/Ink':
                item[N('/InkList')] = ArrayObject([numbers(x1 + 5, y1 + 5, x1 + 45, y2 - 5, x2 - 5, y1 + 5)])
            elif subtype == '/FreeText':
                item[N('/DA')] = TextStringObject('/Helv 14 Tf 0 0.3 0.9 rg')
            elif subtype == '/Stamp':
                item[N('/Name')] = N('/Approved')
            elif subtype == '/Text':
                item[N('/Name')] = N('/Note')
            if column != 1:
                item[N('/AP')] = DictionaryObject({N('/N'): picture(writer)})
            attach(writer, item)
    return writer


def appearance(item: DictionaryObject) -> str:
    """What the file itself contains, read back without drawing anything."""
    normal = item.get('/AP', {}).get('/N')
    if normal is None:
        return 'absente'
    normal = normal.get_object()
    if isinstance(normal, StreamObject):
        return 'enregistrée'
    state = normal.get(item.get('/AS', '/Off'))
    if state is None:
        return 'invalide'
    return 'enregistrée' if state.get_object().get_data() else 'enregistrée, vide'


def main() -> None:
    cases = []
    for name, writer in (
        ('audit-formulaire', form(False)), ('audit-formulaire-reconstruire', form(True)), ('audit-annotations', notes()),
    ):
        target = ASSETS / f'{name}.pdf'
        with target.open('wb') as file:
            writer.write(file)
        page = PdfReader(target).pages[0]
        found = [note.get_object() for note in page['/Annots']]
        kinds = [kind for kind, _, _ in NOTES] if name == 'audit-annotations' else KINDS
        columns = NOTE_COLUMNS if name == 'audit-annotations' else FORM_COLUMNS
        for index, item in enumerate(found):
            row, column = divmod(index, 3)
            assert [round(float(v)) for v in item['/Rect']] == [round(v) for v in place(row, column)]
            cases.append(case(name, kinds[row], columns[column], row, column, {
                'type': item.get('/FT') or item['/Subtype'], 'value': str(item.get('/V', '')),
                'state': item.get('/AS', ''), 'appearance': appearance(item), 'flags': int(item['/F']),
            }))
        for row, kind in enumerate(kinds):
            if kind not in ('vide', 'surlignage-masque'):
                cases.append(case(name, kind, columns[3], row, 3, {
                    'type': 'contenu de la page', 'value': '', 'state': '', 'appearance': 'aplatie', 'flags': 0,
                }))
        print(name, len(found), 'annotations', target.stat().st_size, 'octets')
    (HERE / 'src/audit-cases.json').write_text(json.dumps(cases, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def case(document: str, kind: str, column: str, row: int, index: int, content: dict) -> dict:
    x1, y1, x2, y2 = place(row, index)
    return {
        'document': document, 'kind': kind, 'column': column.replace('|', ' '), 'file': content,
        'box': [round(v, 4) for v in (x1 / WIDTH, 1 - y2 / HEIGHT, x2 / WIDTH, 1 - y1 / HEIGHT)],
    }


if __name__ == '__main__':
    main()
