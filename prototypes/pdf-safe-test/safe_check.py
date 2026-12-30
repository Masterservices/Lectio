"""Incidents of the isolated engine, seen from outside on a rooted emulator.

Usage: safe_check.py <before|calm|rest|drawing|opening|repeated|frozen|memory|leaving|starts|neighbours> <folder of heavy PDFs> <results>
"before" runs on the lab 0.3.2 as delivered. The others run on the temporary test package.
"""

import collections
import pathlib
import re
import subprocess
import sys
import threading
import time

import numpy as np

# The tools of the lab's own test, left as they are. That file starts a test as soon as it is imported.
lab = {'__name__': 'lab_check'}
source = pathlib.Path(__file__).resolve().parents[1] / 'pdf-lab/scripts/lab_check.py'
exec(compile(re.sub(r'\nmain\(\)\s*$', '\n', source.read_text(encoding='utf-8')), str(source), 'exec'), lab)
APP, adb, pid, screen, tap = (lab[name] for name in ('APP', 'adb', 'pid', 'screen', 'tap'))
HEAVY, OUT = pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
OUT.mkdir(parents=True, exist_ok=True)
START = time.time()
results = []


def say(*values) -> None:
    print(f'{time.time() - START:7.1f}', *values, flush=True)


def check(name: str, good, detail='') -> None:
    results.append(bool(good))
    say('PASS' if good else 'FAIL', name, '|', detail)


def service() -> str:
    found = re.findall(r'(\d+) \S*' + re.escape(APP) + r':pdf', adb('shell', 'ps', '-A', '-o', 'PID,NAME'))
    return found[-1] if found else ''


def picture() -> np.ndarray:
    raw = adb('exec-out', 'screencap', binary=True)
    width, height = np.frombuffer(raw[:8], np.uint32)
    return np.frombuffer(raw[len(raw) - int(width * height * 4):], np.uint8).reshape(height, width, 4)[..., :3]


def ink(image=None) -> float:
    image = picture() if image is None else image
    area = image[int(image.shape[0] * .165):int(image.shape[0] * .95)]
    return round(100 * float((area.min(2) < 225).mean()), 2)


