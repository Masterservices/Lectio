import {
  between,
  CLOSEST,
  columnAt,
  contains,
  farthest,
  homeScale,
  inside,
  seenPart,
  turnsPage,
  zoomAt,
  type Box,
  type Point,
  type Size,
  type View,
} from '@/core/view';
import { calm } from '@/features/reader/useEngine';
import type { PageViewer } from '@/import/pdf';

import { formOf, type GlassForm, type GlassShape } from './glass';

export type Tool = 'zoom' | 'glass';

/** With what the reader enlarges: the page itself, or a glass laid on it. */
export interface Enlarging {
  tool: Tool;
  power: number;
  shape: GlassShape;
}

export interface DeskEvents {
  /** Another page comes to the front. */
  page: (page: number) => void;
  /** Size of the page, compared with the way it opened. */
  zoom: (zoom: number) => void;
  /** A tap that the desk has no use for. */
  tap: () => void;
}

/** Part of a page, drawn. */
interface Picture {
  canvas: HTMLCanvasElement;
  /** What it shows, in units of the page. */
  box: Box;
  /** Pixels of the canvas for one unit. */
  scale: number;
}

/** One of three: the page in front, the one before it and the one after. */
interface Sheet {
  page: number;
  /** A window as large as the screen, in which the page stands. */
  cell: HTMLElement;
  leaf: HTMLElement;
  label: HTMLElement;
  size: Size;
  whole: Picture | null;
  /** What is on the screen, drawn again at the size it has there. */
  sharp: Picture | null;
  /** The same page under the glass, with its own copy of the whole drawing. */
  under: HTMLElement;
  copy: Picture | null;
  copyOf: Picture | null;
  /** Middle of its column of text, once it was looked for. */
  middle: number | null;
}

interface Job {
  kind: 'whole' | 'sharp' | 'lens';
  sheet: Sheet;
  page: number;
  scale: number;
  box: Box;
}

type Gesture =
  | { kind: 'press'; start: Point; at: number }
  | { kind: 'drag'; axis: 'x' | 'y' | null; slack: number; last: Point; trail: { x: number; y: number; at: number }[] }
  | { kind: 'pinch'; from: View; spread: number; middle: Point }
  | { kind: 'glass'; hold: Point };

interface Motion {
  start: number;
  time: number;
  step: (share: number) => void;
  end?: () => void;
}

/** Space between two pages. */
const GAP = 20;
/** Times of a page that turns, of a page that grows and of a glass that comes, in ms. */
const TURN = 300;
const GROW = 260;
const COME = 220;
/** A finger that moves less than this has not moved; two taps closer than this in time are a double tap. */
const SLOP = 9;
const DOUBLE = 270;
/** Share of the screen, on each side, where a tap turns the page. */
const EDGE = 0.16;
/** Largest drawing, in pixels: more would exhaust the memory of a phone. */
const LARGEST = 9_000_000;
/** Time that a page must stay where it is before it is drawn again, in ms. */
const REST = 120;
/** Width of the small picture in which the columns are looked for. */
const SMALL = 220;

const smooth = (share: number) => 1 - (1 - share) ** 3;
const clamp = (low: number, value: number, high: number) => Math.min(Math.max(value, low), high);
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function element(name: string, parent: HTMLElement): HTMLElement {
  const made = document.createElement('div');
  made.className = name;
  parent.append(made);
  return made;
}

function discard(picture: Picture | null) {
  if (!picture) return;
  picture.canvas.remove();
  // Some browsers keep the pixels until much later.
  picture.canvas.width = 0;
}

/**
 * The pages of a PDF, one at a time, under the fingers: they slide from one to the next, grow
 * between two fingers, or stay whole under a glass. What is seen is always drawn at its real size.
 */
export class PageDesk {
  page: number;
  private readonly root: HTMLElement;
  private readonly viewer: PageViewer;
  private readonly on: DeskEvents;
  /** Side of the next page: 1 on the right, -1 on the left for a book in Arabic. */
  private readonly side: 1 | -1;
  private readonly sheets: Sheet[];
  private readonly sizes = new Map<number, Size>();
  private readonly watcher: ResizeObserver;

  private screen: Size = { width: 0, height: 0 };
  /** What the bars take at the top and at the bottom. */
  private bars = { top: 0, bottom: 0 };
  private area: Box = { left: 0, top: 0, width: 0, height: 0 };
  private view: View = { scale: 1, x: 0, y: 0 };
  /** Compared with the page as it opens, and what stands in the middle of the screen, as a share of the page. */
  private zoom = 1;
  private middle = 0.5;
  /** The page was enlarged to its text: the next ones follow their own. */
  private onText = false;
  /** Pixels between the strip of pages and its place. */
  private shift = 0;
  private turning: 1 | -1 | 0 = 0;

  private enlarging: Enlarging = { tool: 'zoom', power: 2, shape: 'round' };
  private readonly glass: { element: HTMLElement; handle: HTMLElement; form: GlassForm; at: Point; lean: number };
  private lens: (Picture & { page: number }) | null = null;

  private readonly fingers = new Map<number, Point>();
  private gesture: Gesture | null = null;
  private tapped: { at: number; point: Point; timer: number } | null = null;
  private wheeled = 0;

