"""PDFs that need a lot of memory, written here for the lab. Usage: make_heavy_pdfs.py <folder>

Small files on purpose, except the last one: the size of a file says nothing about the memory it needs.
"""

import pathlib
import sys
import zlib

OUT = pathlib.Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)


def write(name, objects):
    """objects: bytes, or a function that writes to the file."""
    with open(OUT / f'{name}.pdf', 'wb') as file:
        file.write(b'%PDF-1.7\n')
        places = []
        for number, content in enumerate(objects, 1):
            places.append(file.tell())
            file.write(f'{number} 0 obj\n'.encode())
            content(file) if callable(content) else file.write(content if isinstance(content, bytes) else content.encode())
            file.write(b'\nendobj\n')
        start = file.tell()
        file.write(f'xref\n0 {len(objects) + 1}\n0000000000 65535 f \n'.encode())
        file.write(b''.join(f'{place:010} 00000 n \n'.encode() for place in places))
        file.write(f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n'.encode())
    print(name, (OUT / f'{name}.pdf').stat().st_size)


def stream(data, keys=''):
    data = data.encode() if isinstance(data, str) else data
    return f'<< {keys} /Length {len(data)} >>\nstream\n'.encode() + data + b'\nendstream'


def zeros(size, value=b'\0'):
    """size bytes, all the same, compressed without holding them."""
    pack, parts, block = zlib.compressobj(9), [], value * (1 << 20)
    while size > 0:
        parts.append(pack.compress(block[:size]))
        size -= len(block)
    return b''.join(parts) + pack.flush()


def document(name, contents, resources='<< >>', box='0 0 595 842', extra=()):
    """One heavy page, then a light one: reading must be able to go on."""
    count = len(contents) if isinstance(contents, list) else 1
    contents = contents if isinstance(contents, list) else [contents]
    light = b'BT /F 40 Tf 60 700 Td (Page suivante) Tj ET'
    base = 5
    pages = [f'<< /Type /Page /Parent 2 0 R /MediaBox [{box}] /Resources {resources} /Contents {base + i} 0 R >>' for i in range(count)]
    first = base + count + len(extra)
    write(name, ['<< /Type /Catalog /Pages 2 0 R >>',
                 f'<< /Type /Pages /Kids [{" ".join(f"{first + i} 0 R" for i in range(count))} 3 0 R] /Count {count + 1} >>',
                 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents 4 0 R >>',
                 stream(light), *contents, *extra, *pages])


label = 'BT /F 40 Tf 60 780 Td (Page lourde) Tj ET '
font = '/Font << /F << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >>'
for side in (6000, 12000, 20000):  # 108 MB, 432 MB and 1.2 GB once decoded
    image = stream(zeros(side * side * 3, b'\x60'), f'/Type /XObject /Subtype /Image /Width {side} /Height {side} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode')
    document(f'lourd-image-{side}', stream(label + 'q 400 0 0 400 90 300 cm /I Do Q'), f'<< {font} /XObject << /I 6 0 R >> >>', extra=[image])
document('lourd-contenu', stream(zeros(900 << 20, b' '), '/Filter /FlateDecode'), f'<< {font} >>')
# The same between two light pages, the three on one screen: a page that fails must not touch the others.
document('page-au-milieu', [stream('0 0 1 rg 0 0 595 300 re f'), stream(zeros(900 << 20, b' '), '/Filter /FlateDecode')], f'<< {font} >>', box='0 0 595 300')
# Millions of small objects: many small requests, and not one large one.
path = zlib.compress(('0 0 m 9 9 l 5 7 l S ' * 3_000_000).encode(), 9)
document('lourd-traits', stream(path, '/Filter /FlateDecode'), f'<< {font} >>')
# Transparent groups, one inside the other: each needs an image of the whole page.
depth = 300
groups = [stream('/G gs ' + (f'/X{i + 1} Do' if i + 1 < depth else '1 0 0 rg 0 0 300 300 re f'),
                 f'/Type /XObject /Subtype /Form /BBox [0 0 595 842] /Group << /S /Transparency /I true >> /Resources << /ExtGState << /G << /ca 0.9 /CA 0.9 /BM /Multiply >> >> /XObject << /X{i + 1} {6 + i + 1 if i + 1 < depth else 6} 0 R >> >>')
          for i in range(depth)]
document('lourd-groupes', stream(label + '/G gs /X0 Do'), f'<< {font} /ExtGState << /G << /ca 0.9 /BM /Multiply >> >> /XObject << /X0 6 0 R >> >>', extra=groups)
document('grande-page', stream('1 0 0 RG 40 w 100 100 14000 14000 re S 0 0 1 rg 6000 6000 2000 2000 re f'), box='0 0 14400 14400')
document('page-tres-haute', stream('0 0 1 rg 0 0 100 14400 re f 1 0 0 rg 0 7000 200 400 re f'), box='0 0 200 14400')
# Slow pages, each about 130 MB: PDFium keeps the pages it has read, so they also add up.
slow = [stream(zlib.compress((f'BT /F 40 Tf 60 780 Td (Page lente {i + 1}) Tj ET ' + '0 0 m 9 9 l 5 7 l S ' * 400_000).encode(), 9), '/Filter /FlateDecode')
        for i in range(12)]
document('pages-lentes', slow, f'<< {font} >>')
# Decoded images the engine must hold whole. Pillow writes the JPEG 2000 one.
side = 12000
document('lourd-masque', stream(label + 'q 300 200 -200 300 290 250 cm /I Do Q'), f'<< {font} /XObject << /I 6 0 R >> >>', extra=[
    stream(zeros(side * side * 3, b'\x60'), f'/Type /XObject /Subtype /Image /Width {side} /Height {side} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /SMask 7 0 R'),
    stream(zeros(side * side, b'\x90'), f'/Type /XObject /Subtype /Image /Width {side} /Height {side} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode')])
try:
    import io

    from PIL import Image
    data = io.BytesIO()
    Image.linear_gradient('L').resize((9000, 9000)).convert('RGB').save(data, 'JPEG2000', quality_mode='rates', quality_layers=[200])
    document('lourd-jpx', stream(label + 'q 400 0 0 400 90 300 cm /I Do Q'), f'<< {font} /XObject << /I 6 0 R >> >>',
             extra=[stream(data.getvalue(), '/Type /XObject /Subtype /Image /Width 9000 /Height 9000 /Filter /JPXDecode')])
except ImportError:
    print('lourd-jpx: needs Pillow')
# A very large file: 400 pages, each with its own image that does not compress.
import random
draw = random.Random(1)


def noise(file):
    data = draw.randbytes(1000 * 1000)
    file.write(stream(data, '/Type /XObject /Subtype /Image /Width 1000 /Height 1000 /ColorSpace /DeviceGray /BitsPerComponent 8'))


count = 400
write('tres-volumineux', ['<< /Type /Catalog /Pages 2 0 R >>',
                          f'<< /Type /Pages /Kids [{" ".join(f"{3 + 3 * i} 0 R" for i in range(count))}] /Count {count} >>',
                          *[part for i in range(count) for part in (
                              f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << {font} /XObject << /I {5 + 3 * i} 0 R >> >> /Contents {4 + 3 * i} 0 R >>',
                              stream(f'BT /F 40 Tf 60 780 Td (Page {i + 1}) Tj ET q 400 0 0 400 90 300 cm /I Do Q'), noise)]])
# No table, and words between the objects: everything must be read before the first page, which is slow.
parts = [stream(label, ''), '<< /Type /Catalog /Pages 3 0 R >>', '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
         f'<< /Type /Page /Parent 3 0 R /MediaBox [0 0 595 842] /Resources << {font} >> /Contents 1 0 R >>']
with open(OUT / 'ouverture-lente.pdf', 'wb') as file:
    file.write(b'%PDF-1.7\n' + b'12 34 abc 7 ' * 4_000_000)  # 8 millions took 10 s at times: the limit itself
    for number, part in enumerate(parts, 1):
        file.write(f'\n{number} 0 obj\n'.encode() + (part if isinstance(part, bytes) else part.encode()) + b'\nendobj\n')
    file.write(b'trailer\n<< /Root 2 0 R /Size 5 >>\n%%EOF\n')
