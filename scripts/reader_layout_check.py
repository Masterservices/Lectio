"""Checks on Android that every reader paragraph stays between its margins.

Usage: python3 scripts/reader_layout_check.py GROUP OUTPUT_FOLDER
Groups: portrait, sizes, displays, landscape, switching. Needs the preview app, adb and Pillow.

Three independent measurements, because Android's accessibility tree cuts elements at the
screen edge and can hide an overflow:
1. the position of each paragraph in the accessibility tree;
2. the real, uncut position of the native views;
3. the pixels: margins must be empty, and lines must start on the correct side.
"""

import io
import json
import pathlib
import re
import sys
import time

from PIL import Image, ImageChops

import android_device
from android_device import (
    APP, adb, dump, explain, launch, open_url, record, results, shell, tap, wait_for,
)

ROOT = pathlib.Path(__file__).parent.parent
MARGIN = 24
MAX_PAGE = 640
SIZES = [16, 18, 20, 23, 26, 30]
DOCUMENTS = {'fr': 'miserables', 'en': 'origin', 'ar': 'nights', 'ru': 'karenina', 'de': 'faust'}


def read_samples() -> dict[str, list[list[str]]]:
    """Paragraphs of every page, read from the app's own sample documents."""
    source = (ROOT / 'src/dev/samples.ts').read_text()
    source = source[source.index('const contents'):]
    pages = {}
    for language, name in DOCUMENTS.items():
        block = source[source.index(f'  {name}: {{'):].split('\n  },')[0]
        pages[language] = []
        for line in block[block.index('pages: ['):].splitlines()[1:]:
            if line.startswith('      ['):
                pages[language].append([])
            if pages[language]:
                pages[language][-1].extend(
                    a or b for a, b in re.findall(r'"([^"]+)"|\'([^\']+)\'', line))
    return pages


def messages(language: str) -> dict[str, str]:
    source = (ROOT / f'src/i18n/{language}.ts').read_text()
    found = re.findall(r"'([\w.]+)':\s*(?:'([^']*)'|\"([^\"]*)\")", source)
    return {key: a or b for key, a, b in found}


SAMPLES = read_samples()


class Screen:
    """Size, safe area and reading area of the current display, in pixels."""

    def __init__(self):
        self.density = android_device.density()
        self.image = Image.open(
            io.BytesIO(adb('exec-out', 'screencap', '-p', binary=True))).convert('RGB')
        self.width, self.height = self.image.size
        self.inset_left = self.inset_right = 0
        bars = re.findall(
            r'type=(?:navigationBars|displayCutout) frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\] visible=true',
            shell('dumpsys window displays'))
        for left, top, right, bottom in {tuple(map(int, bar)) for bar in bars}:
            if bottom - top > right - left:  # a bar on the side, in landscape
                if left == 0:
                    self.inset_left = max(self.inset_left, right)
                elif right == self.width:
                    self.inset_right = max(self.inset_right, right - left)
        available = self.width - self.inset_left - self.inset_right
        page = min(available, MAX_PAGE * self.density)
        self.left = self.inset_left + (available - page) / 2 + MARGIN * self.density
        self.right = self.left + page - 2 * MARGIN * self.density

    def points(self, pixels: float) -> int:
        return round(pixels / self.density)


def native_views() -> list[dict]:
    """Every visible native view with its real position, not cut at the screen edge."""
    text = shell(f'dumpsys activity {APP}/.MainActivity')
    text = text[text.find('View Hierarchy:'):]
    stack, views = [], []
    for line in text.splitlines():
        match = re.match(r'(\s*)([\w.$]+)\{\w+ (\S+) \S+ (-?\d+),(-?\d+)-(-?\d+),(-?\d+)', line)
        if not match:
            continue
        depth = len(match[1])
        while stack and stack[-1]['depth'] >= depth:
            stack.pop()
        parent = stack[-1] if stack else None
        origin = parent['left'] if parent else 0
        view = {
            'depth': depth, 'name': match[2].split('.')[-1], 'parent': parent,
            'left': origin + int(match[4]), 'right': origin + int(match[6]),
            'flags': match[3], 'children': 0,
            'visible': match[3][0] == 'V' and (parent is None or parent['visible']),
        }
        if parent:
            parent['children'] += 1
        stack.append(view)
        views.append(view)
    return [view for view in views if view['visible']]


