"""Compares the Android screenshots of two runs. Usage: compare_screenshots.py BEFORE AFTER OUTPUT

Writes before/after images of the reader, and reports which other screens changed.
"""

import pathlib
import sys

from PIL import Image, ImageChops, ImageDraw

BEFORE, AFTER, OUT = map(pathlib.Path, sys.argv[1:4])
OUT.mkdir(parents=True, exist_ok=True)
STATUS_BAR = 40 * 3  # its clock changes

GROUPS = {
    'portrait-clair': ('reader-portrait', ['fr-light-page1', 'ar-light-page1', 'en-light-page1',
                                           'ru-light-page1', 'de-light-page1']),
    'portrait-sombre': ('reader-portrait', ['fr-dark-page1', 'ar-dark-page1', 'en-dark-page1',
                                            'ru-dark-page1', 'de-dark-page1']),
    'grand-texte': ('reader-sizes', ['fr-size30', 'ar-size30', 'de-size30',
                                     'fr-android-text-200', 'ar-android-text-200']),
    'largeurs': ('reader-displays', ['fr-width320', 'ar-width320', 'fr-width412', 'ar-width412',
                                     'fr-width820']),
    'paysage': ('reader-landscape', ['fr-light-landscape', 'ar-light-landscape',
                                     'ar-dark-landscape']),
}


def montage(name: str, folder: str, shots: list[str]) -> None:
    width, header, gap = 330, 36, 16
    rows = []
    for root in (BEFORE, AFTER):
        row = []
        for shot in shots:
            path = root / folder / f'{shot}.png'
            if path.exists():
                image = Image.open(path).convert('RGB')
            else:  # the app had closed, so no picture was taken
                image = Image.new('RGB', (1080, 1920), '#FFD9D9')
                ImageDraw.Draw(image).text((300, 900), 'APP CLOSED', fill='#900', font_size=80)
            row.append(image.resize((width, image.height * width // image.width)))
        rows.append(row)
    height = max(image.height for row in rows for image in row)
    sheet = Image.new('RGB', (gap + len(shots) * (width + gap), 2 * (height + header + gap)),
                      '#DDD8E8')
    draw = ImageDraw.Draw(sheet)
    for index, row in enumerate(rows):
        top = index * (height + header + gap)
        draw.text((gap, top + 6), ('AVANT', 'APRES')[index], fill='#19151F', font_size=24)
        for column, image in enumerate(row):
            sheet.paste(image, (gap + column * (width + gap), top + header))
    sheet.save(OUT / f'avant-apres-{name}.png')


for name, (folder, shots) in GROUPS.items():
    montage(name, folder, shots)

same, changed = 0, []
for path in sorted((BEFORE / 'android-check').glob('*.png')):
    if 'reader' in path.name:
        continue
    images = [Image.open(root / 'android-check' / path.name).convert('RGB')
              for root in (BEFORE, AFTER)]
    images = [image.crop((0, STATUS_BAR, *image.size)) for image in images]
    difference = ImageChops.difference(*images).convert('L').point(lambda v: 255 if v > 24 else 0)
    if difference.getbbox():
        changed.append(path.stem)
    else:
        same += 1
print(f'Screens other than the reader: {same} identical, {len(changed)} changed')
print('Changed:', ', '.join(changed) or 'none')
unexpected = [name for name in changed if 'settings' not in name]
print('Unexpected changes:', ', '.join(unexpected) or 'none')
sys.exit(1 if unexpected else 0)
