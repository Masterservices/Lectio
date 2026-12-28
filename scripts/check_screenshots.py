"""Checks the screenshots saved by android_check.py. Usage: check_screenshots.py FOLDER

Confirms that all are present and readable, that light and dark really differ, and that the
orange mark of the active tab is on the expected side: mirrored in Arabic only.
Needs Pillow. It does not judge whether a screen looks good.
"""

import hashlib
import json
import pathlib
import statistics
import sys

from PIL import Image

FOLDER = pathlib.Path(sys.argv[1])
SIZE = (1080, 1920)
SCALE = 3
LANGUAGES = ['fr', 'en', 'ar', 'ru', 'de']
SCREENS = ['1-home', '2-library', '3-progress', '4-settings', '5-reader', '6-reader-settings']
OTHERS = ['empty-1-home', 'empty-2-library', 'empty-3-progress', 'empty-4-import'] + [
    f'large-{language}-{name}' for language in ('de', 'ar')
    for name in ('home', 'library', 'settings')
]
MARK = {'light': (0xD9, 0x66, 0x1A), 'dark': (0xF2, 0x9A, 0x52)}

problems = []
seen = {}


def load(name):
    try:
        image = Image.open(FOLDER / f'{name}.png').convert('RGB')
    except (OSError, ValueError) as error:
        problems.append(f'{name}: {error}')
        return None
    if image.size != SIZE:
        problems.append(f'{name}: size {image.size}')
    # Leave out the status bar, whose clock makes every image different.
    digest = hashlib.sha256(image.crop((0, 40 * SCALE, *SIZE)).tobytes()).hexdigest()
    if digest in seen:
        problems.append(f'{name}: same image as {seen[digest]}')
    seen[digest] = name
    return image


def mark_position(image, theme):
    """Horizontal center, in points, of the active tab's mark; None if it is missing.

    The tab mark is a horizontal line, 16 points wide. The mark of a reading wave has the same
    color but is only 3 wide, so narrow runs of color are ignored.
    """
    bar = image.crop((0, SIZE[1] - 120 * SCALE, *SIZE))
    pixels = bar.load()
    centers = []
    for y in range(bar.height):
        start = None
        for x in range(bar.width + 1):
            match = x < bar.width and all(
                abs(a - b) <= 6 for a, b in zip(pixels[x, y], MARK[theme]))
            if match and start is None:
                start = x
            elif not match and start is not None:
                if x - start >= 12 * SCALE:
                    centers.append((start + x) / 2)
                start = None
    return round(statistics.median(centers) / SCALE) if centers else None


for language in LANGUAGES:
    for theme in ('light', 'dark'):
        marks = []
        levels = []
        for index, screen in enumerate(SCREENS):
            name = f'{language}-{theme}-{screen}'
            image = load(name)
            if image is None:
                continue
            level = statistics.median(image.convert('L').resize((90, 160)).tobytes())
            levels.append(round(level))
            if (level > 128) != (theme == 'light'):
                problems.append(f'{name}: brightness {level} does not look {theme}')
            if index < 4:
                position = mark_position(image, theme)
                marks.append(position)
                expected = 45 + 90 * (3 - index if language == 'ar' else index)
                if position is None or abs(position - expected) > 4:
                    problems.append(f'{name}: tab mark at {position}, expected {expected}')
        print(f'{language}-{theme}: tab mark at {marks}, brightness {levels}')

for name in OTHERS:
    load(name)

report = json.loads((FOLDER / 'report.json').read_text())
passed = sum(result['ok'] for result in report['results'])
print(f"Report: {passed} of {len(report['results'])} checks passed, Android {report['android']}")
print(f'{len(seen)} different screenshots, expected {len(LANGUAGES) * 12 + len(OTHERS)}')
print('Problems:', *(problems or ['none']), sep='\n  ')
sys.exit(1 if problems else 0)
