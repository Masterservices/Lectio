"""Makes the fonts used when a PDF only names its font: Liberation, with the Arabic letters of Noto Naskh.

Usage: make_fallback_fonts.py <folder of Liberation 2.1.5> <folder of @expo-google-fonts/noto-naskh-arabic>
Both are free (OFL 1.1). The licence asks for another name once changed: "Lectio Secours".
Glyph numbers of Liberation are kept, because some PDFs give only the number used by Arial or Times.
"""

import pathlib
import sys

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.ttLib.scaleUpem import scale_upem

TARGET = pathlib.Path(__file__).parents[2] / 'modules/lab-pdfium/android/src/main/assets/pdfium-fonts'
STYLES = ('Regular', 'Bold', 'Italic', 'BoldItalic')
LANGUAGES = [(0x20, 0x24F), (0x2B0, 0x530), (0x1E00, 0x1EFF), (0x2000, 0x206F), (0x20A0, 0x20BF), (0x2100, 0x22FF), (0x25A0, 0x25FF),
             (0xFB00, 0xFB06)]


def inside(code: int, ranges) -> bool:
    return any(first <= code <= last for first, last in ranges)


def add_arabic(font: TTFont, source: pathlib.Path) -> None:
    arabic = TTFont(source)
    scale_upem(arabic, font['head'].unitsPerEm)
    wanted = {code: name for code, name in arabic.getBestCmap().items()
              if inside(code, [(0x600, 0x6FF), (0x750, 0x77F), (0xFB50, 0xFDFF), (0xFE70, 0xFEFC)])}
    names = {}

    def copy(name: str) -> str:
        if name in names:
            return names[name]
        names[name] = target = f'arabe.{name}'
        glyph = arabic['glyf'][name]
        if glyph.isComposite():
            for part in glyph.components:
                part.glyphName = copy(part.glyphName)
        font.setGlyphOrder([*font.getGlyphOrder(), target])
        font['glyf'].glyphs[target] = glyph
        font['glyf'].glyphOrder = font.getGlyphOrder()
        font['hmtx'].metrics[target] = arabic['hmtx'].metrics[name]
        return target

    for name in wanted.values():
        arabic['glyf'][name].expand(arabic['glyf'])
    for code, name in wanted.items():
        target = copy(name)
        for table in font['cmap'].tables:
            if table.isUnicode():
                table.cmap[code] = target
    font['maxp'].numGlyphs = len(font.getGlyphOrder())


def main() -> None:
    liberation, naskh = map(pathlib.Path, sys.argv[1:3])
    TARGET.mkdir(parents=True, exist_ok=True)
    for family in ('Sans', 'Serif', 'Mono'):
        for style in STYLES if family != 'Mono' else STYLES[:2]:
            font = TTFont(liberation / f'Liberation{family}-{style}.ttf')
            options = Options()
            options.retain_gids = True
            options.hinting = False
            options.layout_features = []
            options.notdef_outline = True
            options.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'DSIG', 'FFTM']
            subset = Subsetter(options)
            subset.populate(unicodes=[code for code in font.getBestCmap() if inside(code, LANGUAGES)])
            subset.subset(font)
            weight = 'Bold' if 'Bold' in style else 'Regular'
            number = '700Bold' if weight == 'Bold' else '400Regular'
            if family != 'Mono':
                add_arabic(font, naskh / number / f'NotoNaskhArabic_{number}.ttf')
            font['post'].formatType = 3
            for record in list(font['name'].names):
                if record.nameID in (1, 3, 4, 6, 16):
                    text = f'Lectio Secours {family}' + ('' if record.nameID in (1, 16) else f' {style}')
                    record.string = text.replace(' ', '') if record.nameID == 6 else text
                elif record.nameID == 7:
                    font['name'].names.remove(record)
            path = TARGET / f'{family}-{style}.ttf'
            font.save(path)
            print(path.name, path.stat().st_size, len(font.getGlyphOrder()))


main()
