"""Runs the isolated tests of the lab on an emulator, one engine per process.

It also checks from outside what the application says about itself: its memory, and whether its
process is still running after it was left.
"""

import base64
import json
import pathlib
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APP = 'com.masterservices.lectio.pdflab'
STEPS = {'a': 0, 'c': 1, 'miniatures': 4}
checks: list[bool] = []


def adb(*args: str, binary: bool = False):
    done = subprocess.run(['adb', *args], capture_output=True, timeout=60)
    return done.stdout if binary else done.stdout.decode('utf-8', 'replace')


def pid() -> str:
    return adb('shell', 'pidof', APP).strip()


def check(name: str, detail: object) -> None:
    checks.append(bool(detail))
    print('PASS' if detail else 'FAIL', name, '|', str(detail)[:400], flush=True)
    if not detail:
        print([label for label, _, _ in screen()], flush=True)
        print(adb('logcat', '-d', '-b', 'crash', '-t', '40'), flush=True)


def lines() -> list[dict]:
    found = adb('logcat', '-d', '-v', 'raw', '-s', 'PDFLAB:I').splitlines()
    return [json.loads(line) for line in found if line.startswith('{')]


def start(query: str | None = None) -> None:
    if query is None:
        # The lab now opens on the PDFium comparison: this link leads to the earlier tests.
        adb('shell', f"am start -W -a android.intent.action.VIEW -d 'pdflab://anciens' {APP}")
    else:
        adb('shell', f"am start -W -a android.intent.action.VIEW -d 'pdflab://auto?{query}' {APP}")


def wait_line(key: str, seconds: int) -> dict:
    end = time.time() + seconds
    while time.time() < end:
        for line in lines():
            if key in line:
                return line
            if 'failed' in line:
                return {}
        if not pid():
            time.sleep(3)
            if not pid():
                return {}
        time.sleep(2)
    return {}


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
    # On a slow emulator the home screen itself may stop answering and cover the lab.
    if any("isn't responding" in label and 'Lectio' not in label for label, _, _ in found):
        print('NOTE dialog of another application closed:', found[0][0], flush=True)
        for label, x, y in found:
            if label == 'Wait':
                adb('shell', 'input', 'tap', str(x), str(y))
        time.sleep(2)
        return screen()
    return found


def wait_for(pattern: str, seconds: int = 25) -> str:
    end = time.time() + seconds
    while time.time() < end:
        for label, _, _ in screen():
            if re.search(pattern, label):
                return label
        time.sleep(1)
    return ''


def tap(pattern: str, swipes: int = 12) -> bool:
    """Scrolls down until the text is found, then taps it."""
    for _ in range(swipes):
        for label, x, y in screen():
            if re.search(pattern, label) and 150 < y < 2200:
                adb('shell', 'input', 'tap', str(x), str(y))
                return True
        adb('shell', 'input', 'swipe', '540', '1700', '540', '900', '400')
        time.sleep(1)
    return False


def leave(step: str) -> None:
    """Uses the button, then watches the process from outside."""
    before = pid()
    check(f'{step}: close button', tap("^Fermer l’application$"))
    alive = 0
    for second in range(1, 16):
        time.sleep(1)
        if pid() == before:
            alive = second
    check(f'{step}: process has ended', not pid())
    print(f'OUTSIDE {step}: process {before} still there {alive} s after leaving', flush=True)


def prepare() -> None:
    start('')
    check('documents prepared', wait_line('prepared', 60))
    leave('preparation')


def measure(step: str) -> dict:
    adb('logcat', '-c')
    screen()
    start(str(STEPS[step]))
    done = wait_line('done', 480)
    check(f'{step}: finished', done)
    outside = adb('shell', 'dumpsys', 'meminfo', APP)
    total = re.search(r'TOTAL PSS:\s+(\d+)|TOTAL\s+(\d+)', outside)
    print(f"OUTSIDE {step}: total {int(next(filter(None, total.groups()))) // 1024 if total else '?'} MB", flush=True)
    result = lines()
    for line in result:
        print(json.dumps(line, ensure_ascii=False), flush=True)
    leave(step)
    adb('logcat', '-c')
    start()
    print(json.dumps(wait_line('ending', 30), ensure_ascii=False), flush=True)
    adb('shell', 'am', 'force-stop', APP)
    return {step: result}


