"""Watches the unchanged lab 0.3.2 from outside, on a rooted emulator. Usage: watch.py <incidents|kills|memory|display>

Nothing is added to the application: processes, threads, open files and memory are read with adb.
"""

import collections
import json
import pathlib
import re
import subprocess
import sys
import time

import numpy as np

# The tools of the lab's own test, left as they are. That file starts a test as soon as it is imported.
lab = {'__name__': 'lab_check'}
source = pathlib.Path(__file__).resolve().parents[1] / 'pdf-lab/scripts/lab_check.py'
exec(compile(re.sub(r'\nmain\(\)\s*$', '\n', source.read_text(encoding='utf-8')), str(source), 'exec'), lab)
APP = lab['APP']
adb, compare, lines, pid, screen, tap, wait_for, wait_line = (
    lab[name] for name in ('adb', 'compare', 'lines', 'pid', 'screen', 'tap', 'wait_for', 'wait_line'))

START = time.time()


def say(kind: str, *values) -> None:
    print(f'{kind} {time.time() - START:8.2f}', *values, flush=True)


def service() -> str:
    found = re.search(r'(\d+) \S*' + re.escape(APP) + r':pdf', adb('shell', 'ps', '-A', '-o', 'PID,NAME'))
    return found[1] if found else ''


def files(process: str) -> str:
    return adb('shell', f'ls /proc/{process}/fd 2>/dev/null | wc -l').strip()


def threads(process: str) -> dict:
    """State of the threads that matter: S sleeps, R runs."""
    text = adb('shell', f'cd /proc/{process}/task 2>/dev/null && for t in *; do echo "$(cat $t/comm)|$(cut -d" " -f3 $t/stat 2>/dev/null)|$(cat $t/wchan)"; done')
    found = {}
    for line in text.splitlines():
        name, state, place = (line.split('|') + ['', ''])[:3]
        if name.startswith(('rvices.lectio', 'lab-', 'masterservice', 'com.masterserv')) or name in process:
            found[name] = f'{state} {place}'
    main = adb('shell', f'cat /proc/{process}/task/{process}/stat /proc/{process}/task/{process}/wchan')
    found['MAIN'] = ' '.join(main.split(') ')[-1].split()[:1] + [main.split()[-1] if main.split() else ''])
    return found


def picture() -> np.ndarray:
    raw = adb('exec-out', 'screencap', binary=True)
    width, height = np.frombuffer(raw[:8], np.uint32)
    return np.frombuffer(raw[len(raw) - int(width * height * 4):], np.uint8).reshape(height, width, 4)[..., :3]


def ink(image: np.ndarray) -> float:
    """Share of the reading area that is not blank."""
    area = image[int(image.shape[0] * .2):int(image.shape[0] * .95)]
    return round(100 * float((area.min(2) < 225).mean()), 2)


def swipe(up: bool = True) -> None:
    a, b = (1700, 700) if up else (700, 1700)
    adb('shell', 'input', 'swipe', '540', str(a), '540', str(b), '250')


def events() -> list[str]:
    text = adb('logcat', '-b', 'events', '-d', '-v', 'epoch', '-s', 'am_proc_start:I', 'am_proc_died:I', 'am_kill:I', 'am_proc_bound:I',
               'am_service_crashed_too_much:I', 'am_schedule_service_restart:I', 'am_crash:I', 'am_anr:I', 'am_freeze:I')
    return [line for line in text.splitlines() if APP in line]


def open_step(step: str) -> None:
    adb('logcat', '-c')
    adb('logcat', '-b', 'events', '-c')
    screen()
    compare(step, 'isole')


def finish() -> None:
    adb('shell', 'am', 'force-stop', APP)
    time.sleep(3)


def reader(document: str) -> None:
    adb('shell', 'am', 'start', '-W', '-n', f'{APP}/.MainActivity')
    assert tap(document, 60), 'document not found'
    assert wait_for('S. PDFium isolé'), 'reader not open'
    time.sleep(2)


def incidents() -> None:
    """Every process seen during the traps and the ten crashes of step 1, then the trap with Android's engine."""
    open_step('isolement')
    last, spinning = '', 0
    while pid() and not any('done' in line or 'failed' in line for line in lines()[-1:]):
        now = service()
        app = pid()
        if now != last:
            say('PROCESS', 'application', app, '| isolated', last or '-', '->', now or '-', '| files of the application', files(app))
            last, spinning = now, 0
        if now:
            stat = adb('shell', f'cat /proc/{now}/stat').rsplit(') ', 1)[-1].split()
            busy = int(stat[11]) if len(stat) > 11 else 0
            spinning = spinning + 1 if busy else 0
            if busy > 150 and spinning % 4 == 0:
                say('BUSY', now, f'{busy / 100:.1f} s of processor', '| application', json.dumps(threads(app)))
        if time.time() - START > 700:
            break
    time.sleep(3)
    say('AFTER', 'application', pid(), 'isolated', service(), 'files of the application', files(pid()))
    print('\n'.join('EVENT ' + line for line in events()))
    print('TOMBSTONES', adb('shell', 'ls', '-la', '/data/tombstones'))
    print('LAB', json.dumps([x for x in lines() if x.get('part') in ('trap', 'screen', 'crashes')]))
    finish()
    open_step('piege')
    end = time.time() + 45
    while time.time() < end and not wait_seen('platformTrap'):
        if pid():
            say('ANDROID ENGINE', json.dumps(threads(pid())))
        time.sleep(2)
    for _ in range(3):
        time.sleep(5)
        say('ANDROID ENGINE, after the answer', json.dumps(threads(pid())))
    finish()


