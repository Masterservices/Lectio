"""Documents of trial 0.3.2. Usage: make_safe_pdfs.py <arabic.ttf>, with PyMuPDF installed.

piege.pdf: a pattern repeated every 0.001 point, which keeps PDFium busy for minutes. Same idea as a
test of pdf.js, written here. arabe-sans-police.pdf: Arabic whose font is only named, with real widths, and whose
characters are declared as plain letters, as Word does. asie-sans-police.pdf: the usual Asian fonts, only named.
"""

import pathlib
import sys
import unicodedata

from fontTools.ttLib import TTFont

TARGET = pathlib.Path(__file__).parents[2] / 'modules/lab-pdfium/android/src/main/assets/safe-documents'


def write(name: str, objects: list[str]) -> None:
    data = b'%PDF-1.7\n'
    places = []
    for number, content in enumerate(objects, 1):
        places.append(len(data))
        data += f'{number} 0 obj\n{content}\nendobj\n'.encode('latin1')
    start = len(data)
    data += f'xref\n0 {len(objects) + 1}\n0000000000 65535 f \n'.encode()
    data += b''.join(f'{place:010} 00000 n \n'.encode() for place in places)
    data += f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n'.encode()
    (TARGET / name).write_bytes(data)


def stream(content: str, keys: str = '') -> str:
    return f'<< {keys} /Length {len(content)} >>\nstream\n{content}\nendstream'


def trap() -> None:
    write('piege.pdf', [
        '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Pattern << /P 4 0 R >> >> /Contents 5 0 R >>',
        stream('0 0 10 10 re f', '/PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 10 10] /XStep 0.001 /YStep 0.001 /Resources << >>'),
        stream('/Pattern cs /P scn 0 0 595 842 re f'),
    ])


def arabic(path: str) -> None:
    font = TTFont(path)
    cmap, widths, scale = font.getBestCmap(), font['hmtx'].metrics, 1000 / font['head'].unitsPerEm
    lines = ['ﺔﻗﺭﻮﻟﺍ ءﺮﻗﺃ', 'ﺔﺌﻳﺩﺎﻫ ﺓءﺍﺮﻗ ﺔﺤﻔﺻ']
    letters = sorted({letter for line in lines for letter in line})
    code = {letter: index + 40 for index, letter in enumerate(letters)}
    pairs = '\n'.join(f'<{code[x]:04X}> <{"".join(f"{ord(c):04X}" for c in unicodedata.normalize("NFKC", x))}>' for x in letters)
    unicode = ('/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /A def /CMapType 2 def\n'
               f'1 begincodespacerange <0000> <FFFF> endcodespacerange\n{len(letters)} beginbfchar\n{pairs}\nendbfchar endcmap end end')
    sizes = ' '.join(f'{code[x]} [{round(widths[cmap[ord(x)]][0] * scale)}]' for x in letters)
    drawing = '0.9 0 0.6 rg ' + ' '.join(
        f'BT /F 40 Tf 150 {620 - 120 * row} Td <{"".join(f"{code[x]:04X}" for x in line)}> Tj ET' for row, line in enumerate(lines))
    write('arabe-sans-police.pdf', [
        '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type0 /BaseFont /Arial /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 7 0 R >>',
        stream(drawing),
        '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Arial /CIDToGIDMap /Identity /DW 500 /FontDescriptor 8 0 R '
        f'/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /W [{sizes}] >>',
        stream(unicode),
        '<< /Type /FontDescriptor /FontName /Arial /Flags 32 /FontBBox [-600 -300 2000 1000] /ItalicAngle 0 /Ascent 900 '
        '/Descent -200 /CapHeight 700 /StemV 80 >>',
    ])


def asian() -> None:
    lines = [('STSong-Light', 'UniGB-UCS2-H', 'GB1', '阅读一页书'), ('MSung-Light', 'UniCNS-UCS2-H', 'CNS1', '閱讀一頁書'),
             ('HeiseiKakuGo-W5', 'UniJIS-UCS2-H', 'Japan1', '本を読みます'), ('HYGoThic-Medium', 'UniKS-UCS2-H', 'Korea1', '책을 읽어요')]
    drawing = '0.9 0 0.6 rg ' + ' '.join(
        f'BT /F{row} 40 Tf 150 {700 - 100 * row} Td <{text.encode("utf-16-be").hex()}> Tj ET' for row, (*_, text) in enumerate(lines))
    fonts = ' '.join(f'/F{row} {5 + 3 * row} 0 R' for row in range(len(lines)))
    objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
               f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << {fonts} >> >> /Contents 4 0 R >>',
               stream(drawing)]
    for row, (name, encoding, order, _) in enumerate(lines):
        objects += [
            f'<< /Type /Font /Subtype /Type0 /BaseFont /{name} /Encoding /{encoding} /DescendantFonts [{6 + 3 * row} 0 R] >>',
            f'<< /Type /Font /Subtype /CIDFontType0 /BaseFont /{name} /DW 1000 /FontDescriptor {7 + 3 * row} 0 R '
            f'/CIDSystemInfo << /Registry (Adobe) /Ordering ({order}) /Supplement 0 >> >>',
            f'<< /Type /FontDescriptor /FontName /{name} /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 880 '
            '/Descent -120 /CapHeight 700 /StemV 80 >>']
    write('asie-sans-police.pdf', objects)


TARGET.mkdir(parents=True, exist_ok=True)
trap()
asian()
arabic(sys.argv[1])
