import { lengthOf, wordsPassed, type LineMap } from './trace';

/** What the finger needs to know of the page. */
export interface FingerPage {
  /** The line that holds a word, or null past the end of the text. */
  lineOf: (word: number) => LineMap | null;
  /** Place of the next word to read. */
  word: () => number;
  /** Whether a line is on the screen. */
  seen: (line: LineMap) => boolean;
}

export interface FingerEvents {
  /** The finger starts somewhere else than where the reading stopped. */
  onJump: (word: number) => void;
  /** The words before this one have been read. */
  onRead: (word: number) => void;
}

/** A movement shorter than this may be a tremor. */
const START = 8;
const RETURN = 14;

/**
 * Reading with a finger: it slides under a line, comes back, and slides under the next one. Only
 * its sideways movement counts, because it hides what it touches: it can stay a line or two below
 * the words, or at the bottom of the screen like a thumb. To start somewhere else, touch a word.
 */
export class Finger {
  /** The line to read, or null at the end of the text. */
  line: LineMap | null = null;
  /** How far the current line has been read. */
  reach = 0;
  /** The finger is on its way back to the start of the line. */
  private turning = true;
  /** Furthest point since the last line was done, then the furthest point of the way back. */
  private peak = 0;
  private back = 0;
  private fresh = true;
  private height = 0;
  /** Height where the finger last landed, unless the text was moved by hand since. */
  private landed: number | null = null;
  private readonly page: FingerPage;
  private readonly events: FingerEvents;

  constructor(page: FingerPage, events: FingerEvents) {
    this.page = page;
    this.events = events;
  }

  private along(x: number): number {
    return this.line ? (x - this.line.start) * this.line.side : 0;
  }

  /** The finger lands. `touched` is the line right under it, `y` its height on the screen. */
  press(x: number, y: number, touched: LineMap | null) {
    const active = this.page.lineOf(this.page.word());
    if (!active) return;
    this.take(active);
    this.reach = this.readOn(active);
    // A finger that lands where it did before goes on, whatever has come under it since.
    const steady = this.landed !== null && Math.abs(y - this.landed) < (active.bottom - active.top) * 1.2;
    this.landed = y;
    // Above the line to read, the reader goes back. And a line out of sight is not the one they read.
    const back = touched !== null && touched.from < active.from && !steady;
    if (touched && (back || !this.page.seen(active))) this.jump(touched, x);
    this.turning = true;
    this.fresh = true;
    this.back = this.along(x);
    this.height = y;
  }

  /** The text was moved by hand: the next landing is a new choice. */
  leave() {
    this.landed = null;
  }

  /** Part of a line already read when the finger comes back to it. */
  private readOn(line: LineMap): number {
    return line.at[Math.max(this.page.word() - line.from, 0)] ?? 0;
  }

  private take(line: LineMap) {
    this.line = line;
    this.reach = 0;
  }

  private jump(line: LineMap, x: number) {
    this.take(line);
    const passed = Math.min(wordsPassed(line, this.along(x)), line.to - line.from - 1);
    this.reach = line.at[passed]!;
    this.events.onJump(line.from + passed);
  }

  move(x: number, y: number) {
    const { line } = this;
    if (!line) return;
    const at = this.along(x);
    const length = lengthOf(line);

    if (this.turning) {
      if (!this.fresh && at > this.peak) {
        this.peak = at;
        this.back = at;
        return;
      }
      this.back = Math.min(this.back, at);
      const returned = this.fresh || (this.peak - this.back >= RETURN && this.back <= length * 0.45);
      if (at - this.back <= START || !returned) return;
      // Landing in the second half of a long line still to be read: its start was skipped.
      const skipped = this.reach === 0 && this.back > length * 0.6 && length > (line.bottom - line.top) * 6;
      if (this.fresh && skipped) this.jump(line, x - (at - this.back) * line.side);
      this.turning = false;
      this.height = y;
    }

    if (at > this.reach) {
      this.reach = Math.min(at, length);
      this.events.onRead(line.from + wordsPassed(line, this.reach));
    }
    const last = length - line.at[line.at.length - 2]!;
    const end = this.reach >= length - Math.min(last / 2, length * 0.12);
    // Many lines are left a little before their end.
    const left = this.reach >= length * 0.55 && this.reach - at > length * 0.35;
    const lower = y - this.height > (line.bottom - line.top) * 2.8;
    if (end || left || lower) this.finish(at);
  }

  private finish(at: number) {
    const line = this.line!;
    this.reach = lengthOf(line);
    this.events.onRead(line.to);
    // The next line waits for the finger. There is none at the end of the text.
    const next = this.page.lineOf(line.to);
    this.line = next;
    this.reach = 0;
    this.turning = true;
    this.fresh = false;
    if (!next) return;
    // The same finger, seen from the next line, which may start elsewhere.
    const x = line.start + line.side * at;
    this.peak = this.along(x);
    this.back = this.peak;
  }

  /** The finger leaves: a word more than half covered is read. */
  release(): number {
    const { line } = this;
    if (!line || this.turning) return this.reach;
    this.reach = line.at[wordsPassed(line, this.reach)]!;
    return this.reach;
  }
}
