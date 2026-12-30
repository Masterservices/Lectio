import type { ReadingEngine } from '@/core/engine';
import { Finger } from '@/core/finger';
import { isWholeBlock } from '@/core/tokenize';
import { distanceAt, ease, lengthOf, type LineMap, waveAt } from '@/core/trace';

import { Ink } from './Ink';
import { Light } from './Light';
import { LineGlass } from './LineGlass';
import { lineOfWord, wordAtPoint, wordLines } from './textRects';
import { calm } from './useEngine';

export interface GuideLook {
  /** What follows the reading: the point alone, the phrase lit up as well, a highlighter, or a glass. */
  guide: 'point' | 'phrase' | 'marker' | 'lens';
  /** How much the glass enlarges. */
  lens: number;
  /** Draw the orange point. */
  point: boolean;
  /** The point rides a wave and leaves it under the words. */
  trail: boolean;
  /** Lines read before the text moves up. */
  rise: 1 | 3;
  /** Only the lines around the current one stay bright. */
  spotlight: boolean;
  /** Distance between two lines of plain text, in pixels. */
  pitch: number;
  /** Changes with everything else that moves the letters: size of the window, fonts, bold starts. */
  letters: string;
}

/**
 * Height of the line being read, as a share of the page on the screen. The text comes to this
 * height, so the eye never has to go down.
 */
const EYE = 0.36;
/** Time to come back to the start of a line. It is taken from the time of the line. */
const TURN = 240;
/** Time to bring up three lines, or a line that was further away. */
const CLIMB = 420;
/** Height of the veils of the spotlight. */
const VEIL = 4000;

const centre = (line: LineMap) => (line.top + line.bottom) / 2;
const mix = (a: number, b: number, share: number) => a + (b - a) * share;

/** What the spotlight leaves bright. */
interface Opening {
  top: number;
  bottom: number;
}

interface Parts {
  /** The box that scrolls, then the text inside it. */
  view: HTMLElement;
  page: HTMLElement;
  /** Layers under and over the letters. */
  under: HTMLElement;
  over: HTMLElement;
}

/**
 * Guides the eye along a page. It draws from the clock of the engine, frame by frame, outside
 * React: the point slides under the words, and while it comes back to the start of the line, the
 * text moves up by the same height. On the screen the point only moves sideways.
 */
export class PageGuide {
  private readonly engine: ReadingEngine;
  private readonly parts: Parts;
  private readonly finger: Finger;
  private readonly ink = new Ink();
  private readonly light: Light;
  private readonly glass: LineGlass;
  private readonly point = document.createElement('span');
  private readonly veils = [document.createElement('span'), document.createElement('span')] as const;
  private readonly unsubscribe: () => void;

  private look: GuideLook | null = null;
  /** Lines already measured, by word. */
  private readonly lines = new Map<number, LineMap>();
  private line: LineMap | null = null;
  /** Lines finished since the text last moved up. */
  private count = 0;
  /** Share of the time of the line used to come back to its start. */
  private turn = 0;
  private along = 0;
  private x = 0;
  private y = 0;
  /** Movement of the point that is not reading: back to the start of a line, or to another place. */
  private glide: { x: number; y: number; start: number; time: number; back: boolean } | null = null;
  private climb: { from: number; to: number; before: Opening; after: Opening; start: number; time: number } | null = null;
  private opening: Opening = { top: 0, bottom: 0 };
  /** Last known scroll, before React changed the page. */
  private top = 0;
  /** Phrase lit up. */
  private unit = -1;

  /** Where the guide was when the reading stopped. */
  private rest: number | null = null;
  private jumps = -1;
  private playing = false;
  private frame = 0;
  private press: { id: number; x: number; y: number; sliding: boolean } | null = null;

  constructor(engine: ReadingEngine, parts: Parts) {
    this.engine = engine;
    this.parts = parts;
    this.light = new Light(parts.under);
    this.glass = new LineGlass(parts.page);
    this.finger = new Finger(
      { lineOf: this.lineAt, word: () => engine.word, seen: this.seen },
      {
        onJump: (word) => engine.seek(word, performance.now()),
        onRead: (word) => engine.follow(word, performance.now()),
      },
    );
    this.point.className = 'guide-point';
    for (const veil of this.veils) veil.className = 'veil';
    parts.over.append(this.ink.layer);
    this.unsubscribe = engine.subscribe(this.wake);
    const { view } = parts;
    view.addEventListener('scroll', this.scrolled, { passive: true });
    view.addEventListener('wheel', this.letGo, { passive: true });
    view.addEventListener('pointerdown', this.land);
    view.addEventListener('pointermove', this.slide);
    view.addEventListener('pointerup', this.lift);
    view.addEventListener('pointercancel', this.lift);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.unsubscribe();
    const { view, over } = this.parts;
    view.removeEventListener('scroll', this.scrolled);
    view.removeEventListener('wheel', this.letGo);
    view.removeEventListener('pointerdown', this.land);
    view.removeEventListener('pointermove', this.slide);
    view.removeEventListener('pointerup', this.lift);
    view.removeEventListener('pointercancel', this.lift);
    this.light.putOut();
    over.replaceChildren();
  }

