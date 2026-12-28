"""Drives the installed Lectio preview app on an Android emulator or phone, through adb.

Checks languages, direction, themes, navigation, saved settings and basic accessibility,
and saves screenshots. Usage: python3 scripts/android_check.py OUTPUT_FOLDER
Exits with 1 if a check fails. Changes the device's theme and font size, then restores them.
"""

import json
import pathlib
import re
import sys
import time

import android_device
from android_device import (
    APP, adb, dump, explain, launch, open_url, record, results, shell, tap, tap_text, wait_for,
)

OUT = pathlib.Path(sys.argv[1])
MIN_TARGET = 48
# Filter chips are drawn 40 high and accept touches 4 above and below.
MIN_CHIP = 40

WORDS = {
    #      tabs: home, library, progress, settings; reader settings; planned mode
    'fr': ['Accueil', 'Bibliothèque', 'Progression', 'Paramètres', 'Paramètres de lecture',
           'Mise en évidence des débuts de mots', 'Page 1 sur 3'],
    'en': ['Home', 'Library', 'Progress', 'Settings', 'Reading settings',
           'Word-start emphasis', 'Page 1 of 3'],
    'ar': ['الرئيسية', 'المكتبة', 'التقدم', 'الإعدادات', 'إعدادات القراءة',
           'إبراز بدايات الكلمات', None],
    'ru': ['Главная', 'Библиотека', 'Прогресс', 'Настройки', 'Настройки чтения',
           'Выделение начала слов', 'Страница 1 из 3'],
    'de': ['Start', 'Bibliothek', 'Fortschritt', 'Einstellungen', 'Leseeinstellungen',
           'Hervorhebung der Wortanfänge', 'Seite 1 von 3'],
}

density = android_device.density()


def shot(name: str) -> None:
    android_device.shot(OUT / f'{name}.png')


def audit(name: str) -> None:
    """Every control must have a spoken name and a large enough touch target."""
    problems = []
    controls = [n for n in dump() if n.get('clickable') == 'true']
    for node in controls:
        width = (node.right - node.left) / density
        height = (node.bottom - node.top) / density
        full_page = height > 300
        if not node.spoken and not full_page:
            problems.append(f'no name at {node.get("bounds")}')
        minimum = MIN_CHIP if 'RadioButton' in (node.get('class') or '') else MIN_TARGET
        if not node.clipped() and (width < minimum - 0.5 or height < minimum - 0.5):
            problems.append(f'{node.spoken!r} is {width:.0f}x{height:.0f}')
        if any(0xE000 <= ord(char) <= 0xF8FF for char in node.label):
            problems.append(f'icon character spoken in {node.label!r}')
    record(f'{name}: names and touch targets', controls and not problems,
           '; '.join(problems) or f'{len(controls)} controls')


def tabs_in_order(words: list[str], rtl: bool) -> tuple[bool, str]:
    nodes = dump()
    centers = []
    for word in words[:4]:
        # The tab bar is the lowest place a tab name appears.
        matches = [n for n in nodes if n.label.split(',')[0] == word]
        if not matches:
            return False, f'{word} missing'
        lowest = max(matches, key=lambda n: n.bottom)
        centers.append((lowest.left + lowest.right) / 2)
    return centers == sorted(centers, reverse=rtl), str([round(c / density) for c in centers])


def check_language(language: str, theme: str) -> None:
    words = WORDS[language]
    name = f'{language}-{theme}'
    shell(f'cmd uimode night {"yes" if theme == "dark" else "no"}')
    shell(f'cmd locale set-app-locales {APP} --locales {language}')
    time.sleep(1)

    open_url('/')
    record(f'{name}: home', wait_for('Lectio'))
    ordered, where = tabs_in_order(words, rtl=language == 'ar')
    record(f'{name}: tabs run {"right to left" if language == "ar" else "left to right"}',
           ordered, where)
    shot(f'{name}-1-home')
    for index, path in enumerate(['library', 'progress', 'settings'], start=1):
        open_url(f'/{path}')
        record(f'{name}: {path}', wait_for(words[index]))
        shot(f'{name}-{index + 1}-{path}')
        if theme == 'light':
            audit(f'{name}: {path}')

    open_url(f'/reader?id={"nights" if language == "ar" else "miserables"}')
    button = wait_for(words[4])
    record(f'{name}: reader', button)
    if words[6]:
        record(f'{name}: page position', wait_for(words[6]))
    if theme == 'light':
        audit(f'{name}: reader')
    shot(f'{name}-5-reader')
    if button:
        tap(button)
        record(f'{name}: reader settings', wait_for(words[5]))
        shot(f'{name}-6-reader-settings')
        if theme == 'light':
            audit(f'{name}: reader settings')
        shell('input keyevent BACK')


