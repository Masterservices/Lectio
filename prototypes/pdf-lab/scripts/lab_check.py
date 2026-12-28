"""Runs the lab's own measurements on an emulator, each group in a fresh process.

The app prints one JSON line per step. A crash is recorded, then the app resumes with the next step.
"""

import json
import pathlib
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APP = 'com.masterservices.lectio.pdflab'
GROUPS = {
    'affichage': [f'affichage:{engine}:{name}' for name in ('court', 'long', 'scan') for engine in 'abc'],
    'reste': [
        *(f'miniature:{method}' for method in ('paquet', 'android', 'pdfium')),
        *(f'endurance:{engine}' for engine in 'abc'),
        *(f'difficile:{engine}' for engine in 'abc'),
        'difficile-miniature',
        *(f'fermeture:{engine}' for engine in 'abc'),
    ],
}


def adb(*args: str, binary: bool = False):
    done = subprocess.run(['adb', *args], capture_output=True, timeout=60)
    return done.stdout if binary else done.stdout.decode('utf-8', 'replace')


def launch(url: str) -> None:
    # The remote shell splits on "&", hence the quotes.
    print(adb('shell', f"am start -W -a android.intent.action.VIEW -d '{url}' {APP}").split('\n')[2:4], flush=True)


def lines() -> list[dict]:
    found = []
    for line in adb('logcat', '-d', '-v', 'raw', '-s', 'PDFLAB:I').splitlines():
        if line.startswith('{'):
            found.append(json.loads(line))
    return found


def crash_reason() -> str:
    text = adb('logcat', '-d', '-v', 'raw', '-b', 'crash')
    text += adb('shell', f'dumpsys activity exit-info {APP} | head -30')
    wanted = r'(?i)^\s*(FATAL|java\.|Caused by|signal |Abort|#0[0-9] |at |.*reason=)'
    return '\n'.join(line[:220] for line in text.splitlines() if re.match(wanted, line))[:4000]


def run(selection: str) -> list[dict]:
    adb('shell', 'am', 'force-stop', APP)
    adb('logcat', '-b', 'all', '-c')
    url = f'pdflab://auto?run={selection.replace(":", "-")}&filter={selection}'
    launch(url)
    shown, end, restarts, absent = 0, time.time() + 600, 0, 0
    while time.time() < end:
        time.sleep(2)
        found = lines()
        for result in found[shown:]:
            print(json.dumps(result, ensure_ascii=False), flush=True)
        shown = len(found)
        if found and found[-1].get('done'):
            return found[:-1]
        absent = 0 if adb('shell', 'pidof', APP).strip() else absent + 1
        if absent == 2:
            print(f'CRASH during {selection}\n{crash_reason()}', flush=True)
            restarts += 1
            if restarts > 8:
                break
            absent = 0
            launch(url)
    print(adb('logcat', '-d', '-t', '60'), flush=True)
    return [*lines(), {'id': selection, 'ok': False, 'thrown': 'not finished'}]