def crash_log() -> str:
    """What Android recorded about the end of the app, without the tools' own messages."""
    log = adb('logcat', '-d', '-v', 'time', '-b', 'main,system,crash,events')
    wanted = re.compile(r'E/(AndroidRuntime|ReactNativeJS)|F/|am_crash|am_proc_died|am_kill|'
                        r'am_proc_start.*lectio|Force finishing|wm_relaunch|has died')
    return '\n'.join([line[:400] for line in log.splitlines() if wanted.search(line)][-25:])


def app_state() -> tuple[str, str]:
    """Process number and activity object: which one changes tells a crash from a recreation."""
    activity = re.search(r'MainActivity@(\w+)', shell(f'dumpsys activity {APP}/.MainActivity'))
    return shell(f'pidof {APP}').strip(), activity[1] if activity else 'none'


def reading_texts(views: list[dict]) -> list[dict]:
    """Paragraph views: the drawn leaves inside the page's vertical scroll view.

    Class names are shortened in release builds, so Android's view flags are used instead:
    the fourth is D for a view that draws, the sixth is V for a vertical scroll view.
    """
    def scrolled(view):
        while view:
            if view['flags'][5] == 'V':
                return True
            view = view['parent']
        return False
    return [view for view in views
            if not view['children'] and view['flags'][3] == 'D' and scrolled(view)]


def ink(image: Image.Image, box: tuple[float, float, float, float]):
    """Box around everything that differs from the page color, or None if empty."""
    area = image.crop(tuple(round(value) for value in box))
    if not area.width or not area.height:
        return None
    # The page color is the most frequent one.
    background = max(area.getcolors(area.width * area.height))[1]
    difference = ImageChops.difference(area, Image.new('RGB', area.size, background)).convert('L')
    return difference.point(lambda value: 255 if value > 60 else 0)


def line_edges(screen: Screen, top: float, bottom: float) -> list[tuple[float, float]]:
    """First and last ink of every complete text line, in pixels."""
    mask = ink(screen.image, (screen.inset_left, top, screen.width - screen.inset_right, bottom))
    if mask is None:
        return []
    filled = [mask.crop((0, y, mask.width, y + 1)).getbbox() is not None
              for y in range(mask.height)]
    gap = 3 * screen.density
    lines, start, last = [], None, None
    for y, has_ink in enumerate(filled + [False] * round(gap + 2)):
        if has_ink:
            start = y if start is None else start
            last = y
        elif start is not None and y - last > gap:
            # Leave out lines cut by the bars, and isolated accents.
            if start > 1 and last < mask.height - 2 and last - start > 7 * screen.density:
                box = mask.crop((0, start, mask.width, last + 1)).getbbox()
                lines.append((box[0] + screen.inset_left, box[2] + screen.inset_left))
            start = None
    return lines