  /** The look or the text of the page has changed: measures the lines again and keeps the place on the screen. */
  layout(look: GuideLook) {
    const { view, page } = this.parts;
    const before = this.look;
    const fresh = before === null || (Object.keys(look) as (keyof GuideLook)[]).some((key) => look[key] !== before[key]);
    if (fresh) this.dress(look);
    const height = view.clientHeight;
    if (!height) return;
    // The first line of the book, and the last one, can come to the height of the eye too.
    const above = height * EYE - look.pitch * (look.rise === 3 ? 1.5 : 0.5);
    page.style.paddingTop = `${Math.round(Math.max(above, 10))}px`;
    page.style.paddingBottom = `${Math.round(height * (1 - EYE))}px`;

    if (look.guide === 'lens') this.glass.measure(look.lens);
    const was = this.line;
    this.lines.clear();
    const now = performance.now();
    const word = Math.floor(this.target(now));
    const line = this.lineAt(word);
    if (!line) return;
    this.line = line;
    if (look.guide === 'lens') this.hold(line);
    if (was && !fresh && was.from === line.from) return this.shift(line.top - was.top, word);

    this.climb = null;
    this.glide = null;
    this.turn = 0;
    this.count = 0;
    this.opening = this.openingAt(line);
    const place = was ? centre(was) - this.top : 0;
    const keep = !this.engine.playing && place > height * 0.06 && place < height * 0.92;
    this.scrollTo(keep ? centre(line) - place : this.eyeTop(line));
    this.ink.redraw(word, this.lineAt);
    this.putOut();
    this.along = this.alongAt(line, this.target(now));
    this.jumps = this.engine.jumps;
    this.draw(now);
    this.wake();
  }

  private dress(look: GuideLook) {
    const { over } = this.parts;
    this.look = look;
    this.ink.take(look.guide === 'marker' ? 'fluo' : look.trail ? 'wave' : null);
    over.replaceChildren(this.ink.layer, ...(look.spotlight ? this.veils : []), ...(look.guide === 'lens' ? [this.glass.element] : []), ...(look.point ? [this.point] : []));
  }

  /** Paragraphs were added or removed above the line: everything moves with it, and nothing on the screen. */
  private shift(by: number, word: number) {
    if (!by) return;
    this.scrollTo(this.top + by);
    if (this.climb) {
      this.climb.from += by;
      this.climb.to += by;
      for (const opening of [this.climb.before, this.climb.after]) {
        opening.top += by;
        opening.bottom += by;
      }
    }
    if (this.glide) this.glide.y += by;
    this.y += by;
    this.opening = { top: this.opening.top + by, bottom: this.opening.bottom + by };
    this.ink.redraw(word, this.lineAt);
    this.putOut();
    this.draw(performance.now());
  }

  private hold(line: LineMap) {
    const { model } = this.engine;
    const block = model.block[line.from]!;
    this.glass.hold(line, block, isWholeBlock(model.blocks[block]!));
  }

  /** The light is drawn again on the lines as they are now. */
  private putOut() {
    this.light.putOut();
    this.unit = -1;
  }

  private lineAt = (word: number): LineMap | null => {
    const known = this.lines.get(word);
    if (known) return known;
    const line = lineOfWord(this.parts.page, this.engine, word);
    if (line) for (let at = line.from; at < line.to; at += 1) this.lines.set(at, line);
    return line;
  };

  private wake = () => {
    if (!this.frame) this.frame = requestAnimationFrame(this.loop);
  };

  private loop = (now: number) => {
    this.frame = 0;
    if (this.look && this.draw(now)) this.wake();
  };

  private scrolled = () => {
    this.top = this.parts.view.scrollTop;
  };

  private scrollTo(top: number) {
    this.top = top;
    this.parts.view.scrollTop = top;
  }

  /** The reader scrolls by hand: the text is theirs until the next line. */
  private letGo = () => {
    this.climb = null;
    this.finger.leave();
  };

  private seen = (line: LineMap) => line.bottom > this.top && line.top < this.top + this.parts.view.clientHeight;