  private motion: Motion | null = null;
  private coming: Motion | null = null;
  private speed: Point | null = null;
  private frame = 0;
  private last = 0;
  private movedAt = 0;

  private running: { job: Job; control: AbortController } | null = null;
  private readonly failed = new Set<string>();
  private waiting = 0;
  /** Pages go by: none is drawn before this time. */
  private passing = 0;

  constructor(root: HTMLElement, viewer: PageViewer, start: { page: number; rtl: boolean; bars: { top: number; bottom: number } }, on: DeskEvents) {
    this.root = root;
    this.viewer = viewer;
    this.on = on;
    this.page = clamp(1, start.page, viewer.pages);
    this.side = start.rtl ? -1 : 1;
    this.bars = start.bars;
    const glass = element('glass', root);
    const handle = element('glass-handle', glass);
    const window = element('glass-window', glass);
    element('glass-shine', glass);
    glass.hidden = true;
    this.sheets = [0, 1, 2].map(() => {
      const cell = element('desk-cell', root);
      const under = element('glass-page', window);
      const leaf = element('desk-leaf', cell);
      return { page: 0, cell, leaf, label: element('desk-number', leaf), size: { width: 595, height: 842 }, whole: null, sharp: null, under, copy: null, copyOf: null, middle: null };
    });
    root.append(glass);
    this.glass = { element: glass, handle, form: formOf('round', { width: 360, height: 640 }), at: { x: 0, y: 0 }, lean: 0 };

    root.addEventListener('pointerdown', this.down);
    root.addEventListener('pointermove', this.move);
    root.addEventListener('pointerup', this.up);
    root.addEventListener('pointercancel', this.cancel);
    root.addEventListener('contextmenu', this.menu);
    root.addEventListener('wheel', this.wheel, { passive: false });
    this.watcher = new ResizeObserver(() => this.measure());
    this.watcher.observe(root);
    this.measure();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.waiting);
    window.clearTimeout(this.tapped?.timer);
    this.watcher.disconnect();
    this.running?.control.abort();
    this.running = null;
    this.root.removeEventListener('pointerdown', this.down);
    this.root.removeEventListener('pointermove', this.move);
    this.root.removeEventListener('pointerup', this.up);
    this.root.removeEventListener('pointercancel', this.cancel);
    this.root.removeEventListener('contextmenu', this.menu);
    this.root.removeEventListener('wheel', this.wheel);
    for (const { whole, sharp, copy } of this.sheets) {
      discard(whole);
      discard(copy);
      discard(sharp);
    }
    discard(this.lens);
    this.root.replaceChildren();
  }

  /* What the bars and the keys ask ---------------------------------------------- */

  /** The next page (1) or the one before (-1). False at the end of the book. */
  turn(step: 1 | -1): boolean {
    this.halt();
    if (!this.exists(this.page + step)) {
      this.comeBack();
      return false;
    }
    this.slide(step);
    return true;
  }

  /** Any page, at once. `passing`: others may follow at any moment, the page is drawn a little later. */
  jump(page: number, passing = false) {
    this.halt();
    const next = clamp(1, page, this.viewer.pages);
    if (next === this.page) return;
    this.viewer.forget(this.page);
    this.page = next;
    this.shift = 0;
    this.passing = passing ? performance.now() + REST : 0;
    this.assign();
    this.view = this.rest(this.front);
    this.on.page(next);
    this.wake();
  }

  /** Compared with the page as it opens. */
  zoomTo(zoom: number, at: Point = { x: this.area.left + this.area.width / 2, y: this.area.top + this.area.height / 2 }) {
    this.halt();
    this.onText = false;
    const { size } = this.front;
    const scale = homeScale(size, this.area) * zoom;
    this.grow(inside(zoomAt(this.view, scale, at), size, this.area), zoom);
  }

  /** Moves the page. False when it is already at its edge. */
  pan(x: number, y: number): boolean {
    this.halt();
    const from = this.view;
    const to = inside({ ...from, x: from.x + x, y: from.y + y }, this.front.size, this.area);
    if (Math.abs(to.x - from.x) + Math.abs(to.y - from.y) < 1) return false;
    this.animate(160, (share) => (this.view = between(from, to, share)));
    return true;
  }

  /** The bars come or go: the page takes the room they leave. */
  setBars(bars: { top: number; bottom: number }) {
    if (bars.top === this.bars.top && bars.bottom === this.bars.bottom) return;
    this.halt();
    this.bars = bars;
    const { size } = this.front;
    const opened = Math.abs(this.zoom - 1) < 0.02;
    this.setArea();
    if (opened) return this.grow(this.rest(this.front), 1);
    const scale = this.view.scale;
    this.grow(inside(this.view, size, this.area), scale / homeScale(size, this.area));
  }

  enlargeWith(enlarging: Enlarging) {
    const before = this.enlarging;
    this.enlarging = enlarging;
    const { glass } = this;
    const on = enlarging.tool === 'glass';
    if (on && (before.tool !== 'glass' || before.shape !== enlarging.shape)) this.cut();
    if (on && before.tool !== 'glass') {
      glass.at = { x: this.screen.width / 2, y: this.area.top + this.area.height * 0.4 };
      // The glass is for a page that is seen whole.
      if (this.zoom > 1.02) this.zoomTo(1);
    }
    glass.element.hidden = !on;
    if (!on) {
      discard(this.lens);
      this.lens = null;
      for (const sheet of this.sheets) {
        discard(sheet.copy);
        sheet.copy = sheet.copyOf = null;
      }
    }
    this.wake();
  }

  /* Places ------------------------------------------------------------------------ */

  private get front(): Sheet {
    return this.sheets.find(({ page }) => page === this.page)!;
  }

  private exists = (page: number) => page >= 1 && page <= this.viewer.pages;

  private measure() {
    const { clientWidth: width, clientHeight: height } = this.root;
    if (!width || !height || (width === this.screen.width && height === this.screen.height)) return;
    const first = this.screen.width === 0;
    this.halt();
    this.screen = { width, height };
    this.setArea();
    if (first) this.assign();
    this.shift = 0;
    this.view = this.rest(this.front);
    this.glass.at = { x: clamp(0, this.glass.at.x, width), y: clamp(0, this.glass.at.y, height) };
    this.cut();
    this.wake();
  }

  private setArea() {
    const { width, height } = this.screen;
    const { top, bottom } = this.bars;
    const margin = width < 720 ? 0 : 20;
    this.area = { left: margin, top: top + margin / 2, width: width - margin * 2, height: Math.max(height - top - bottom - margin, 80) };
  }

  /** Where a page stands when nothing touches it: at its top, with the enlargement of the moment. */
  private rest(sheet: Sheet): View {
    const { size } = sheet;
    const scale = homeScale(size, this.area) * this.zoom;
    const x = this.area.left + this.area.width / 2 - this.middleOf(sheet) * size.width * scale;
    return inside({ scale, x, y: this.area.top }, size, this.area);
  }

  /** What to show in the middle of the screen: the text moves from side to side on odd and even pages. */
  private middleOf(sheet: Sheet): number {
    if (!this.onText || !sheet.whole) return this.middle;
    if (sheet.middle === null) {
      const text = this.textOf(sheet, { x: this.middle, y: 0.35 });
      sheet.middle = text ? (text.left + text.right) / 2 : this.middle;
      if (Math.abs(sheet.middle - this.middle) > 0.12) sheet.middle = this.middle;
    }
    return sheet.middle;
  }

  /** Gives the sheets their pages: those that have one of them keep their drawings. */
  private assign() {
    const wanted = [this.page, this.page + 1, this.page - 1].filter(this.exists);
    const free = this.sheets.filter(({ page }) => !wanted.includes(page));
    for (const page of wanted) {
      if (!this.sheets.some((sheet) => sheet.page === page)) this.renew(free.pop()!, page);
    }
    for (const sheet of free) this.renew(sheet, 0);
  }

  private renew(sheet: Sheet, page: number) {
    if (sheet.page) this.viewer.forget(sheet.page);
    discard(sheet.whole);
    discard(sheet.sharp);
    discard(sheet.copy);
    Object.assign(sheet, { copy: null, copyOf: null, page, whole: null, sharp: null, middle: null });
    if (!page) return;
    const { size } = this.sheets.find((other) => other !== sheet && this.sizes.has(other.page)) ?? sheet;
    this.fit(sheet, this.sizes.get(page) ?? size);
    sheet.label.textContent = String(page);
    if (this.sizes.has(page)) return;
    void this.viewer.sizeOf(page).then(
      (real) => {
        this.sizes.set(page, real);
        if (sheet.page !== page) return;
        const other = real.width !== sheet.size.width || real.height !== sheet.size.height;
        if (other) this.fit(sheet, real);
        if (other && page === this.page && !this.gesture) this.view = this.rest(sheet);
        this.wake();
      },
      // A damaged page: its number stays in the place of the drawing.
      () => this.sizes.set(page, sheet.size),
    );
  }

  private fit(sheet: Sheet, size: Size) {
    sheet.size = size;
    Object.assign(sheet.leaf.style, { width: `${size.width}px`, height: `${size.height}px` });
    Object.assign(sheet.under.style, { width: `${size.width}px`, height: `${size.height}px` });
    sheet.label.style.fontSize = `${size.width * 0.17}px`;
  }

  private offsetOf = ({ page }: Sheet) => this.shift + (page - this.page) * this.side * (this.screen.width + GAP);

  /* Movements ------------------------------------------------------------------------ */

  private wake() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  private loop = (now: number) => {
    this.frame = 0;
    const elapsed = clamp(0, now - this.last, 40);
    this.last = now;
    const before = this.view;
    if (this.motion) this.motion = this.advance(this.motion, now);
    if (this.coming) this.coming = this.advance(this.coming, now);
    if (this.speed) this.flow(elapsed);
    if (this.gesture?.kind === 'glass') this.follow(elapsed);
    if (this.view !== before) this.movedAt = now;
    const leaning = this.swing(elapsed);
    this.place();
    if (this.motion || this.coming || this.speed || leaning || (this.view !== before && this.gesture?.kind === 'glass')) this.wake();
    else if (this.fingers.size === 0) this.settled();
    else this.later(REST);
  };

  /** One more step of a movement. What it does at its end can start another one. */
  private advance(motion: Motion, now: number): Motion | null {
    const share = motion.time > 0 ? clamp(0, (now - motion.start) / motion.time, 1) : 1;
    motion.step(smooth(share));
    if (share < 1) return motion;
    const { motion: before } = this;
    motion.end?.();
    return this.motion !== before ? this.motion : null;
  }

  private animate(time: number, step: Motion['step'], end?: () => void) {
    this.speed = null;
    this.motion = { start: performance.now(), time: calm() ? 0 : time, step, end };
    this.wake();
  }

  /** A page that was turning is in front at once, and goes on from where it is. */
  private halt() {
    this.motion = null;
    this.speed = null;
    if (this.turning) this.land();
  }

  private slide(step: 1 | -1) {
    const from = this.shift;
    const width = this.screen.width + GAP;
    const to = -step * this.side * width;
    this.turning = step;
    this.on.page(this.page + step);
    this.animate(TURN * clamp(0.5, Math.abs(to - from) / width, 1), (share) => (this.shift = from + (to - from) * share), () => this.land());
    // The page that comes is drawn first, when it is not ready.
    this.paint();
  }

  private land() {
    const step = this.turning;
    this.turning = 0;
    if (!step) return;
    this.viewer.forget(this.page);
    this.page += step;
    this.shift += step * this.side * (this.screen.width + GAP);
    if (Math.abs(this.shift) < 0.5) this.shift = 0;
    this.view = this.rest(this.front);
    this.assign();
  }

  /** The strip of pages goes back to its place. */
  private comeBack() {
    const from = this.shift;
    if (from) this.animate(TURN * 0.7, (share) => (this.shift = from * (1 - share)));
  }

  private grow(to: View, zoom: number) {
    const from = this.view;
    this.zoom = zoom;
    this.on.zoom(zoom);
    this.animate(GROW, (share) => (this.view = between(from, to, share)));
  }

  /** The page goes on by itself when the finger leaves it, slower and slower. */
  private flow(elapsed: number) {
    const speed = this.speed!;
    const wanted = { ...this.view, x: this.view.x + speed.x * elapsed, y: this.view.y + speed.y * elapsed };
    this.view = inside(wanted, this.front.size, this.area);
    const brake = Math.exp(-elapsed / 320);
    const x = Math.abs(this.view.x - wanted.x) > 0.1 ? 0 : speed.x * brake;
    const y = Math.abs(this.view.y - wanted.y) > 0.1 ? 0 : speed.y * brake;
    this.speed = Math.hypot(x, y) > 0.02 ? { x, y } : null;
  }

  private settled() {
    const { size } = this.front;
    if (this.shift) return this.comeBack();
    if (!this.onText) this.middle = clamp(0, (this.area.left + this.area.width / 2 - this.view.x) / (size.width * this.view.scale), 1);
    this.paint();
  }

  /** Puts everything in its place, on whole pixels of the screen: letters stay sharp. */
  private place() {
    const dots = window.devicePixelRatio || 1;
    const round = (value: number) => Math.round(value * dots) / dots;
    for (const sheet of this.sheets) {
      const offset = this.offsetOf(sheet);
      const shown = sheet.page > 0 && Math.abs(offset) < this.screen.width;
      sheet.cell.style.visibility = shown ? '' : 'hidden';
      if (!shown) continue;
      const { scale, x, y } = sheet.page === this.page ? this.view : this.rest(sheet);
      sheet.cell.style.transform = `translate3d(${round(offset)}px, 0, 0)`;
      sheet.leaf.style.transform = `translate(${round(x)}px, ${round(y)}px) scale(${scale})`;
    }
    if (this.enlarging.tool === 'glass') this.placeGlass(round);
  }

  /* Glass ----------------------------------------------------------------------------- */

  private cut() {
    const { glass } = this;
    const form = formOf(this.enlarging.shape, this.screen);
    glass.form = form;
    glass.element.dataset.shape = this.enlarging.shape;
    Object.assign(glass.element.style, {
      width: `${form.width}px`,
      height: `${form.height}px`,
      borderRadius: `${form.radius}px`,
    });
  }

  /** The glass and the pages under it only slide: nothing is drawn while it moves. */
  private placeGlass(round: (value: number) => number) {
    const { form, at, element: box } = this.glass;
    const { power } = this.enlarging;
    box.style.transform = `translate3d(${round(at.x - form.width / 2)}px, ${round(at.y - form.height / 2)}px, 0)`;
    for (const sheet of this.sheets) {
      const { under, page } = sheet;
      const offset = this.offsetOf(sheet);
      const shown = page > 0 && Math.abs(offset) < this.screen.width + form.width;
      under.style.visibility = shown ? '' : 'hidden';
      if (!shown) continue;
      const { scale, x, y } = page === this.page ? this.view : this.rest(sheet);
      const left = round(form.width / 2 + (offset + x - at.x) * power);
      const top = round(form.height / 2 + (y - at.y) * power);
      under.style.transform = `translate3d(${left}px, ${top}px, 0) scale(${scale * power})`;
      if (sheet.copyOf !== sheet.whole) this.copy(sheet);
      // One drawing is enough for the browser to move.
      if (sheet.copy) sheet.copy.canvas.style.visibility = this.lens?.page === page && contains(this.lens.box, seenPart(this.view, sheet.size, this.screen) ?? this.lens.box) ? 'hidden' : '';
    }
  }

  /** A canvas cannot be in two places: the glass has its own one, seen until the fine drawing comes. */
  private copy(sheet: Sheet) {
    const { whole, under } = sheet;
    sheet.copyOf = whole;
    discard(sheet.copy);
    sheet.copy = whole && { ...whole, canvas: duplicate(whole.canvas) };
    if (!sheet.copy) return;
    put(sheet.copy);
    under.prepend(sheet.copy.canvas);
  }

  /** The handle lags a little behind, like something that has a weight. */
  private swing(elapsed: number): boolean {
    const { glass } = this;
    const lean = Math.abs(glass.lean) < 0.1 ? 0 : glass.lean * Math.exp(-elapsed / 130);
    if (lean === glass.lean) return false;
    glass.lean = lean;
    glass.handle.style.transform = `rotate(${lean.toFixed(1)}deg)`;
    return true;
  }

  private carry(to: Point) {
    const { glass, screen } = this;
    const at = { x: clamp(0, to.x, screen.width), y: clamp(0, to.y, screen.height) };
    if (!calm()) glass.lean = clamp(-16, glass.lean + (glass.at.x - at.x) * 0.35, 16);
    glass.at = at;
    this.wake();
  }

  /** The glass goes to the place that was touched. */
  private fetch(to: Point) {
    const from = this.glass.at;
    const step = (share: number) => {
      this.glass.at = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
    };
    this.coming = { start: performance.now(), time: calm() ? 0 : COME, step };
    this.wake();
  }

  /** Near the edge of the screen, the glass takes the page along when there is more of it. */
  private follow(elapsed: number) {
    const { area, view } = this;
    const { x, y } = this.glass.at;
    const zone = 70;
    const push = (at: number, from: number, room: number) =>
      at < from + zone ? Math.min((from + zone - at) / zone, 1) : at > from + room - zone ? -Math.min((at - from - room + zone) / zone, 1) : 0;
    const step = elapsed * 0.5;
    const to = inside(
      { ...view, x: view.x + push(x, area.left, area.width) * step, y: view.y + push(y, area.top, area.height) * step },
      this.front.size,
      area,
    );
    if (Math.abs(to.x - view.x) + Math.abs(to.y - view.y) > 0.05) this.view = to;
  }

  /* Fingers, mouse and wheel ------------------------------------------------------------ */

  private pointOf({ clientX, clientY }: { clientX: number; clientY: number }): Point {
    const { left, top } = this.root.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  }

  private pair(): { spread: number; middle: Point } {
    const [a, b] = [...this.fingers.values()] as [Point, Point];
    return { spread: Math.max(apart(a, b), 10), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  private down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.fingers.size >= 2) return;
    const at = this.pointOf(event);
    this.root.setPointerCapture(event.pointerId);
    this.fingers.set(event.pointerId, at);
    this.halt();
    this.coming = null;
    const { glass } = this;
    const held = this.enlarging.tool === 'glass' && (event.target as Element).closest('.glass') !== null;
    if (this.fingers.size === 2) {
      this.gesture = { kind: 'pinch', from: this.view, ...this.pair() };
      this.forgetTap();
    } else if (held) {
      this.gesture = { kind: 'glass', hold: { x: glass.at.x - at.x, y: glass.at.y - at.y } };
    } else {
      this.gesture = { kind: 'press', start: at, at: event.timeStamp };
    }
    glass.element.classList.toggle('held', this.gesture.kind === 'glass');
  };

  private move = (event: PointerEvent) => {
    const at = this.pointOf(event);
    if (!this.fingers.has(event.pointerId)) {
      // The glass is at the end of the mouse, without any button.
      if (event.pointerType === 'mouse' && this.enlarging.tool === 'glass' && this.fingers.size === 0) {
        this.coming = null;
        this.carry(at);
      }
      return;
    }
    this.fingers.set(event.pointerId, at);
    if (this.gesture?.kind === 'press' && apart(at, this.gesture.start) > SLOP) this.begin(this.gesture.start, at, event.timeStamp);
    const { gesture } = this;
    if (gesture?.kind === 'pinch') this.pinch(gesture);
    else if (gesture?.kind === 'glass') this.carry({ x: at.x + gesture.hold.x, y: at.y + gesture.hold.y });
    else if (gesture?.kind === 'drag') {
      this.drag(gesture.axis === 'y' ? 0 : at.x - gesture.last.x, gesture.axis === 'x' ? 0 : at.y - gesture.last.y);
      gesture.last = at;
      gesture.trail.push({ ...at, at: event.timeStamp });
      if (gesture.trail.length > 8) gesture.trail.shift();
    }
  };

  /** The finger has moved: what it does depends on where it goes. */
  private begin(start: Point, at: Point, now: number) {
    const { size } = this.front;
    const { scale, x } = this.view;
    const [dx, dy] = [at.x - start.x, at.y - start.y];
    const taller = size.height * scale > this.area.height + 1;
    const wider = size.width * scale > this.area.width + 1;
    // Nothing to scroll: the finger leads the glass from wherever it is, without covering it.
    if (this.enlarging.tool === 'glass' && !taller && Math.abs(dy) > Math.abs(dx)) {
      this.gesture = { kind: 'glass', hold: { x: this.glass.at.x - at.x, y: this.glass.at.y - at.y } };
      this.glass.element.classList.add('held');
      return;
    }
    const axis = !wider && !taller ? 'x' : Math.abs(dy) > 1.7 * Math.abs(dx) ? 'y' : Math.abs(dx) > 1.7 * Math.abs(dy) ? 'x' : null;
    const slack = Math.abs(inside({ scale, x: x + Math.sign(dx) * 1e6, y: 0 }, size, this.area).x - x);
    // From where the finger is now: the page does not jump to catch up with it.
    this.gesture = { kind: 'drag', axis, slack, last: at, trail: [{ ...at, at: now }] };
  }

  /** The page first; what it cannot do any more moves the strip of pages. */
  private drag(dx: number, dy: number) {
    const { size } = this.front;
    let left = dx;
    if (this.shift && this.shift * dx < 0) {
      const back = Math.sign(dx) * Math.min(Math.abs(dx), Math.abs(this.shift));
      this.shift += back;
      left -= back;
    }
    const wanted = { ...this.view, x: this.view.x + left, y: this.view.y + dy };
    this.view = inside(wanted, size, this.area);
    const over = wanted.x - this.view.x;
    // At both ends of the book the page resists.
    if (Math.abs(over) > 0.01) this.shift += over * (this.exists(this.page + this.towards(over)) ? 1 : 0.25);
    this.wake();
  }

  /** The page that comes when the strip goes this way. */
  private towards = (moved: number): 1 | -1 => (moved < 0 === (this.side === 1) ? 1 : -1);

  private pinch({ from, spread, middle }: Gesture & { kind: 'pinch' }) {
    const now = this.pair();
    const home = homeScale(this.front.size, this.area);
    const wanted = (from.scale * now.spread) / spread;
    // It gives way a little beyond its limits, then comes back.
    const least = home * farthest(this.front.size, this.area);
    const scale = wanted < least ? least * (wanted / least) ** 0.4 : Math.min(wanted, home * CLOSEST * 1.15);
    const view = zoomAt(from, scale, middle);
    this.view = { ...view, x: view.x + now.middle.x - middle.x, y: view.y + now.middle.y - middle.y };
    this.on.zoom(scale / home);
    this.wake();
  }

  private up = (event: PointerEvent) => this.release(event, false);
  private cancel = (event: PointerEvent) => this.release(event, true);

  private release(event: PointerEvent, cancelled: boolean) {
    if (!this.fingers.delete(event.pointerId)) return;
    const { gesture } = this;
    this.glass.element.classList.remove('held');
    if (this.fingers.size === 1 && gesture?.kind === 'pinch') {
      // The other finger goes on, from where it is.
      const [at] = [...this.fingers.values()] as [Point];
      this.stopPinch(false);
      this.gesture = { kind: 'drag', axis: null, slack: Infinity, last: at, trail: [{ ...at, at: event.timeStamp }] };
      return;
    }
    this.gesture = null;
    if (gesture?.kind === 'pinch') this.stopPinch(true);
    else if (gesture?.kind === 'drag' && !cancelled) this.leave(gesture, event.timeStamp);
    else if (gesture?.kind === 'press' && !cancelled && event.timeStamp - gesture.at < 600) this.tap(gesture.start, event.pointerType === 'mouse');
    this.wake();
  }

  /** The page keeps its new size, within its limits. */
  private stopPinch(softly: boolean) {
    const { size } = this.front;
    const home = homeScale(size, this.area);
    let zoom = clamp(farthest(size, this.area), this.view.scale / home, CLOSEST);
    if (Math.abs(zoom - 1) < 0.05) zoom = 1;
    this.onText = false;
    const middle = { x: this.area.left + this.area.width / 2, y: this.area.top + this.area.height / 2 };
    const to = inside(zoomAt(this.view, home * zoom, middle), size, this.area);
    if (softly) return this.grow(to, zoom);
    this.view = to;
    this.zoom = zoom;
    this.on.zoom(zoom);
    this.wake();
  }

  /** The finger leaves the page: it turns, goes on by itself, or stays. */
  private leave({ trail, slack }: Gesture & { kind: 'drag' }, now: number) {
    const recent = trail.filter(({ at }) => now - at < 100);
    const [first, last] = [recent[0], recent[recent.length - 1]];
    const time = first && last ? last.at - first.at : 0;
    const speed = time > 8 ? { x: (last!.x - first!.x) / time, y: (last!.y - first!.y) / time } : { x: 0, y: 0 };
    if (this.shift) {
      const step = this.towards(this.shift);
      // A page that was still sliding under the finger does not turn by accident.
      const turns = slack < 60 ? turnsPage(this.shift, speed.x, this.screen.width) : Math.abs(this.shift) > this.screen.width * 0.3;
      if (turns && this.exists(this.page + step)) this.slide(step);
      else this.comeBack();
    } else if (Math.hypot(speed.x, speed.y) > 0.2 && !calm()) {
      this.speed = speed;
    }
  }

  private forgetTap() {
    window.clearTimeout(this.tapped?.timer);
    this.tapped = null;
  }

  private tap(at: Point, mouse: boolean) {
    const { width } = this.screen;
    const { size } = this.front;
    const { scale, x, y } = this.view;
    const onPage = at.x > x && at.x < x + size.width * scale && at.y > y && at.y < y + size.height * scale;
    if (this.enlarging.tool === 'glass') return onPage ? this.fetch(at) : this.on.tap();
    const whole = size.width * scale <= this.area.width + 1;
    const side = at.x < width * EDGE ? -1 : at.x > width * (1 - EDGE) ? 1 : 0;
    if (whole && side && this.turn((side * this.side) as 1 | -1)) return this.forgetTap();
    const before = this.tapped;
    this.forgetTap();
    const now = performance.now();
    const twice = before !== null && now - before.at < DOUBLE && apart(before.point, at) < 40;
    if (mouse) {
      // One click is enough with a mouse, and a double click counts for one.
      this.tapped = { at: now, point: at, timer: 0 };
      if (onPage && !twice) this.look(at);
    } else if (!twice) {
      this.tapped = { at: now, point: at, timer: window.setTimeout(() => this.on.tap(), DOUBLE) };
    } else if (onPage) {
      this.look(at);
    }
  }

  /** The text under the finger takes the width of the screen; once more, the page is whole again. */
  private look(at: Point) {
    const sheet = this.front;
    const { size } = sheet;
    const { area, view } = this;
    if (this.zoom > 1.04) return this.zoomTo(1, at);
    const home = homeScale(size, area);
    const place = { x: (at.x - view.x) / (size.width * view.scale), y: (at.y - view.y) / (size.height * view.scale) };
    const text = this.textOf(sheet, place);
    const zoom = text ? area.width / ((text.right - text.left) * size.width * 1.05) / home : 0;
    if (!text || zoom < 1.1 || zoom > 4) return this.zoomTo(2, at);
    this.halt();
    this.onText = true;
    this.middle = (text.left + text.right) / 2;
    for (const other of this.sheets) other.middle = other === sheet ? this.middle : null;
    const x = area.left + area.width / 2 - this.middle * size.width * home * zoom;
    this.grow(inside({ ...zoomAt(view, home * zoom, at), x }, size, area), zoom);
  }

  /** Looks for the edges of the text around a point of the page, on a small picture. */
  private textOf({ whole, size }: Sheet, at: Point) {
    if (!whole) return null;
    const canvas = document.createElement('canvas');
    canvas.width = SMALL;
    canvas.height = Math.round((SMALL * size.height) / size.width);
    const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(whole.canvas, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const grey = new Uint8Array(canvas.width * canvas.height);
    for (let i = 0; i < grey.length; i += 1) grey[i] = (data[i * 4]! * 3 + data[i * 4 + 1]! * 6 + data[i * 4 + 2]!) / 10;
    return columnAt(grey, canvas, at);
  }

  private menu = (event: Event) => event.preventDefault();

  private wheel = (event: WheelEvent) => {
    event.preventDefault();
    if (this.fingers.size > 0) return;
    const line = event.deltaMode === 1 ? 24 : 1;
    const [dx, dy] = [event.deltaX * line, event.deltaY * line];
    if (event.ctrlKey) {
      this.halt();
      const { size } = this.front;
      const home = homeScale(size, this.area);
      const zoom = clamp(farthest(size, this.area), (this.view.scale / home) * Math.exp(-dy * 0.008), CLOSEST);
      this.onText = false;
      this.view = inside(zoomAt(this.view, home * zoom, this.pointOf(event)), size, this.area);
      this.zoom = zoom;
      this.on.zoom(zoom);
      return this.wake();
    }
    const now = performance.now();
    const quiet = now - this.wheeled > 260;
    if (!this.turning) {
      const to = inside({ ...this.view, x: this.view.x - dx, y: this.view.y - dy }, this.front.size, this.area);
      if (Math.abs(to.x - this.view.x) + Math.abs(to.y - this.view.y) > 0.5) {
        this.motion = null;
        this.view = to;
        this.wheeled = now;
        return this.wake();
      }
    }
    // At the end of the page, the next one: once for each push, however long it lasts.
    this.wheeled = now;
    const push = Math.abs(dy) >= Math.abs(dx) ? dy : dx * this.side;
    if (quiet && Math.abs(push) > 3) this.turn(push > 0 ? 1 : -1);
  };

  /* Drawing ----------------------------------------------------------------------------------- */

  /** Draws what is missing once nothing has moved for a while. */
  private later(time: number) {
    window.clearTimeout(this.waiting);
    this.waiting = window.setTimeout(() => this.paint(), time);
  }

  private get still(): boolean {
    const kind = this.gesture?.kind;
    return !this.motion && !this.speed && kind !== 'drag' && kind !== 'pinch' && performance.now() - this.movedAt >= REST * 0.8;
  }

  /** The most useful drawing that is missing: what is in front, then what is about to come. */
  private wanted(): Job | null {
    const goal = this.page + this.turning;
    const front = this.sheets.find(({ page }) => page === goal);
    const dots = window.devicePixelRatio || 1;
    const all = ({ size }: Sheet): Box => ({ left: 0, top: 0, ...size });
    const most = (scale: number, { width, height }: Size) => Math.min(scale, Math.sqrt(LARGEST / (width * height)), 8000 / Math.max(width, height));
    const lacking = (sheet: Sheet): Job | null => {
      if (!this.sizes.has(sheet.page)) return null;
      const scale = most(homeScale(sheet.size, this.area) * dots, sheet.size);
      return sheet.whole && sheet.whole.scale > scale * 0.7 ? null : { kind: 'whole', sheet, page: sheet.page, scale, box: all(sheet) };
    };
    if (!front || !this.sizes.has(goal)) return null;
    const first = lacking(front);
    if (first && !this.failed.has(nameOf(first))) return first;
    if (!this.still) return null;

    const seen = seenPart(this.view, front.size, this.screen);
    if (seen && front.whole && front.page === this.page) {
      const scale = most(this.view.scale * dots, seen);
      // On a dense screen, a drawing that is a little too large is as good.
      const same = (picture: Picture, room: number) => picture.scale > scale * 0.99 && picture.scale < scale * room;
      const crisp = same(front.whole, dots < 2 ? 1.005 : 1.4) || (front.sharp && same(front.sharp, 1.01) && contains(front.sharp.box, seen));
      if (!crisp) return { kind: 'sharp', sheet: front, page: front.page, scale, box: seen };
      if (this.enlarging.tool === 'glass') {
        const fine = most(this.view.scale * dots * this.enlarging.power, seen);
        const { lens } = this;
        const ready = lens && lens.page === front.page && lens.scale > fine * 0.98 && contains(lens.box, seen);
        if (!ready) return { kind: 'lens', sheet: front, page: front.page, scale: fine, box: seen };
      }
    }
    // The next pages wait until the finger has left the glass: it must not stop on the way.
    if (this.gesture?.kind === 'glass') return null;
    const near = [this.page + 1, this.page - 1].map((page) => this.sheets.find((sheet) => sheet.page === page));
    for (const sheet of near) {
      const job = sheet && lacking(sheet);
      if (job && !this.failed.has(nameOf(job))) return job;
    }
    return null;
  }

  private paint() {
    const wait = this.passing - performance.now();
    if (wait > 0) return this.later(wait);
    const job = this.wanted();
    const now = this.running;
    if (now) {
      const { kind, page, sheet } = now.job;
      const goal = this.page + this.turning;
      const useful = kind === 'whole' ? sheet.page === page : job !== null && nameOf(job) === nameOf(now.job);
      // What the reader looks at does not wait for the next page.
      const waits = job?.page === goal && page !== goal;
      if (useful && !waits) return;
      now.control.abort();
      this.running = null;
    }
    if (job && !this.failed.has(nameOf(job))) void this.draw(job);
    else if (!this.still && !this.frame) this.later(REST);
  }

  private async draw(job: Job) {
    const { sheet, page, scale, box, kind } = job;
    const control = new AbortController();
    const mine = { job, control };
    this.running = mine;
    // PDF.js draws little by little: the drawing is shown once it is whole.
    const aside = document.createElement('canvas');
    aside.width = Math.max(Math.round(box.width * scale), 1);
    aside.height = Math.max(Math.round(box.height * scale), 1);
    try {
      await this.viewer.paint(page, aside, { scale, left: box.left, top: box.top }, control.signal);
      if (!control.signal.aborted && sheet.page === page) this.show(job, aside);
      if (kind === 'whole' && page !== this.page) this.viewer.forget(page);
    } catch (error) {
      if (!control.signal.aborted) {
        console.error(error);
        this.failed.add(nameOf(job));
      }
    } finally {
      aside.width = 0;
      if (this.running === mine) {
        this.running = null;
        this.paint();
      }
    }
  }

  private show({ kind, sheet, page, scale, box }: Job, aside: HTMLCanvasElement) {
    const canvas = duplicate(aside);
    const picture: Picture = { canvas, box, scale };
    put(picture);
    if (kind === 'lens') {
      discard(this.lens);
      this.lens = { ...picture, page };
      sheet.under.append(canvas);
    } else {
      // The page as a whole stays under the part that is drawn again.
      if (kind === 'whole') sheet.label.after(canvas);
      else sheet.leaf.append(canvas);
      discard(sheet[kind]);
      sheet[kind] = picture;
      if (kind === 'whole') sheet.middle = null;
    }
    this.wake();
  }
}

function duplicate(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext('2d', { alpha: false })!.drawImage(source, 0, 0);
  return canvas;
}

/** Gives a drawing its place on the page. */
function put({ canvas, box, scale }: Picture) {
  Object.assign(canvas.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${canvas.width / scale}px`,
    height: `${canvas.height / scale}px`,
  });
}

const nameOf = ({ kind, page, scale, box }: Job) =>
  [kind, page, scale.toFixed(3), box.left.toFixed(1), box.top.toFixed(1), box.width.toFixed(1), box.height.toFixed(1)].join();