def screenshots(out: pathlib.Path) -> None:
    adb('shell', 'am', 'force-stop', APP)
    adb('shell', 'am', 'start', '-n', f'{APP}/.MainActivity')
    time.sleep(6)
    (out / 'accueil.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))
    for name in ('langues', 'mixte', 'geante', 'pages-abimees', 'protege'):
        for engine in 'abc':
            adb('shell', 'am', 'force-stop', APP)
            launch(f'pdflab://view?engine={engine}&doc={name}')
            time.sleep(5)
            (out / f'{name}-{engine}.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))


def screen() -> list[tuple[str, int, int]]:
    """Every text on screen with its centre."""
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    try:
        root = ET.fromstring(adb('shell', 'cat', '/sdcard/ui.xml'))
    except ET.ParseError:
        return []
    found = []
    for node in root.iter('node'):
        left, top, right, bottom = map(int, re.findall(r'-?\d+', node.get('bounds', '[0,0][0,0]')))
        label = node.get('text') or node.get('content-desc') or ''
        if label and right > left and bottom > top:
            found.append((label, (left + right) // 2, (top + bottom) // 2))
    return found


def layout() -> None:
    """Explains a first failure: sizes, and every box on screen."""
    print(adb('shell', 'wm size; wm density; dumpsys window displays | grep -m2 -E "cur=|mBounds"'))
    print(adb('shell', 'dumpsys window | grep -E "mCurrentFocus|mFocusedApp"'))
    for node in re.findall(r'<node [^>]*>', adb('shell', 'cat', '/sdcard/ui.xml')):
        value = dict(re.findall(r'(text|class|bounds|scrollable|package)="([^"]*)"', node))
        print(value.get('bounds'), value.get('class', '').split('.')[-1], value.get('scrollable'),
              value.get('package', '')[-12:], value.get('text', '')[:30], flush=True)


def wait_for(pattern: str, seconds: int = 25) -> str:
    end = time.time() + seconds
    while time.time() < end:
        for label, _, _ in screen():
            if re.search(pattern, label):
                return label
        time.sleep(1)
    return ''


def tap(pattern: str) -> bool:
    """Scrolls down until the text is found, then taps it."""
    for _ in range(8):
        for label, x, y in screen():
            if re.search(pattern, label) and 150 < y < 2250:
                adb('shell', 'input', 'tap', str(x), str(y))
                time.sleep(2)
                return True
        adb('shell', 'input', 'swipe', '540', '1700', '540', '900', '400')
        time.sleep(1)
    return False


def by_hand() -> bool:
    """Uses the application as the tester will: buttons, engines, Android's file picker, sharing."""
    checks = []

    def check(name: str, detail: object) -> None:
        checks.append(bool(detail))
        print('PASS' if detail else 'FAIL', name, '|', str(detail)[:300], flush=True)
        if not detail:
            print([label for label, _, _ in screen()], flush=True)
            if checks.count(False) == 1:
                layout()

    source = pathlib.Path('prototypes/pdf-lab/modules/lab-probe/android/src/main/assets/pdf/langues.pdf')
    adb('push', str(source), '/sdcard/Download/lecture-essai.pdf')
    adb('shell', 'am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/lecture-essai.pdf')
    adb('shell', 'am', 'force-stop', APP)
    adb('shell', 'am', 'start', '-n', f'{APP}/.MainActivity')
    check('home', wait_for('Lancer tous les tests'))
    check('open a sample', tap('^Cinq langues$') and wait_for(r'(5 pages, prêt|Page \d+ sur 5)'))
    for engine in 'BC':
        check(f'switch to {engine}', tap(f'^{engine}$') and wait_for(r'(5 pages, prêt|Page \d+ sur 5)'))
        adb('shell', 'input', 'swipe', '540', '1800', '540', '600', '300')
        check(f'scroll with {engine}', wait_for(r'Page [2-5] sur 5'))
    check('close', tap('^Fermer$') and wait_for('Essai à la main|Labo PDF'))
    check('password message', tap('^Mot de passe$') and wait_for('Refusé|Erreur'))
    tap('^Fermer$')
    check('picker opens', tap('Choisir un de mes PDF') and wait_for('lecture-essai'))
    check('chosen PDF opens', tap('lecture-essai') and wait_for(r'Mon PDF.*(5 pages, prêt|Page \d+ sur 5)'))
    tap('^Fermer$')
    adb('shell', 'input', 'swipe', '540', '600', '540', '2200', '200')
    check('picker cancelled', tap('Choisir un de mes PDF') and (adb('shell', 'input', 'keyevent', 'BACK') or True)
          and wait_for('Sélection annulée|Labo PDF'))
    check('start the tests', tap('^Lancer tous les tests$') and wait_for('Test en cours'))
    time.sleep(20)
    adb('shell', 'am', 'force-stop', APP)
    adb('shell', 'am', 'start', '-n', f'{APP}/.MainActivity')
    check('resume offered', wait_for('^Reprendre'))
    check('share', tap('Partager les résultats') and wait_for('Labo PDF Lectio 0'))
    adb('shell', 'input', 'keyevent', 'BACK')
    note = next((label for label, _, _ in screen() if 'PDF choisi' in label), '')
    check('report', note)
    print(note, flush=True)
    return all(checks)


def main() -> None:
    group = sys.argv[1]
    out = pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    size = adb('shell', 'wm size; wm density')
    print(size, flush=True)
    # A smaller screen would make every engine look faster than on a phone.
    assert '1080x2340' in size, 'The emulator does not have the expected screen'
    if group == 'manuel':
        good = by_hand()
        screenshots(out)
        sys.exit(0 if good else 1)
    results = [result for selection in GROUPS[group] for result in run(selection)]
    (out / 'results.json').write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding='utf-8')
    good = sum(result['ok'] for result in results)
    # Failed steps are findings about an engine, not a failure of this script.
    print(f'{good} of {len(results)} steps passed')
    if any(result.get('thrown') == 'not finished' for result in results):
        sys.exit(1)


main()