def wait_seen(key: str) -> bool:
    return any(key in line for line in lines())


def kills() -> None:
    """The isolated process killed from outside while a person reads."""
    reader('^Livre scanné, 100 pages$')
    for _ in range(6):
        swipe()
        time.sleep(.5)
    time.sleep(2)
    app, before = pid(), picture()
    say('READER', 'application', app, 'isolated', service(), 'ink', ink(before), 'files', files(app))
    title = lambda: [t for t, *_ in screen() if 'pages' in t or 'Erreur' in t][:1]
    for turn in range(3):
        old, before = service(), picture()
        adb('shell', 'kill', '-9', old)
        time.sleep(3)
        after = picture()
        say('KILLED AT REST', turn + 1, 'isolated', old, '->', service() or '-', '| same picture', bool((before[300:2100] == after[300:2100]).all()), 'ink', ink(after))
        for _ in range(6):
            swipe()
            time.sleep(1.5)
            say('  next page', 'isolated', service() or '-', 'ink', ink(picture()), title())
        if turn == 0:
            pathlib.Path('blank.png').write_bytes(adb('exec-out', 'screencap', '-p', binary=True))
        tap('^Fermer$')
        tap('^Livre scanné, 100 pages$', 20)
        time.sleep(4)
        say('  document closed and opened again', 'isolated', service() or '-', 'ink', ink(picture()), title())
        for _ in range(3):
            swipe()
            time.sleep(1)
    app = pid()
    good, starts = 0, set()
    for turn in range(20):
        old = service()
        adb('shell', 'kill', '-9', old)
        swipe(turn % 10 < 5)
        time.sleep(2)
        level = ink(picture())
        starts.add(service())
        good += level > 1
        say('KILL AND SWIPE', turn + 1, 'isolated', old, '->', service() or '-', 'ink', level, 'application', pid(), 'files', files(pid()))
    say('KILL AND SWIPE, total', good, 'of 20 pages drawn |', len(starts), 'processes | application unchanged', pid() == app)
    # During the drawing itself: many kills in a row while pages go by.
    script = f'for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30; do p=$(pidof {APP}:pdf); [ -z "$p" ] && p=$(ps -A -o PID,NAME | grep "{APP}:pdf" | awk "{{print \\$1}}"); [ -n "$p" ] && kill -9 $p; sleep 0.2; done'
    background = subprocess.Popen(['adb', 'shell', script])
    while background.poll() is None:
        swipe()
        time.sleep(.2)
    time.sleep(4)
    say('30 KILLS WHILE SCROLLING', 'ink', ink(picture()), 'isolated', service() or '-', 'application unchanged', pid() == app,
        [t for t, *_ in screen() if 'pages' in t or 'Erreur' in t])
    for _ in range(3):
        swipe()
        time.sleep(1.5)
    say('THREE PAGES FURTHER', 'ink', ink(picture()))
    for _ in range(3):
        swipe(False)
        time.sleep(1.5)
    say('BACK TO THAT PAGE', 'ink', ink(picture()))
    say('FILES', files(app))
    print('\n'.join('EVENT ' + line for line in events()[-12:]))

    # A process that does not even answer: stopped, but alive.
    old = service()
    adb('shell', 'kill', '-STOP', old)
    say('FROZEN', old)
    for _ in range(4):
        swipe()
    for _ in range(9):
        time.sleep(3)
        say('  while frozen', 'isolated', service() or '-', 'ink', ink(picture()), json.dumps(threads(app)))
    say('  other document asked', tap('^Fermer$') and tap('^Cinq langues$', 20))
    time.sleep(15)
    say('  after 15 s more', 'isolated', service() or '-', 'ink', ink(picture()), [t for t, *_ in screen()][:3], json.dumps(threads(app)))
    adb('shell', 'kill', '-9', old)
    time.sleep(4)
    say('FROZEN PROCESS KILLED', 'isolated', service() or '-', 'ink', ink(picture()), [t for t, *_ in screen()][:3])
    print('CRASHES', adb('logcat', '-d', '-b', 'crash', '-t', '40'))
    finish()