  /** Place of the guide: a word, and the share of it already passed. */
  private target(now: number): number {
    const { engine } = this;
    // When the reading stops by itself, at a table for instance, the guide goes there.
    if (engine.led || engine.jumps !== this.jumps || engine.halt === 'whole' || engine.halt === 'break') this.rest = null;
    if (!engine.playing) return this.rest ?? engine.word;
    this.rest = engine.place(now);
    return this.rest;
  }

  private alongAt(line: LineMap, place: number): number {
    const { engine, finger, turn } = this;
    if (engine.finished) return lengthOf(line);
    if (engine.led && finger.line?.from === line.from) return finger.reach;
    const start = engine.weightAt(line.from);
    const share = (engine.weightAt(place) - start) / (engine.weightAt(line.to) - start || 1);
    return distanceAt(line, share, turn);
  }

  /** Scroll that puts a line at the height of the eye. */
  private eyeTop(line: LineMap): number {
    const { pitch, rise } = this.look!;
    // A tall table is shown from its top.
    const middle = Math.min(centre(line), line.top + pitch * 1.5);
    return Math.max(middle - this.parts.view.clientHeight * EYE + (rise === 3 ? pitch : 0), 0);
  }

  /** The line with its neighbours, or the three lines to read before the text moves. */
  private openingAt(line: LineMap): Opening {
    const { rise, spotlight, pitch } = this.look!;
    if (!spotlight) return this.opening;
    const next = this.lineAt(line.to) ?? line;
    const first = rise === 1 ? (this.lineAt(line.from - 1) ?? line) : line;
    const last = rise === 1 ? next : (this.lineAt(next.to) ?? next);
    return { top: first.top - pitch * 0.12, bottom: last.base + last.swing + 2 };
  }

  private draw(now: number): boolean {
    const { engine } = this;
    const look = this.look!;
    const place = this.target(now);
    const jumped = engine.jumps !== this.jumps;
    this.jumps = engine.jumps;
    const word = Math.floor(place);
    const before = this.line;
    const line = before && word >= before.from && word < before.to ? before : this.lineAt(word);
    if (!line) return false;
    this.line = line;
    if (look.guide === 'lens' && line !== before) this.hold(line);
    const starting = engine.playing && !this.playing;
    this.playing = engine.playing;
    if (line === before) {
      if (jumped) this.ink.restart(line, word);
    } else if (before && !jumped && line.from >= before.to) this.advance(before, line, now);
    else this.arrive(line, word, now);
    this.ink.follow(word);
    if (starting) {
      this.count = 0;
      this.rise(line, now, CLIMB);
    }

    const along = this.alongAt(line, place);
    // A step back is a movement too, never a jump.
    if (!this.glide && !engine.led && (jumped || along < this.along - 4)) {
      this.glideFrom(now, Math.min(TURN, 90 + Math.abs(along - this.along)), false);
    }
    this.along = along;

    let x = line.start + line.side * along;
    // On the rim of the glass, the point only goes sideways.
    const rim = look.guide === 'lens' ? this.glass.height / 2 : 0;
    let y = rim ? this.glass.middle + rim : line.base + (look.trail && look.guide !== 'marker' ? waveAt(line, along) : 0);
    let covered = along;
    let faint = 0;
    if (this.glide) {
      const { start, time, back } = this.glide;
      const share = ease((now - start) / time);
      x = mix(this.glide.x, x, share);
      y = mix(this.glide.y, y, share);
      covered = Math.max((x - line.start) * line.side, 0);
      if (back) {
        covered = Math.min(covered, along);
        faint = Math.sin(Math.PI * share);
      }
      if (share >= 1) this.glide = null;
    }
    this.x = x;
    this.y = y;
    if (this.climb) {
      const { from, to, before: above, after, start, time } = this.climb;
      const share = ease((now - start) / time);
      this.scrollTo(mix(from, to, share));
      this.opening = { top: mix(above.top, after.top, share), bottom: mix(above.bottom, after.bottom, share) };
      if (share >= 1) this.climb = null;
    }

    this.ink.reach(covered);
    if (rim) this.glass.move(x, y - rim);
    this.point.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
    // The pen is up while the point comes back.
    this.point.style.opacity = (1 - faint * 0.55).toFixed(2);
    this.veils[0].style.transform = `translateY(${(this.opening.top - VEIL).toFixed(1)}px)`;
    this.veils[1].style.transform = `translateY(${this.opening.bottom.toFixed(1)}px)`;
    if (look.guide === 'phrase' && engine.unit !== this.unit) {
      this.unit = engine.unit;
      this.light.show(wordLines(this.parts.page, engine.model, engine.word, engine.wordEnd));
    }
    return engine.playing || engine.led || this.glide !== null || this.climb !== null;
  }