def check_navigation() -> None:
    shell(f'pm clear {APP}')
    shell(f'cmd locale set-app-locales {APP} --locales en')
    launch()
    started = wait_for('Lectio', 60)
    record('navigation: first launch', started, '' if started else explain())
    if not started:
        shot('not-started')
        raise SystemExit('Lectio is not in front: later checks would mean nothing.')
    for tab, proof in [('Library', 'Search'), ('Progress', 'In progress, 3'),
                       ('Settings', 'Appearance, Same as device'), ('Home', 'Resume reading')]:
        nodes = [n for n in dump() if n.label.split(',')[0] == tab]
        if nodes:
            tap(max(nodes, key=lambda n: n.bottom))
        record(f'navigation: {tab} tab', nodes and wait_for(proof))
    tap_text('Resume reading')
    record('navigation: resume opens the reader', wait_for('Page 1 of 3'))
    tap_text('Next page')
    record('navigation: next page', wait_for('Page 2 of 3'))
    shell('input keyevent BACK')
    record('navigation: Android back button leaves the reader', wait_for('Resume reading'))


def check_saved_settings() -> None:
    open_url('/settings')
    tap_text('Language, Same as device')
    tap_text('Deutsch')
    # The open sheet hides the screen behind it, so check its title and then the row.
    record('saved settings: German applies at once', wait_for('Sprache'))
    shell('input keyevent BACK')
    record('saved settings: German shown in Settings', wait_for('Sprache, Deutsch'))
    shell(f'am force-stop {APP}')
    launch()
    record('saved settings: German kept after a full restart', wait_for('Weiterlesen', 40))
    shell(f'pm clear {APP}')


def check_empty_app() -> None:
    shell(f'cmd locale set-app-locales {APP} --locales fr')
    launch()
    wait_for('Lectio', 40)
    open_url('/settings')
    tap_text("Documents d'exemple, Activé")
    record('empty app: samples can be switched off', wait_for("Documents d'exemple, Désactivé"))
    for index, path in enumerate(['', 'library', 'progress']):
        open_url(f'/{path}')
        time.sleep(1)
        shot(f'empty-{index + 1}-{path or "home"}')
    open_url('/')
    tap_text('Importer un PDF')
    record('empty app: import says it is unavailable',
           wait_for("L'import n'est pas encore disponible"))
    shot('empty-4-import')
    shell(f'pm clear {APP}')


def check_large_text() -> None:
    shell('settings put system font_scale 2.0')
    for language in ('de', 'ar'):
        shell(f'cmd locale set-app-locales {APP} --locales {language}')
        launch()
        wait_for('Lectio', 40)
        for path in ('', 'library', 'settings'):
            open_url(f'/{path}')
            time.sleep(1.5)
            shot(f'large-{language}-{path or "home"}')
    shell('settings put system font_scale 1.0')


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    adb('logcat', '-c')
    # Slow emulators show "System UI isn't responding" over the app. Hide such dialogs, and
    # look for Lectio's own freezes in the log instead.
    shell('settings put global hide_error_dialogs 1')
    try:
        check_navigation()
        check_saved_settings()
        launch()
        wait_for('Lectio', 40)
        for theme in ('light', 'dark'):
            for language in WORDS:
                check_language(language, theme)
        check_empty_app()
        check_large_text()
        shell(f'am force-stop {APP}')
        record('cold start (emulator, not a phone)', True,
               re.findall(r'TotalTime: \d+', launch()))
    finally:
        shell('settings put system font_scale 1.0')
        shell('cmd uimode night no')
        shell('settings delete global hide_error_dialogs')
        system_log = adb('logcat', '-d', '-s', 'ActivityManager:E')
        frozen = [line for line in system_log.splitlines() if 'ANR in ' in line]
        print('Freezes reported by Android:', frozen or 'none', flush=True)
        record('Lectio never froze', not any(APP in line for line in frozen))
        log = adb('logcat', '-d', '-s', 'AndroidRuntime:E', 'ReactNativeJS:W')
        (OUT / 'logcat.txt').write_text(log)
        errors = [line for line in log.splitlines() if ' E ' in line]
        record('no crash or JavaScript error', not errors, errors[:3])
        device = shell('getprop ro.build.version.release').strip()
        (OUT / 'report.json').write_text(
            json.dumps({'android': device, 'results': results}, ensure_ascii=False, indent=1))
    failed = sum(not result['ok'] for result in results)
    print(f'{len(results) - failed} passed, {failed} failed, Android {device}')
    sys.exit(1 if failed else 0)


main()