def maps(process: str) -> dict:
    """KB in memory by origin, from the kernel: private changed, private unchanged, shared part."""
    total, name = collections.defaultdict(lambda: [0, 0, 0]), ''
    for line in adb('shell', 'cat', f'/proc/{process}/smaps').splitlines():
        head = re.match(r'[0-9a-f]+-[0-9a-f]+ (\S+) (\S+) \S+ \S+\s*(.*)', line)
        if head:
            name = head[3]
            if name.endswith('.apk'):  # The libraries are used in place, inside the APK.
                name = f'APK {head[1]} at {int(head[2], 16) >> 20} MB'
                continue
            for pattern, label in (('scudo|jemalloc|libc_malloc|GWP', 'native heap'), ('dalvik', 'Java'), ('pdfium', 'libpdfium'), ('labsafe', 'liblabsafe'),
                                   (r'/fonts/', 'fonts of the phone'), (r'\[stack|stack_and_tls', 'stacks'),
                                   ('page', 'image shared with the application'), (r'\.(so|oat|odex|vdex|art|jar)', 'code of Android')):
                if re.search(pattern, name):
                    name = label
                    break
            else:
                name = 'other'
            continue
        key, _, value = line.partition(':')
        if key in ('Private_Dirty', 'Private_Clean', 'Pss'):
            total[name][('Private_Dirty', 'Private_Clean', 'Pss').index(key)] += int(value.split()[0])
    return dict(sorted(total.items(), key=lambda x: -x[1][2]))


def memory() -> None:
    """Origin of the memory of the isolated process, during the whole life-cycle step."""
    open_step('cycle')
    until = time.time() + 1100
    last = ''
    while time.time() < until:
        process = service()
        if process:
            found = maps(process)
            report = adb('shell', 'dumpsys', 'meminfo', process)
            heap = re.search(r'Native Heap\s+(.*)', report)
            say('MAPS', 'new' if process != last else '', process, 'PSS', sum(v[2] for v in found.values()), json.dumps(found))
            say('HEAP', heap[1] if heap else report[:200])
            last = process
        ended = any('done' in line or 'failed' in line for line in lines()[-1:])
        if ended:
            break
        time.sleep(12)
    print('LAB', json.dumps([x for x in lines() if 'cycle' in x]))
    finish()


def display() -> None:
    """From the tap to the page really on screen, filmed. The same document, by turns with P and with S."""
    for label, name in (('^Cinq langues$', 'langues'), ('^Livre scanné, 100 pages$', 'scan'), ('^Plan très détaillé$', 'plan')):
        reader(label)
        spots = {text: (x, y) for text, x, y in screen() if text in ('P', 'S')}
        film = subprocess.Popen(['adb', 'shell', 'screenrecord', '--time-limit', '60', '--size', '540x1170', '--bit-rate', '6000000', f'/sdcard/{name}.mp4'])
        time.sleep(2)
        order = []
        for turn in range(14):
            for engine in ('P', 'S'):
                adb('shell', 'input', 'tap', *map(str, spots[engine]))
                order.append(engine)
                time.sleep(1.6 if name != 'plan' else 1.9)
        film.wait(90)
        adb('pull', f'/sdcard/{name}.mp4', f'{name}.mp4')
        shown = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', f'{name}.mp4'],
                               capture_output=True, text=True).stdout.replace(',', '').split()
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{name}.mp4', '-vsync', '0', '-vf', 'crop=540:800:0:250,scale=135:200,format=gray', '-f', 'rawvideo', '-'],
                             capture_output=True).stdout
        frames = np.frombuffer(raw, np.uint8).reshape(-1, 200, 135)
        dark = (frames < 225).mean((1, 2))
        full = np.median(dark[dark > .002]) if (dark > .002).any() else 0
        times, blank, waits = [float(t) for t in shown], None, []
        for i in range(1, min(len(times), len(dark))):
            if dark[i] < full * .2 and blank is None:
                blank = times[i]
            elif dark[i] > full * .8 and blank is not None:
                waits.append(round(1000 * (times[i] - blank)))
                blank = None
        say('DISPLAY', name, 'frames', len(frames), 'full', round(float(full), 4), 'taps', len(order), 'openings seen', len(waits), waits)
        if len(waits) in (len(order), len(order) - 1):
            order = order[len(order) - len(waits):]
            for engine in 'PS':
                mine = sorted(w for w, e in zip(waits, order) if e == engine)
                say('DISPLAY', name, engine, 'median', mine[len(mine) // 2], 'ms', mine)
        finish()


adb('root')
time.sleep(4)
adb('wait-for-device')
adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1')  # The home screen of the emulator, not the lab.
print('ROOT', adb('shell', 'id'))
compare('', 'isole')
assert wait_line('prepared', 120)
finish()
globals()[sys.argv[1]]()