  /** The reading goes on with the next line, or a few short ones at once on a slow device. */
  private advance(before: LineMap, line: LineMap, now: number) {
    const { engine, ink } = this;
    const { rise, pitch } = this.look!;
    ink.reach(lengthOf(before));
    for (let next = this.lineAt(before.to); next; next = this.lineAt(next.to)) {
      ink.begin(next);
      this.count += 1;
      if (next.from >= line.from) break;
      ink.reach(lengthOf(next));
    }
    const up = this.count >= rise;
    // The way back takes a little longer when the text has more to climb, after a paragraph for instance.
    const climb = up ? Math.abs(this.eyeTop(line) - this.top) : 0;
    let turn = Math.min(TURN + Math.max(climb - pitch, 0) * 1.5, CLIMB);
    this.turn = 0;
    if (engine.playing) {
      const time = this.timeOf(line);
      turn = Math.min(turn, time * 0.34);
      this.turn = turn / time;
    }
    this.glideFrom(now, turn, true);
    if (up) {
      this.count = 0;
      this.rise(line, now, climb > pitch * 2.5 ? Math.max(turn, CLIMB) : turn);
    }
  }

  /** The reading goes on somewhere else. */
  private arrive(line: LineMap, word: number, now: number) {
    const height = this.parts.view.clientHeight;
    const place = centre(line) - this.top;
    this.count = 0;
    this.turn = 0;
    this.ink.restart(line, word);
    this.glideFrom(now, TURN, true);
    // During a pause a line in view stays where it is, unless there would be no room for the finger.
    const { engine } = this;
    const lowest = this.look!.guide === 'marker' && !engine.led ? 0.55 : 0.92;
    const seen = place > height * 0.06 && place < height * lowest;
    this.rise(line, now, CLIMB, engine.playing || !seen ? this.eyeTop(line) : this.top);
  }

  private timeOf(line: LineMap): number {
    const { engine } = this;
    const time = engine.timeBetween(line.from, line.to);
    if (engine.model.blocks[engine.model.block[line.from]!]!.kind !== 'heading') return time;
    // A title stays longer than its few words would.
    const unit = engine.units.of[line.from]!;
    const whole = engine.timeBetween(engine.units.start[unit]!, engine.units.start[unit + 1]!);
    return (time * engine.unitDuration(unit)) / (whole || 1);
  }

  private glideFrom(now: number, time: number, back: boolean) {
    this.glide = calm() ? null : { x: this.x, y: this.y, start: now, time, back };
  }

  /** Brings a line to the height of the eye. */
  private rise(line: LineMap, now: number, time: number, to = this.eyeTop(line)) {
    const from = this.top;
    const after = this.openingAt(line);
    if (!calm() && Math.abs(to - from) < this.parts.view.clientHeight * 1.6) {
      this.climb = { from, to, before: this.opening, after, start: now, time };
      return;
    }
    // Too far to follow: the page changes at once.
    this.climb = null;
    this.glide = null;
    this.opening = after;
    this.scrollTo(to);
  }

  /* The finger ---------------------------------------------------------------- */

  private land = (event: PointerEvent) => {
    if (this.look?.guide !== 'marker' || event.button !== 0 || this.press) return;
    this.press = { id: event.pointerId, x: event.clientX, y: event.clientY, sliding: false };
  };

  private slide = (event: PointerEvent) => {
    const { press, engine } = this;
    if (!press || press.id !== event.pointerId) return;
    const { view, page } = this.parts;
    const { left } = page.getBoundingClientRect();
    if (!press.sliding) {
      const [dx, dy] = [Math.abs(event.clientX - press.x), Math.abs(event.clientY - press.y)];
      if (Math.hypot(dx, dy) < 10) return;
      // Up or down, the finger scrolls the page.
      if (dy > dx * 1.2) {
        this.press = null;
        return;
      }
      press.sliding = true;
      view.setPointerCapture(event.pointerId);
      engine.lead(performance.now());
      const word = wordAtPoint(page, engine.model, press.x, press.y);
      this.finger.press(press.x - left, press.y, word === null ? null : this.lineAt(word));
    }
    if (engine.led) this.finger.move(event.clientX - left, event.clientY);
    this.wake();
  };

  private lift = (event: PointerEvent) => {
    // The browser takes the movement over: the page scrolls.
    if (event.type === 'pointercancel') this.letGo();
    const { press } = this;
    if (!press || press.id !== event.pointerId) return;
    this.press = null;
    if (!press.sliding) return;
    this.finger.release();
    this.engine.release(performance.now());
    this.wake();
  };
}