def shoot(name: str) -> None:
    (OUT / f'{name}.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))


def swipe(up=True) -> None:
    a, b = (1700, 700) if up else (700, 1700)
    adb('shell', 'input', 'swipe', '540', str(a), '540', str(b), '250')


def notes(since: int = 0) -> list[str]:
    return adb('logcat', '-d', '-v', 'epoch', '-s', 'LABSAFE:I').splitlines()[since:]


def wait_note(pattern: str, since: int, seconds: float) -> str:
    end = time.time() + seconds
    while time.time() < end:
        for line in notes(since):
            if re.search(pattern, line):
                return line
        time.sleep(.1)
    return ''


def quiet(text: str) -> bool:
    """No page is waiting, tried again or in error."""
    return not re.search('Erreur|Reprise|Chargement|Toucher|Ouverture', text)


def state() -> str:
    """The line at the top, then what the pages say."""
    texts = [t for t, *_ in screen()]
    return ' / '.join(t for t in texts if re.search('pages|Erreur|Ouverture|Page |Reprise|Chargement|Toucher|Document', t))


def open_document(name: str) -> None:
    adb('shell', 'am', 'force-stop', APP)
    adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', f'pdflab://isole?voir={name}', APP)


def ready(seconds=60) -> bool:
    return bool(wait_until(lambda: re.search(r'\d+ pages, S\.|Toucher', state()), seconds))


def wait_until(test, seconds):
    end = time.time() + seconds
    while time.time() < end:
        value = test()
        if value:
            return value
        time.sleep(.3)
    return None


class MainThread:
    """Looks at the main thread of the application several times a second, during the whole test."""

    def __init__(self):
        self.seen, self.stop = collections.Counter(), False
        self.thread = threading.Thread(target=self.watch, daemon=True)
        self.thread.start()

    def watch(self):
        while not self.stop:
            app = pid().split(' ')[0]
            if app:
                text = subprocess.run(['adb', 'shell', f'cat /proc/{app}/task/{app}/wchan; echo; cut -d" " -f3 /proc/{app}/task/{app}/stat'],
                                      capture_output=True, text=True).stdout.split()
                if len(text) == 2:
                    self.seen['running' if text[1] == 'R' else text[0]] += 1
            time.sleep(.2)

    def report(self):
        self.stop = True
        self.thread.join()
        blocked = {k: v for k, v in self.seen.items() if k not in ('running', 'do_epoll_wait', '0')}
        total = sum(self.seen.values())
        events = adb('logcat', '-b', 'events', '-d', '-s', 'am_anr:I')
        pauses = [int(x) for x in re.findall(r'main thread paused (\d+) ms', '\n'.join(notes()))]
        check('main thread: no "not responding", no pause of half a second', APP not in events and max(pauses, default=0) < 500,
              f'pauses over 100 ms: {pauses}, "not responding": {events.count(APP)}, seen from outside: {dict(self.seen)}')
        del blocked, total


def place(*names: str) -> None:
    """Puts heavy documents in the private folder of the lab, as if they had been imported."""
    folder = f'/data/data/{APP}/cache/safe-documents'
    adb('shell', f'mkdir -p {folder}')
    owner = adb('shell', 'stat', '-c', '%u:%g', f'/data/data/{APP}/cache').strip().replace(':', ':', 1)
    user = owner.split(':')[0]
    for name in names:
        subprocess.run(['adb', 'push', str(HEAVY / f'{name}.pdf'), f'{folder}/{name}.pdf'], capture_output=True, timeout=300)
    adb('shell', f'chown -R {user}:{user} {folder}; restorecon -RF {folder}')


def rest() -> None:
    """The process ends while nobody touches the screen."""
    open_document('scan')
    check('document open', ready())
    for _ in range(4):
        swipe()
        time.sleep(1)
    time.sleep(1.5)
    good = 0
    for turn in range(8):
        old, before, mark, app = service(), picture(), len(notes()), pid()
        adb('shell', 'kill', '-9', old)
        line = wait_note('document open again, at rest|waiting for the next page', mark, 8)
        if turn == 0:
            time.sleep(1)
        after = picture()
        same = bool((before[300:2200] == after[300:2200]).all())
        shown = []
        for _ in range(3):
            swipe()
            time.sleep(1.2)
            shown.append(ink())
        text = state()
        fine = same and min(shown) > 10 and quiet(text) and pid() == app
        good += fine
        say('  rest', turn + 1, 'process', old, '->', service(), '|', line.split('LABSAFE: ')[-1], '| screen unchanged', same, '| ink of 3 next pages', shown, '|', text)
        if turn == 0:
            shoot('repos')
        time.sleep(9)  # Below the limit of restarts at rest.
    check('8 ends at rest: same place, next pages drawn', good == 8, f'{good} of 8')
    # No restart without end.
    time.sleep(61)
    mark = len(notes())
    for _ in range(6):
        old = wait_until(service, 4)
        if old:
            adb('shell', 'kill', '-9', old)
        time.sleep(.7)
    time.sleep(3)
    started = len([1 for x in notes(mark) if 'ready' in x])
    check('ends in a row at rest: no loop', started <= 3 and 'waiting for the next page' in ' '.join(notes(mark)), f'{started} restarts, then waits for a page. Process now: {service() or "none"}')
    for _ in range(3):
        swipe()
        time.sleep(1.2)
    check('then the next page starts it again', ink() > 10 and service(), f'ink {ink()}, {state()}')


def drawing(freeze=False) -> None:
    """The process ends, or freezes, in the middle of a drawing."""
    open_document('pages-lentes')
    check('document open', ready())
    wait_until(lambda: ink() > .5 and 'Chargement' not in state(), 40)
    good, during, turns = 0, 0, 4 if freeze else 6
    for turn in range(turns):
        time.sleep(0 if turn == 0 else 12)
        mark, app = len(notes()), pid()
        swipe()
        swipe()
        time.sleep(.6)
        old = service()
        adb('shell', 'kill', '-STOP' if freeze else '-9', old)
        begin = time.time()
        # The pages on the screen may have been ready already: the incident then happens at rest.
        asked = wait_note(r'page \d+: \w+, asked again|open again, at rest', mark, 14)
        resting = 'at rest' in asked
        seen = time.time() - begin
        if turn == 0:
            shoot('fige-reprise' if freeze else 'rendu-reprise')
        during += bool(asked and not resting)
        back = asked if resting else wait_note(r'page \d+: recovered', mark, 40)
        total = time.time() - begin
        wait_until(lambda: 'Chargement' not in state(), 20)
        gone = old not in adb('shell', 'ps', '-A', '-o', 'PID').split()
        level = ink()
        fine = asked and back and gone and level > .2 and quiet(state()) and pid() == app
        good += bool(fine)
        say('  drawing', turn + 1, 'process', old, 'gone' if gone else 'STILL THERE', '->', service(), f'| seen after {seen:.1f} s, page back after {total:.1f} s |',
            asked.split('LABSAFE: ')[-1], '|', back.split('LABSAFE: ')[-1], '| ink', level, '|', state())
        if turn == 0:
            shoot('fige-retabli' if freeze else 'rendu-retabli')
    check(f'{turns} {"freezes" if freeze else "ends"} while pages are drawn: shown again, two at least in the middle of a drawing', good == turns and during >= 2, f'{good} of {turns}, {during} in the middle')


def opening(freeze=False) -> None:
    """The process ends, or freezes, while it opens a document."""
    good, turns = 0, 3 if freeze else 5
    for turn in range(turns):
        adb('logcat', '-c')
        adb('shell', 'am', 'force-stop', APP)
        adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', "'pdflab://isole?voir=ouverture-lente'", APP)
        started = wait_note('opening$', 0, 30)
        time.sleep(.15)
        old = service()
        adb('shell', 'kill', '-STOP' if freeze else '-9', old)
        begin = time.time()
        again = wait_note('opening again after', 0, 12)
        fine = started and again and ready(60)
        total = time.time() - begin
        time.sleep(1.5)
        gone = old not in adb('shell', 'ps', '-A', '-o', 'PID').split()
        level = ink()
        good += bool(fine and gone and level > .2 and quiet(state()))
        say('  opening', turn + 1, 'process', old, 'gone' if gone else 'STILL THERE', '->', service(), '|', again.split('LABSAFE: ')[-1], f'| open after {total:.1f} s | ink', level, '|', state())
    shoot('ouverture-figee' if freeze else 'ouverture')
    check(f'{turns} {"freezes" if freeze else "ends"} during an opening: document opened again', good == turns, f'{good} of {turns}')


def repeated() -> None:
    """Many ends in a row, then a page that can never be drawn."""
    open_document('scan')
    check('document open', ready())
    app = pid()
    kill = subprocess.Popen(['adb', 'shell', f'for i in $(seq 1 60); do p=$(ps -A -o PID,NAME | grep "{APP}:pdf" | awk "{{print \\$1}}"); [ -n "$p" ] && kill -9 $p; sleep 0.25; done'])
    while kill.poll() is None:
        swipe()
        time.sleep(.2)
    time.sleep(5)
    ended = len([1 for x in notes() if 'ended (' in x])
    text, level = state(), ink()
    shoot('morts-successives')
    explicit = 'Toucher pour réessayer' in text
    if explicit:
        # The bottom of a failed page alone on the screen must not look like an empty page.
        image = picture()
        bands = [image[y:y + 40] for y in range(int(image.shape[0] * .165), int(image.shape[0] * .9), 40)]
        white = [i for i, band in enumerate(bands) if (band.min(2) > 250).all()]
        check('no white band where a page failed', len(white) <= 1, f'{len(white)} white bands of 40 lines')
    check('many ends in a row: a page or an explicit message', (explicit or level > 10) and pid() == app, f'{ended} ends, ink {level}, {text}')
    if explicit:
        for _ in range(3):
            if not tap('Toucher pour réessayer', 1):
                break
            time.sleep(2)
        shoot('morts-successives-apres-toucher')
        check('touching the message shows the page', ink() > 10 and quiet(state()), f'ink {ink()}, {state()}')
    settled = service()
    time.sleep(8)
    check('nothing keeps restarting afterwards', service() == settled, f'{settled} -> {service()}')
    for _ in range(4):
        swipe()
        time.sleep(1.5)
    check('reading goes on', ink() > 10 and quiet(state()), f'ink {ink()}, {state()}')


class Memory:
    """Highest memory of the isolated process, from the kernel."""

    def __init__(self):
        self.peak, self.stop, self.least = 0, False, 1 << 30
        self.thread = threading.Thread(target=self.watch, daemon=True)
        self.thread.start()

    def watch(self):
        while not self.stop:
            text = subprocess.run(['adb', 'shell', f'for p in $(ps -A -o PID,NAME | grep "{APP}:pdf" | awk "{{print \\$1}}"); do grep VmHWM /proc/$p/status; done; grep MemAvailable /proc/meminfo'],
                                  capture_output=True, text=True).stdout
            for value in re.findall(r'VmHWM:\s+(\d+)', text):
                self.peak = max(self.peak, int(value) // 1024)
            for value in re.findall(r'MemAvailable:\s+(\d+)', text):
                self.least = min(self.least, int(value) // 1024)
            time.sleep(.1)

    def end(self):
        self.stop = True
        self.thread.join()
        return self.peak, self.least


def memory() -> None:
    expected = {
        'lourd-contenu': 'MEMORY', 'lourd-traits': 'MEMORY', 'pages-lentes': 'drawn', 'lourd-masque': 'drawn', 'lourd-jpx': 'drawn',
        'lourd-image-20000': 'drawn', 'lourd-groupes': 'drawn', 'grande-page': 'drawn', 'page-tres-haute': 'drawn', 'tres-volumineux': 'drawn',
    }
    for name, wanted in expected.items():
        adb('logcat', '-c')
        watch = Memory()
        open_document(name)
        opened = ready(60) or 'Erreur' in state()
        time.sleep(1)
        wait_until(lambda: not re.search('Chargement|Reprise|Ouverture', state()), 45)
        text, level = state(), ink()
        found = [x.split('LABSAFE: ')[-1] for x in notes() if re.search('page|ended', x)]
        good = opened and pid() and ('mémoire' in text and any('MEMORY, error shown' in x for x in found) if wanted == 'MEMORY' else level > .2 and quiet(text))
        if name in ('lourd-contenu', 'lourd-masque', 'page-tres-haute', 'tres-volumineux'):
            shoot(f'memoire-{name}')
        after = ''
        if wanted == 'MEMORY':
            say('  ', name, 'journal', [x.split('LABSAFE: ')[-1].strip() for x in adb('logcat', '-d', '-v', 'time', '-s', 'LABSAFE:I').splitlines()][:12])
            for _ in range(3):  # The same excess again and again must not add up.
                mark = len(notes())
                tap('Toucher pour réessayer', 1)
                again = wait_note('error shown', mark, 45)
                good = good and again
            say('  ', name, 'asked three times more: application', pid(), 'process', service() or 'none', state())
        if wanted == 'MEMORY':  # The other page of the same document must still be shown.
            for _ in range(3):
                swipe()
                time.sleep(1)
            time.sleep(1.5)
            after = f'next page: ink {ink()}, {state()}'
            good = good and ink() > .3
        if name in ('tres-volumineux', 'pages-lentes'):
            for _ in range(10):
                swipe()
                time.sleep(.3)
            wait_until(lambda: not re.search('Chargement|Reprise', state()), 60)
            after = f'after 10 swipes: ink {ink()}, {state()} | {[x.split("LABSAFE: ")[-1] for x in notes() if re.search("page|ended", x)][:8]}'
            good = good and ink() > .3 and 'Toucher' not in state()
        peak, least = watch.end()
        check(f'{name}: {wanted}', good and peak < 700, f'process at most {peak} MB, phone free memory at least {least} MB | ink {level} | {text} | {found[:4]} | {after}')


def neighbours() -> None:
    """A page that fails between two good ones, the three on the screen: while it is tried again, then once it has failed."""
    def look(name):
        image = picture()[int(2340 * .165):2200]
        shoot(name)
        middle = image[:, 540].astype(int)
        blue = int(((middle[:, 2] > 200) & (middle[:, 0] < 60)).sum())
        grey = int((abs(middle - (241, 239, 246)).max(1) < 4).sum())
        return blue, grey

    page = round(1080 * 300 / 595)
    good = 0
    for turn in range(3):
        mark = len(notes())
        open_document('page-au-milieu')
        asked = wait_note('page 2: MEMORY, asked again', mark, 60)
        during = look('voisines-pendant')
        failed = wait_note('page 2: MEMORY, error shown', mark, 60)
        time.sleep(1)
        after = look('voisines-apres')
        # The first picture may come before the page is painted grey, or after it has failed: its blue page counts in any case.
        fine = asked and failed and min(during[0], after[0]) > .9 * page and page * .5 < after[1] < 1.1 * page and 'Toucher' in state()
        good += bool(fine)
        say('  neighbours', turn + 1, f'page of {page} lines | blue and grey lines during {during}, after {after} |', state())
    check('a page that fails leaves the pages around it as they are', good == 3, f'{good} of 3')


def calm() -> None:
    """The same gestures without any incident, to know what the emulator does by itself."""
    open_document('scan')
    check('document open', ready())
    for _ in range(40):
        swipe()
        time.sleep(.8)
    check('pages shown', ink() > 10 and quiet(state()), state())


def starts() -> None:
    """Pauses of the main thread while the application starts and opens a document: the isolated engine beside the two others."""
    found = {'s': [], 'p': [], 'c': []}
    for turn in range(8):
        for engine in ('s', 'p', 'c') if turn % 2 else ('c', 'p', 's'):  # In turn: the emulator gets faster as it works.
            mark = len(notes())
            open_document('langues' + ('' if engine == 's' else '.' + engine))
            shown = wait_until(lambda: re.search(r'5 pages, ' + engine.upper(), state()) and ink() > 3, 40)
            time.sleep(1)
            pauses = [int(x) for x in re.findall(r'main thread paused (\d+) ms', '\n'.join(notes(mark)))]
            found[engine].append(max(pauses, default=0) if shown else None)
            say('  start', turn + 1, engine.upper(), 'pauses', pauses, '' if shown else 'NOT SHOWN ' + state())
    for engine, values in found.items():
        known = sorted(v for v in values if v is not None)
        say('  START', engine.upper(), 'longest pause of each start', values, 'median', known[len(known) // 2] if known else None)
    check('every start shows the document', all(v is not None for values in found.values() for v in values))


def leaving() -> None:
    """A document that never ends is closed by the person: the next one must not wait for it."""
    for turn in range(3):
        open_document('piege')
        ready()
        time.sleep(2 if turn else 12)  # The first time, during the second attempt.
        begin = time.time()
        tap('^Fermer$', 1)
        tap('^Cinq langues$', 20)
        shown = wait_until(lambda: ink() > 3 and re.search('5 pages, S', state()), 40)
        say('  leaving', turn + 1, f'next document shown {time.time() - begin:.1f} s after the button, its search in the list included |', state())
        check('left without waiting', shown and time.time() - begin < 20 and any('CANCELLED' in x for x in notes()), [x.split('LABSAFE: ')[-1] for x in notes() if 'ended' in x][-1:])
        if turn == 0:
            shoot('quitter-piege')


def before() -> None:
    """The same heavy documents with the lab 0.3.2: they take the place of a document it knows, once it has prepared it."""
    for name in ('lourd-contenu', 'lourd-traits', 'pages-lentes'):
        adb('shell', 'am', 'force-stop', APP)
        adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
        lab['wait_for']('Regarder un document|Tests', 60)
        time.sleep(1)
        folder = f'/data/data/{APP}/cache/safe-documents'
        adb('push', str(HEAVY / f'{name}.pdf'), '/data/local/tmp/x.pdf')
        adb('shell', f'cat /data/local/tmp/x.pdf > {folder}/arabe-sans-police.pdf')
        watch = Memory()
        tap('^Arabe, police absente$', 40)
        time.sleep(25)
        shoot(f'avant-{name}')
        peak, least = watch.end()
        say('BEFORE', name, f'process at most {peak} MB, phone free memory at least {least} MB, ink {ink()}, application {pid() or "gone"},', state())


def frozen() -> None:
    drawing(freeze=True)
    opening(freeze=True)
    # Frozen while nobody touches anything: seen without waiting for the next page.
    open_document('scan')
    ready()
    time.sleep(3)
    good = 0
    for turn in range(3):
        image, old, mark, app = picture(), service(), len(notes()), pid()
        adb('shell', 'kill', '-STOP', old)
        begin = time.time()
        line = wait_note('open again, at rest', mark, 20)
        seconds = time.time() - begin
        same = bool((image[300:2200] == picture()[300:2200]).all())
        gone = old not in adb('shell', 'ps', '-A', '-o', 'PID').split()
        swipe()
        time.sleep(1.5)
        level = ink()
        good += bool(line and same and gone and level > 10 and quiet(state()) and pid() == app)
        say('  untouched', turn + 1, 'process', old, 'gone' if gone else 'STILL THERE', '->', service(), f'| open again after {seconds:.1f} s | screen unchanged', same, '| ink of the next page', level)
        time.sleep(15)
    check('3 freezes while nobody touches the screen: ended and open again', good == 3, f'{good} of 3')
    # The same, but the next page is asked for at once.
    open_document('scan')
    ready()
    time.sleep(2)
    mark, old = len(notes()), service()
    adb('shell', 'kill', '-STOP', old)
    time.sleep(5)
    begin = time.time()
    for _ in range(3):
        swipe()
    # Either the page asked for was interrupted, or the freeze was seen just before it was asked for.
    back = wait_note(r'page \d+: recovered|open again, at rest', mark, 30)
    drawn = wait_until(lambda: quiet(state()) and ink() > 10, 10)
    say(f'  frozen at rest: page back {time.time() - begin:.1f} s after the swipe,', back.split('LABSAFE: ')[-1])
    time.sleep(2)
    check('frozen at rest: next page shown', back and drawn and ink() > 10 and quiet(state()) and old not in adb('shell', 'ps', '-A', '-o', 'PID').split(), f'ink {ink()}, {state()}')


part = sys.argv[1]
adb('root')
time.sleep(4)
adb('wait-for-device')
adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1')  # The home screen of the emulator, not the lab.
print('ANDROID', adb('shell', 'getprop ro.build.version.release; id -u').split(), 'memory', adb('shell', 'head -1 /proc/meminfo').strip())
adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
lab['wait_for']('Regarder un document|Tests', 90)
adb('shell', 'am', 'force-stop', APP)
needed = {'drawing': ['pages-lentes'], 'neighbours': ['page-au-milieu'], 'opening': ['ouverture-lente'], 'frozen': ['pages-lentes', 'ouverture-lente'],
          'memory': [p.stem for p in HEAVY.glob('*.pdf') if p.stem not in ('ouverture-lente', 'page-au-milieu')]}.get(part, [])
place(*needed)
adb('logcat', '-c')
adb('logcat', '-b', 'events', '-c')
main = MainThread()
try:
    globals()[part]()
finally:
    if part != 'before':
        main.report()
    log = adb('logcat', '-d', '-v', 'time', '-s', 'LABSAFE:I')
    events = [x for x in adb('logcat', '-b', 'events', '-d', '-v', 'time').splitlines() if APP in x and re.search('am_(proc_start|proc_died|kill|anr|crash)', x)]
    (OUT / 'journal.txt').write_text(log + '\n' + '\n'.join(events), encoding='utf-8')
    for line in (log.splitlines()[:120] + events[:80]):
        print('LOG', line)
print('RESULT', part, sum(results), 'of', len(results))
sys.exit(0 if all(results) else 1)
