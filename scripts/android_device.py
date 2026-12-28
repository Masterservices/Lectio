"""Controls an Android emulator or phone through adb. Shared by the Android checks."""

import pathlib
import re
import subprocess
import time
import xml.etree.ElementTree as ET

APP = 'com.masterservices.lectio'

results: list[dict] = []


def adb(*args: str, binary: bool = False):
    done = subprocess.run(['adb', *args], capture_output=True, timeout=60)
    return done.stdout if binary else done.stdout.decode('utf-8', 'replace')


def shell(command: str) -> str:
    return adb('shell', command)


def record(name: str, ok: bool, detail: object = '') -> None:
    results.append({'check': name, 'ok': bool(ok), 'detail': str(detail)})
    print('PASS' if ok else 'FAIL', name, detail, flush=True)


class Node:
    def __init__(self, element, parent):
        self.parent = parent
        self.get = element.attrib.get
        numbers = re.findall(r'-?\d+', self.get('bounds', '[0,0][0,0]'))
        self.left, self.top, self.right, self.bottom = map(int, numbers)
        self.children = [Node(child, self) for child in element]

    def walk(self):
        yield self
        for child in self.children:
            yield from child.walk()

    @property
    def label(self) -> str:
        return self.get('content-desc') or self.get('text') or ''

    @property
    def spoken(self) -> str:
        return ' '.join(filter(None, (node.label for node in self.walk())))

    def clipped(self) -> bool:
        """True when a scroll area hides part of the element."""
        node = self.parent
        while node:
            if node.get('scrollable') == 'true' and (
                self.top <= node.top or self.bottom >= node.bottom
            ):
                return True
            node = node.parent
        return False


def dump_all() -> list[Node]:
    """Everything in the front window, whichever app owns it."""
    for _ in range(5):
        shell('rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml >/dev/null 2>&1')
        try:
            return list(Node(ET.fromstring(adb('exec-out', 'cat', '/sdcard/ui.xml')), None).walk())
        except ET.ParseError:
            time.sleep(0.5)
    return []


def dump() -> list[Node]:
    return [node for node in dump_all() if node.get('package') == APP]


def explain() -> str:
    """What is in front instead of the app, so a failure can be understood from the log."""
    nodes = dump_all()
    owners = sorted({node.get('package') or '' for node in nodes})
    labels = [node.label for node in nodes if node.label][:8]
    focus = shell('dumpsys window | grep mCurrentFocus').strip()
    return f'{len(nodes)} nodes, owners {owners}, labels {labels}, {focus}'


def wait_for(text: str, seconds: float = 15) -> Node | None:
    end = time.time() + seconds
    while time.time() < end:
        for node in dump():
            if node.label == text:
                return node
        time.sleep(0.3)
    return None


def tap(node: Node) -> None:
    shell(f'input tap {(node.left + node.right) // 2} {(node.top + node.bottom) // 2}')


def tap_text(text: str) -> bool:
    node = wait_for(text)
    if node:
        tap(node)
    return node is not None


def open_url(path: str) -> None:
    shell(f"am start -W -a android.intent.action.VIEW -d 'lectio://{path}' {APP}")


def launch() -> str:
    return shell(f'am start -W -n {APP}/.MainActivity')


def shot(path: pathlib.Path) -> None:
    time.sleep(0.4)
    path.write_bytes(adb('exec-out', 'screencap', '-p', binary=True))


def density() -> float:
    """Pixels per point."""
    return int(re.findall(r'\d+', shell('wm density'))[-1]) / 160