def check_page(name: str, language: str, page: int, ui: dict, size: int, capture=None) -> None:
    paragraphs = SAMPLES[language][page]
    seen, problems, edges = {}, [], []
    layer = None
    for step in range(12):
        time.sleep(1.3)  # the scroll indicator fades
        screen = Screen()
        nodes = dump()
        settings = next((n for n in nodes if n.label == ui['reader.settings']), None)
        previous = next((n for n in nodes if n.label == ui['reader.previous']), None)
        if not settings or not previous:
            record(name, False, 'reader not in front: ' + explain())
            print(crash_log(), flush=True)
            return
        if step == 0:
            if capture:
                screen.image.save(capture)
            for button in (settings, previous):
                if (button.left < screen.inset_left
                        or button.right > screen.width - screen.inset_right):
                    problems.append(f'{button.label!r} is under a system bar')
            texts = reading_texts(native_views())
            if len(texts) != len(paragraphs):
                problems.append(f'{len(texts)} native texts for {len(paragraphs)} paragraphs')
            for view in texts:
                layer = (screen.points(view['left']), screen.points(view['right']))
                if view['left'] < screen.left - 2 or view['right'] > screen.right + 2:
                    problems.append(f'native text at {layer} points')
                    break
        top = settings.bottom + 2 * screen.density
        bottom = previous.top - 14 * screen.density
        before = dict(seen)
        for node in nodes:
            if node.get('text') in paragraphs:
                seen[node.get('text')] = (node.left, node.right, node.top, node.bottom)

        # Pixels: nothing but page color in the margins, except the scroll indicator's edge.
        edge = 8 * screen.density
        for side, box in {
            'left': (screen.inset_left, top, screen.left - screen.density, bottom),
            'right': (screen.right + screen.density, top,
                      screen.width - screen.inset_right - edge, bottom),
        }.items():
            mask = ink(screen.image, box)
            if mask and mask.getbbox():
                problems.append(f'text in the {side} margin')
        edges += line_edges(screen, top, bottom)

        if seen == before and step:
            break
        middle = screen.width // 2
        distance = max(bottom - top - 40 * screen.density, 40 * screen.density)
        shell(f'input swipe {middle} {bottom - 10:.0f} {middle} {bottom - 10 - distance:.0f} 600')

    missing = [text[:20] for text in paragraphs if text not in seen]
    if missing:
        problems.append(f'never shown: {missing}')
    for left, right, *_ in seen.values():
        if abs(left - screen.left) > 2 or abs(right - screen.right) > 2:
            problems.append(f'paragraph from {screen.points(left)} to {screen.points(right)}')
            break
    if paragraphs[-1] in seen and seen[paragraphs[-1]][3] > previous.top:
        problems.append('last line stays behind the bottom bar')

    # Alignment: lines start at the left margin, or at the right one in Arabic.
    allowed = (4 + size * 0.15) * screen.density
    starts = [right for _, right in edges] if language == 'ar' else [left for left, _ in edges]
    expected = screen.right if language == 'ar' else screen.left
    wrong = [screen.points(start) for start in starts if abs(start - expected) > allowed]
    if not edges:
        problems.append('no line of text found in the image')
    if wrong:
        problems.append(f'{len(wrong)} of {len(edges)} lines start at {wrong[:4]}')

    unique = list(dict.fromkeys(problems))
    area = f'{screen.points(screen.left)} to {screen.points(screen.right)}'
    record(name, not unique,
           '; '.join(unique) or f'text {area}, native {layer}, {len(edges)} lines, '
           f'side bars {screen.points(screen.inset_left)}/{screen.points(screen.inset_right)}')


def open_reader(language: str, ui: dict, fresh: bool = True) -> None:
    """Fresh restarts the app, so size and scroll position never come from an earlier check."""
    if fresh:
        shell(f'am force-stop {APP}')
    open_url(f'/reader?id={DOCUMENTS[language]}')
    wait_for(ui['reader.settings'], 30)


def press(label: str, times: int = 1) -> None:
    node = wait_for(label)
    for _ in range(times if node else 0):
        tap(node)
        time.sleep(0.3)


def choose_size(ui: dict, size: int) -> None:
    """From the initial size, 18. Confirms the number shown in the settings."""
    steps = SIZES.index(size) - SIZES.index(18)
    if steps:
        press(ui['reader.settings'])
        press(ui['reader.size.larger' if steps > 0 else 'reader.size.smaller'], abs(steps))
        shown = [int(n.label) for n in dump() if n.label.isdigit()]
        if size not in shown:
            record(f'text size {size} selected', False, f'settings show {shown}')
        shell('input keyevent BACK')
        time.sleep(0.7)


def use_language(language: str) -> dict:
    shell(f'cmd locale set-app-locales {APP} --locales {language}')
    time.sleep(1)
    return messages(language)


def use_theme(theme: str) -> None:
    shell(f'cmd uimode night {"yes" if theme == "dark" else "no"}')
    time.sleep(0.7)


