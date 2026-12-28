"""Runs the lab's own measurements on an emulator, each group in a fresh process.

The app prints one JSON line per step. A crash is recorded, then the app resumes with the next step.
"""

import json
import pathlib
import re
import subprocess
import sys
import time

APP = 'com.masterservices.lectio.pdflab'
GROUPS = {
    'affichage': [f'affichage:{engine}:{name}' for name in ('court', 'long', 'scan') for engine in 'abc'],
    'reste': [
        *(f'miniature:{method}' for method in ('paquet', 'android', 'pdfium')),
        *(f'endurance:{engine}' for engine in 'abc'),
        *(f'difficile:{engine}' for engine in 'abc'),
        'difficile-miniature',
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
    wanted = r'(?i)^\s*(FATAL|java\.|Caused by|signal |Abort|#0[0-5] |.*reason=)'
    return '\n'.join(line[:220] for line in text.splitlines() if re.match(wanted, line))[:2500]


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


def main() -> None:
    group = sys.argv[1]
    out = pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    if group == 'captures':
        screenshots(out)
        return
    results = [result for selection in GROUPS[group] for result in run(selection)]
    (out / 'results.json').write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding='utf-8')
    good = sum(result['ok'] for result in results)
    # Failed steps are findings about an engine, not a failure of this script.
    print(f'{good} of {len(results)} steps passed')
    if any(result.get('thrown') == 'not finished' for result in results):
        sys.exit(1)


main()