def by_hand(out: pathlib.Path) -> None:
    """What the tester does, without the long measurements."""
    start()
    check('first launch asks to close', wait_for("^Fermer l’application$"))
    check('left', tap("^Fermer l’application$"))
    time.sleep(3)
    before = pid()
    start()
    time.sleep(12)
    # Coming back early must not make the application disappear in front of the tester.
    check('still open after an early return', before and pid() == before and wait_for("^Fermer l’application$"))
    leave('second close')
    start()
    check('first step offered', wait_for('^Lancer : A, passage 1$'))
    for name, pages in (('Arabe', 2), ('Annotations', 1)):
        check(f'open {name}', tap(f'^{name}$') and wait_for(rf'({pages} pages|Page \d sur {pages})'))
        check(f'{name} with A', tap('^A$') and wait_for(rf'({pages} pages|Page \d sur {pages})'))
        (out / f'{name}.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))
        check(f'close {name}', tap('^Fermer$') and wait_for('^Labo PDF Lectio 0.2$|Regarder|Tests isolés'))
    adb('shell', 'am', 'force-stop', APP)
    start()
    check('step starts', tap('^Lancer : A, passage 1$') and wait_for('A, passage 1. Ne touchez pas'))
    time.sleep(15)
    adb('shell', 'am', 'force-stop', APP)
    start()
    check('interrupted step offered again', wait_for('^Lancer : A, passage 1$'))
    check('interruption reported', wait_for('interrompu'))
    check('share', tap('^Partager les résultats$') and wait_for('Labo PDF Lectio 0.2.0'))
    adb('shell', 'input', 'keyevent', 'BACK')
    adb('shell', 'am', 'force-stop', APP)


def show_images(out: pathlib.Path) -> None:
    """Keeps the raw captures, and prints the contact sheets so that they can be read from the log."""
    folder = f'/sdcard/Android/data/{APP}/files/audit'
    names = adb('shell', 'ls', folder).split()
    check('captures found', [name for name in names if name.startswith('planche-')])
    for name in names:
        data = adb('exec-out', 'cat', f'{folder}/{name}', binary=True)
        (out / name).write_bytes(data)
        if name.startswith('planche-'):
            print('IMAGE', name, base64.b64encode(data).decode(), flush=True)


def audit(out: pathlib.Path) -> None:
    prepare()
    adb('logcat', '-c')
    start('dessin')
    check('drawing audit', wait_line('done', 120))
    for line in lines():
        print(json.dumps(line, ensure_ascii=False), flush=True)
    show_images(out)
    adb('shell', 'am', 'force-stop', APP)

    adb('logcat', '-c')
    screen()
    start('memoire')
    check('memory audit', wait_line('done', 480))
    before = pid()
    second = 0
    for pause in (5, 15, 25, 45):
        time.sleep(pause)
        second += pause
        state = adb('shell', 'dumpsys', 'activity', 'processes', APP)
        frozen = re.findall(r'isFrozen=\w+|adj=\w+', state)[:3]
        activities = re.search(r'Activities:\s+(\d+)', adb('shell', 'dumpsys', 'meminfo', APP))
        print(f'OUTSIDE {second} s: pid {pid() or "none"} (was {before}), {frozen}, '
              f'activities {activities and activities.group(1)}', flush=True)
    time.sleep(60)
    # Recent versions of Android freeze a closed application: it can then neither measure nor stop.
    still = 'isFrozen=true' in adb('shell', 'dumpsys', 'activity', 'processes', APP)
    check('process ended by the lab, or frozen by Android', 'ended' if not pid() else still and 'frozen')
    for line in lines():
        print(json.dumps(line, ensure_ascii=False), flush=True)
    start()
    check('audit can be shared', tap('^Partager l’audit$', 40) and wait_for('Audit du labo PDF Lectio'))
    adb('shell', 'input', 'keyevent', 'BACK')
    adb('shell', 'am', 'force-stop', APP)


def compare(link: str, screen_name: str = 'comparer') -> None:
    adb('shell', f"am start -W -a android.intent.action.VIEW -d 'pdflab://{screen_name}?{link}' {APP}")


def leave_comparison(step: str) -> None:
    before = pid()
    check(f'{step}: close button', tap('^Fermer le labo$'))
    time.sleep(15)
    check(f'{step}: process has ended', not pid() or pid() != before)


def pdfium(steps: list[str], out: pathlib.Path) -> None:
    """Engines A and C and direct PDFium, one step per process."""
    compare('')
    check('documents prepared', wait_line('prepared', 60))
    leave_comparison('preparation')
    for number, step in enumerate(steps):
        adb('logcat', '-c')
        screen()
        compare(step)
        done = wait_line('done', 900)
        check(f'{step}: finished', done)
        outside = adb('shell', 'dumpsys', 'meminfo', APP)
        total = re.search(r'TOTAL PSS:\s+(\d+)|TOTAL\s+(\d+)', outside)
        print(f"OUTSIDE {step}: total {int(next(filter(None, total.groups()))) // 1024 if total else '?'} MB", flush=True)
        found = lines()
        for line in found:
            print(json.dumps(line, ensure_ascii=False), flush=True)
        (out / f'{step}-{number + 1}.json').write_text(json.dumps(found, ensure_ascii=False, indent=1), encoding='utf-8')
        crash = adb('logcat', '-d', '-b', 'crash', '-t', '200')
        check(f'{step}: no crash of the lab', 'none' if APP not in crash else '')
        if step == 'dessin':
            folder = f'/sdcard/Android/data/{APP}/files'
            for name in adb('shell', 'ls', f'{folder}/audit').split():
                data = adb('exec-out', 'cat', f'{folder}/audit/{name}', binary=True)
                (out / name).write_bytes(data)
                print('IMAGE', name, base64.b64encode(data).decode(), flush=True)
            adb('pull', f'{folder}/pdfium', str(out / 'pdfium'))
        if done:
            leave_comparison(step)
        adb('shell', 'am', 'force-stop', APP)
    compare('')
    check('results can be shared', tap('^Partager la comparaison$', 40) and wait_for('comparaison A, C, P'))
    adb('shell', 'input', 'keyevent', 'BACK')
    if steps == ['dessin', 'temps']:
        adb('shell', 'am', 'force-stop', APP)
        compare('')
        check('PDFium by hand', tap('^Formulaire$', 40) and wait_for('Formulaire. 1 pages'))
        check('closed by hand', tap('^Fermer$') and tap('^Ouvrir les tests précédents$', 40))
        check('earlier tests still there', wait_for('Labo PDF Lectio 0.2'))
    adb('shell', 'am', 'force-stop', APP)


def final(steps: list[str], out: pathlib.Path) -> None:
    """Final audit 0.3.1, one step per process."""
    print('ABI', adb('shell', 'getprop', 'ro.product.cpu.abilist').strip(), '| memory page', adb('shell', 'getconf', 'PAGE_SIZE').strip())
    compare('', 'final')
    check('documents prepared', wait_line('prepared', 90))
    leave_comparison('preparation')
    for step in steps:
        adb('logcat', '-c')
        screen()
        compare(step, 'final')
        done = wait_line('done', 1200)
        check(f'{step}: finished', done)
        found = lines()
        for line in found:
            print(json.dumps(line, ensure_ascii=False), flush=True)
        (out / f'{step}.json').write_text(json.dumps(found, ensure_ascii=False, indent=1), encoding='utf-8')
        crash = adb('logcat', '-d', '-b', 'crash', '-t', '200')
        check(f'{step}: no crash of the lab', 'none' if APP not in crash else '')
        for line in found:
            if 'cycle' in line:
                check(f'{step}: every page was shown', 'yes' if not line['cycle']['missed'] else '')
                print('MISSED', line['cycle']['missed'], flush=True)
        if step == 'details':
            folder = f'/sdcard/Android/data/{APP}/files/audit'
            for name in adb('shell', 'ls', folder).split():
                if name.startswith('final-'):
                    data = adb('exec-out', 'cat', f'{folder}/{name}', binary=True)
                    (out / name).write_bytes(data)
                    print('IMAGE', name, base64.b64encode(data).decode(), flush=True)
        if done:
            leave_comparison(step)
        adb('shell', 'am', 'force-stop', APP)
    compare('', 'final')
    check('results can be shared', tap('^Partager l’audit final$', 40) and wait_for('audit final A, C, P'))
    adb('shell', 'input', 'keyevent', 'BACK')
    adb('shell', 'am', 'force-stop', APP)
    if steps[0] == 'details':
        compare('', 'final')
        check('comparison 0.3.0 still there', tap('^Ouvrir la comparaison 0.3.0$', 40) and wait_for('Comparaison PDFium 0.3'))
        adb('shell', 'am', 'force-stop', APP)


def isolated(steps: list[str], out: pathlib.Path) -> None:
    """Trial 0.3.2: PDFium in a process of its own."""
    print('ABI', adb('shell', 'getprop', 'ro.product.cpu.abilist').strip(), '| memory page', adb('shell', 'getconf', 'PAGE_SIZE').strip())
    compare('', 'isole')
    check('documents prepared', wait_line('prepared', 90))
    leave_comparison('preparation')
    for step in steps:
        adb('logcat', '-c')
        screen()
        compare(step, 'isole')
        seen = ''
        end = time.time() + 1200
        # Looks from outside while the test runs: the other process must be an isolated user.
        while time.time() < end and pid() and not any('done' in line or 'failed' in line for line in lines()):
            found = re.findall(r'^\S+.*' + re.escape(APP) + r':pdf\S*', adb('shell', 'ps', '-A', '-o', 'USER,PID,RSS,NAME'), re.M)
            seen = found[0] if found else seen
            time.sleep(3)
        done = wait_line('done', 5)
        check(f'{step}: finished', done)
        print('OUTSIDE', step, seen, flush=True)
        if step != 'piege':
            check(f'{step}: process isolated by Android', seen if re.match(r'u\d+_i\d+|\d{5}', seen) else '')
        found = lines()
        for line in found:
            print(json.dumps(line, ensure_ascii=False), flush=True)
        (out / f'{step}.json').write_text(json.dumps(found, ensure_ascii=False, indent=1), encoding='utf-8')
        crash = adb('logcat', '-d', '-b', 'crash', '-t', '2000')
        check(f'{step}: no crash of the application itself', 'none' if not re.search('(>>> |Process: )' + re.escape(APP) + '(?!:pdf)', crash) else '')
        message = [label for label, _, _ in screen() if re.search('stopped|keeps stopping|arrêt', label) and 'Lectio' in label]
        check(f'{step}: no message of Android on the screen', 'none' if not message else '')
        if step == 'isolement':
            folder = f'/sdcard/Android/data/{APP}/files/audit'
            for name in adb('shell', 'ls', folder).split():
                if name.startswith('isole-'):
                    data = adb('exec-out', 'cat', f'{folder}/{name}', binary=True)
                    (out / name).write_bytes(data)
                    print('IMAGE', name, base64.b64encode(data).decode(), flush=True)
        for line in found:
            if line.get('part') == 'different':
                seen_pages = {(x['document'], x['page']): x['percent'] for x in line['value']}
                # These pages use the fonts of the file, or Asian ones of the phone: exactly as with direct PDFium.
                same = [seen_pages[key] for key in seen_pages if key[0] in ('langues', 'arabe', 'scans-varies', 'scan', 'asie-sans-police')]
                check('same image as direct PDFium', f'{len(same)} pages' if not any(same) else '')
            if line.get('part') == 'fonts':
                check('every language is drawn', 'yes' if all(x['s'] for x in line['value']) else '')
            if 'cycle' in line:
                check('every page was shown', 'yes' if not line['cycle']['missed'] else '')
                print('MISSED', line['cycle']['missed'], flush=True)
        if done:
            leave_comparison(step)
        adb('shell', 'am', 'force-stop', APP)
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
    check('results can be shared', tap('^Partager l’essai isolé$', 40) and wait_for('essai PDFium isolé'))
    adb('shell', 'input', 'keyevent', 'BACK')
    adb('shell', 'am', 'force-stop', APP)
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
    check('isolated engine by hand', tap('^Cinq langues$', 40) and wait_for('5 pages, S. PDFium isolé'))
    (out / 'main.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))
    check('audit 0.3.1 still there', tap('^Fermer$') and tap('^Ouvrir l’audit 0.3.1$', 40) and wait_for('Audit final PDFium 0.3.1'))
    adb('shell', 'am', 'force-stop', APP)


def main() -> None:
    group = sys.argv[1]
    out = pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    size = adb('shell', 'wm size; wm density')
    print(size, flush=True)
    # A smaller screen would make every engine look lighter than on a phone.
    assert '1080x2340' in size, 'The emulator does not have the expected screen'
    results = {}
    if group.startswith('isole-'):
        isolated(group.split('-')[1:], out)
    elif group.startswith('final-'):
        final(group.split('-')[1:], out)
    elif group.startswith('pdfium-'):
        pdfium(group.split('-')[1:], out)
    elif group == 'audit':
        audit(out)
    elif group == 'miniatures':
        by_hand(out)
        results = measure('miniatures')
        start()
        check('thumbnails shown', wait_for('Miniatures à comparer'))
        for index in range(7):
            (out / f'miniatures-{index}.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))
            adb('shell', 'input', 'swipe', '540', '1900', '540', '500', '500')
            time.sleep(1)
    else:
        prepare()
        for step in group:
            results |= measure(step)
    (out / 'results.json').write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{sum(checks)} of {len(checks)} checks passed')
    sys.exit(0 if all(checks) else 1)


main()