def portrait(out: pathlib.Path) -> None:
    """Every page of every document, in both themes, with animations on."""
    for theme in ('light', 'dark'):
        use_theme(theme)
        for language in DOCUMENTS:
            ui = use_language(language)
            # Not restarted on purpose: opening another document must work from any page.
            open_reader(language, ui, fresh=False)
            for page in range(len(SAMPLES[language])):
                if page:
                    press(ui['reader.next'])
                name = f'{language}-{theme}-page{page + 1}'
                check_page(name, language, page, ui, 18, out / f'{name}.png')


def sizes(out: pathlib.Path) -> None:
    """Every text size, then Android's own 200% text setting."""
    for language, chosen in {'fr': [16, 20, 23, 26, 30], 'ar': [16, 20, 23, 26, 30],
                             'en': [30], 'ru': [30], 'de': [30]}.items():
        ui = use_language(language)
        for size in chosen:
            open_reader(language, ui)
            choose_size(ui, size)
            name = f'{language}-size{size}'
            check_page(name, language, 0, ui, size, out / f'{name}.png')
    shell('settings put system font_scale 2.0')
    for language in DOCUMENTS:
        ui = use_language(language)
        open_reader(language, ui)
        name = f'{language}-android-text-200'
        check_page(name, language, 0, ui, 36, out / f'{name}.png')
    for language in ('fr', 'ar', 'de'):
        ui = use_language(language)
        open_reader(language, ui)
        choose_size(ui, 30)
        name = f'{language}-size30-android-text-200'
        check_page(name, language, 0, ui, 60, out / f'{name}.png')
    shell('settings put system font_scale 1.0')


def displays(out: pathlib.Path) -> None:
    """Widths from a very small phone to a tablet, where the page stops growing at 640."""
    for width, height in ((320, 568), (393, 852), (412, 915), (600, 960), (820, 1180)):
        density = 320
        shell(f'wm size {width * density // 160}x{height * density // 160}')
        shell(f'wm density {density}')
        time.sleep(3)
        for language in ('fr', 'ar', 'de'):
            ui = use_language(language)
            open_reader(language, ui)
            name = f'{language}-width{width}'
            check_page(name, language, 0, ui, 18, out / f'{name}.png')


def landscape(out: pathlib.Path) -> None:
    """Rotated while reading, as on a phone; also with the largest text."""
    for theme in ('light', 'dark'):
        use_theme(theme)
        for language in DOCUMENTS:
            shell('settings put system user_rotation 0')
            ui = use_language(language)
            open_reader(language, ui)
            shell('settings put system user_rotation 1')
            time.sleep(2)
            name = f'{language}-{theme}-landscape'
            check_page(name, language, 0, ui, 18, out / f'{name}.png')
            if language in ('fr', 'ar') and theme == 'light':
                shell('settings put system user_rotation 0')
                time.sleep(2)
                check_page(f'{language}-back-to-portrait', language, 0, ui, 18)
                choose_size(ui, 30)
                shell('settings put system user_rotation 1')
                time.sleep(2)
                name = f'{language}-landscape-size30'
                check_page(name, language, 0, ui, 30, out / f'{name}.png')


def wait_for_position(text: str, seconds: float) -> bool:
    """Waits for "Page 1 of 3", whichever digits the language uses."""
    end = time.time() + seconds
    while time.time() < end:
        for node in dump():
            if ''.join(str(int(c)) if c.isdigit() else c for c in node.label) == text:
                return True
        time.sleep(0.3)
    return False


