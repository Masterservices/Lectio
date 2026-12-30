import type { ReadingEngine } from '@/core/engine';
import { distanceAt, ease, lengthOf, tracePath, waveAt, type LineMap } from '@/core/trace';

import { phraseLine } from './textRects';
import { calm } from './useEngine';

/** Time to come back to the start of the next phrase, at most a third of its time. */
const TURN = 260;

/** Where a phrase stands once it has come to the middle: its scale, then its place. */
interface Frame {
  scale: number;
  x: number;
  y: number;
}

/**
 * Guides the eye under the phrase in the middle of the river: the point slides along it, leaves
 * its wave, and comes back while the next phrase takes its place. Its height does not change.
 */
export class RiverGuide {
  private readonly engine: ReadingEngine;
  private readonly river: HTMLElement;
  private readonly point: HTMLElement;
  private readonly unsubscribe: () => void;
  private line: LineMap | null = null;
  private frameOf: Frame = { scale: 1, x: 0, y: 0 };
  private trace: SVGSVGElement | null = null;
  /** Width of the phrase, before any scaling. */
  private width = 0;
  private unit = -1;
  private jumps = -1;
  private turn = 0;
  private share = 0;
  private at: { x: number; y: number } | null = null;
  private glide: { x: number; y: number; start: number; time: number } | null = null;
  private frame = 0;

  constructor(engine: ReadingEngine, river: HTMLElement, point: HTMLElement) {
    this.engine = engine;
    this.river = river;
    this.point = point;
    this.unsubscribe = engine.subscribe(this.wake);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.unsubscribe();
  }

  /** Another phrase is in the middle, or the letters have changed. */
  layout() {
    const { engine, river } = this;
    const row = river.querySelector<HTMLElement>(`[data-row="${engine.unit}"]`);
    const text = row?.querySelector<HTMLElement>('.hand-word > span');
    if (!row || !text) return;
    const now = performance.now();
    const moved = this.unit !== engine.unit;
    // The phrase was read to its end: its wave stays whole while it goes away.
    if (moved && this.line && engine.jumps === this.jumps && engine.unit === this.unit + 1) this.reveal(lengthOf(this.line));
    if (engine.jumps !== this.jumps || moved) this.share = 0;
    this.unit = engine.unit;
    this.jumps = engine.jumps;

    const { a: scale, e: left } = new DOMMatrix(text.style.transform);
    // The text shrinks around 58 % of its height, as its style says.
    const pin = text.offsetHeight * 0.58;
    this.frameOf = { scale, x: left, y: row.offsetTop + pin * (1 - scale) };
    this.line = phraseLine(text, engine, engine.unit);
    this.trace = row.querySelector<SVGSVGElement>('.trace');
    if (this.trace && this.line) this.underline(this.trace, this.line, text);
    const time = engine.unitDuration(engine.unit);
    const turn = moved && engine.playing ? Math.min(TURN, time * 0.34) : 0;
    if (moved || !engine.playing) this.turn = turn / time;
    if (moved && this.at && !calm()) this.glide = { ...this.at, start: now, time: turn || TURN };
    this.draw(now);
    this.wake();
  }

  private underline(trace: SVGSVGElement, line: LineMap, text: HTMLElement) {
    const [width, height] = [text.offsetWidth, text.offsetHeight];
    this.width = width;
    trace.setAttribute('viewBox', `0 0 ${width} ${height}`);
    Object.assign(trace.style, { width: `${width}px`, height: `${height}px`, transform: text.style.transform });
    trace.firstElementChild!.setAttribute('d', tracePath(line));
    this.reveal(0);
  }

  /** Shows the wave up to a distance from the start of the phrase. */
  private reveal(distance: number) {
    const { line, trace, width } = this;
    if (!line || !trace) return;
    const x = line.start + line.side * distance;
    const hidden = distance <= 0 ? width + 9 : Math.max(line.side === 1 ? width - x - 3 : x - 3, -4);
    // The wave goes lower than the box of the letters.
    trace.style.clipPath = line.side === 1 ? `inset(0 ${hidden.toFixed(1)}px -1em -4px)` : `inset(0 -4px -1em ${hidden.toFixed(1)}px)`;
  }

  private wake = () => {
    if (!this.frame) this.frame = requestAnimationFrame(this.loop);
  };

  private loop = (now: number) => {
    this.frame = 0;
    if (this.draw(now)) this.wake();
  };

  private draw(now: number): boolean {
    const { engine, line } = this;
    // The phrase has just changed: React is about to draw the next one.
    if (!line || engine.unit !== this.unit) return engine.playing;
    if (engine.playing) {
      const start = engine.cumulative[engine.units.start[this.unit]!]!;
      const end = engine.cumulative[engine.units.start[this.unit + 1]!]!;
      this.share = (engine.weightAt(engine.place(now)) - start) / (end - start);
    }
    const along = engine.halt === 'end' ? lengthOf(line) : distanceAt(line, this.share, this.turn);
    const { scale, x: left, y: top } = this.frameOf;
    let x = left + (line.start + line.side * along) * scale;
    let y = top + (line.base + (this.trace ? waveAt(line, along) : 0)) * scale;
    let faint = 0;
    if (this.glide) {
      const share = ease((now - this.glide.start) / this.glide.time);
      x = this.glide.x + (x - this.glide.x) * share;
      y = this.glide.y + (y - this.glide.y) * share;
      faint = Math.sin(Math.PI * share);
      if (share >= 1) this.glide = null;
    }
    this.at = { x, y };
    this.point.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
    // The next phrase goes through it on its way up.
    this.point.style.opacity = (1 - faint * 0.7).toFixed(2);
    this.reveal(along);
    return engine.playing || this.glide !== null;
  }
}