def switching(out: pathlib.Path) -> None:
    """Page change, then language change, then another document: apart and together."""
    def scenario(name, start, pages, language=None, document=None):
        ui = use_language(start)
        open_reader(start, ui)
        for _ in range(pages):
            press(ui['reader.next'])
        total = len(SAMPLES[start])
        position = ui['reader.position'].format(page=pages + 1, total=total)
        if not wait_for_position(position, 15):
            record(f'{name}: start', False, explain())
            return
        before = app_state()
        if language:
            ui = use_language(language)
            position = ui['reader.position'].format(page=pages + 1, total=total)
        if document:
            open_url(f'/reader?id={DOCUMENTS[document]}')
            position = ui['reader.position'].format(page=1, total=len(SAMPLES[document]))
        time.sleep(3)
        after = app_state()
        in_reader = wait_for_position(position, 10)
        kept = before[0] == after[0]
        record(name, in_reader and kept,
               f'process {before[0]} -> {after[0] or "none"}, activity {before[1]} -> {after[1]}, '
               + (f'shows "{position}"' if in_reader else explain()))
        if not in_reader or not kept:
            print(crash_log(), flush=True)
        android_device.shot(out / f'{name}.png')

    for theme in ('light', 'dark'):
        use_theme(theme)
        scenario(f'{theme}-french-page3-language-only', 'fr', 2, language='en')
        scenario(f'{theme}-french-page3-document-only', 'fr', 2, document='en')
        scenario(f'{theme}-french-page3-language-and-document', 'fr', 2, 'en', 'en')
        scenario(f'{theme}-arabic-page2-language-only', 'ar', 1, language='ru')
        scenario(f'{theme}-arabic-page2-document-only', 'ar', 1, document='ru')
        scenario(f'{theme}-arabic-page2-language-and-document', 'ar', 1, 'ru', 'ru')
        scenario(f'{theme}-french-page1-language-and-document', 'fr', 0, 'de', 'de')


def three_button_information() -> None:
    """Information only, not a pass: reader buttons beside a side navigation bar."""
    shell('cmd overlay enable com.android.internal.systemui.navbar.threebutton')
    shell('settings put system user_rotation 1')
    ui = use_language('fr')
    open_reader('fr', ui)
    time.sleep(3)
    screen = Screen()
    button = wait_for(ui['reader.settings'])
    print('INFO bars', shell("dumpsys window displays | grep -iE 'type=(navigationBars|displayCutout)' | "
                             "head -4").replace('\n', ' | ')[:700],
          shell('settings get secure navigation_mode').strip())
    print(f'INFO three-button landscape: bars {screen.points(screen.inset_left)}/'
          f'{screen.points(screen.inset_right)}, usable until '
          f'{screen.points(screen.width - screen.inset_right)}, settings button until '
          f'{screen.points(button.right) if button else None}', flush=True)


GROUPS = {
    'switching': switching, 'portrait': portrait, 'sizes': sizes, 'displays': displays,
    'landscape': landscape,
}


def main() -> None:
    group, out = sys.argv[1], pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    adb('logcat', '-b', 'main,system,crash,events', '-c')
    adb('logcat', '-G', '16M')
    shell('settings put global hide_error_dialogs 1')
    shell('settings put system accelerometer_rotation 0')
    # The reader's page layer is animated, so test it with animations as people see it.
    for setting in ('window_animation_scale', 'transition_animation_scale',
                    'animator_duration_scale'):
        shell(f'settings put global {setting} 1')
    shell(f'cmd locale set-app-locales {APP} --locales en')
    launch()
    if not wait_for('Lectio', 60):
        record('launch', False, explain())
        sys.exit(1)
    open_reader('fr', messages('en'))
    time.sleep(2)
    views = native_views()
    print('Views around the first paragraph, real positions in points:')
    view = (reading_texts(views) or [None])[0]
    while view:
        d = android_device.density()
        print(f"  VIEW {view['name']}: {view['left'] / d:.0f} to {view['right'] / d:.0f}")
        view = view['parent']
    if not reading_texts(views):
        raw = shell(f'dumpsys activity {APP}/.MainActivity')
        at = raw.find('View Hierarchy')
        print(f'No native text found. {len(raw)} characters, hierarchy at {at}, {len(views)} views')
    GROUPS[group](out)
    if group == 'landscape':
        three_button_information()
    # The log is never cleared during a group, so every crash since the start is counted here.
    events = adb('logcat', '-d', '-b', 'main,crash,events').splitlines()
    crashes = [line[:300] for line in events
               if ('am_crash' in line and APP in line) or ' E ReactNativeJS' in line]
    record('no crash or JavaScript error', not crashes, crashes[:4])
    (out / 'report.json').write_text(json.dumps(results, ensure_ascii=False, indent=1))
    failed = sum(not result['ok'] for result in results)
    print(f'{group}: {len(results) - failed} passed, {failed} failed')
    sys.exit(1 if failed else 0)


main()
