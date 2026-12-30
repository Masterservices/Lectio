import { phraseUnits, singleUnits, wordUnits, type Units } from './groups';
import { settleFactor, wordWeights } from './tempo';
import { indexAt, pageOf, relocate, type TextModel } from './tokenize';
import type { ReadingMode, TocEntry } from './types';

export interface EngineSettings {
  mode: ReadingMode;
  /** Words per minute chosen by the reader. */
  wpm: number;
  adaptive: boolean;
  /** One-word mode: small words travel with the next one. */
  join: boolean;
  /** Offer a break at the end of a section. */
  breaks: boolean;
}

export interface Section {
  title: string;
  level: number;
  /** First word. */
  start: number;
  end: number;
}

/** Why the reading stopped by itself. `wait`: the next pages of a scan are not recognised yet. */
export type Halt = 'whole' | 'break' | 'end' | 'wait' | null;

/** A pause longer than this means the reader left: it does not count as reading time. */
const LONGEST_PAUSE = 60_000;
/** After a pause this long, reading resumes at the start of the sentence. */
const LOST_THREAD = 2_500;
/** Reading time before a break is offered, at the end of the section. */
const BREAK_AFTER = 5 * 60_000;

/**
 * The clock of a reading. It knows nothing of the screen: the interface calls `tick` on every
 * frame and draws what `unit` points to.
 */
export class ReadingEngine {
  /** Changes when the text of a scan grows: see `replace`. */
  model!: TextModel;
  sections!: Section[];
  private sectionStarts!: number[];
  settings: EngineSettings;
  units!: Units;
  /** Weight of all the words before each word. */
  cumulative!: Float64Array;
  /** Share of the book that is in the text: below 1 while the pages of a scan are being recognised. */
  share: number;
  unit = 0;
  playing = false;
  /** The finger of the reader sets the pace, not the clock. */
  led = false;
  /** Times the place moved in another way than by reading. */
  jumps = 0;
  halt: Halt = null;

  /** Words actually shown while playing, and the time it took. */
  wordsRead = 0;
  activeMs = 0;
  pauseMs = 0;
  /** Where the current run of reading began, for the comprehension check. */
  runStart = 0;

  private due = 0;
  private shownAt = 0;
  private step = 0;
  private pausedAt: number | null = null;
  private moved = false;
  private sinceBreak = 0;
  private listeners = new Set<() => void>();

  constructor(model: TextModel, toc: TocEntry[], settings: EngineSettings, word = 0, share = 1) {
    this.settings = settings;
    this.share = share;
    this.load(model, toc);
    this.unit = this.units.of[word] ?? 0;
    this.runStart = this.word;
  }

  private load(model: TextModel, toc: TocEntry[]) {
    this.model = model;
    this.sections = toSections(model, toc);
    this.sectionStarts = this.sections.map((section) => section.start);
    this.units = this.makeUnits();
    this.cumulative = this.makeCumulative();
  }

  /**
   * More pages of a scan have been recognised: the same reading goes on in the longer text, at the
   * same word. At the end of what was ready, it moves on to the first new word.
   */
  replace(model: TextModel, toc: TocEntry[], share: number) {
    const waiting = this.halt === 'wait';
    const here = relocate(this.model, waiting ? this.total - 1 : this.word, model);
    this.runStart = relocate(this.model, this.runStart, model);
    this.load(model, toc);
    this.share = share;
    const next = waiting ? here + 1 : here;
    this.unit = this.units.of[Math.min(next, this.total - 1)] ?? 0;
    if (waiting && next < this.total) {
      this.halt = null;
      this.moved = true;
    } else if (waiting && share >= 1) {
      this.halt = 'end';
    }
    this.jumps += 1;
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit() {
    for (const listener of this.listeners) listener();
  }

  /** First word of the current step. */
  get word(): number {
    return this.units.start[this.unit] ?? 0;
  }

  /** Word after the current step. */
  get wordEnd(): number {
    return this.units.start[this.unit + 1] ?? this.model.words.length;
  }

  get total(): number {
    return this.model.words.length;
  }

  get progress(): number {
    if (this.halt === 'end') return 1;
    return this.total > 1 ? (this.word / this.total) * this.share : 0;
  }

  /** Every word of the text has been read, whether the book ends there or more pages are coming. */
  get finished(): boolean {
    return this.halt === 'end' || this.halt === 'wait';
  }

  get sentence(): number {
    return this.model.sentence[this.word] ?? 0;
  }

  get block(): number {
    return this.model.block[this.word] ?? 0;
  }

  get page(): number {
    return pageOf(this.model, this.word);
  }

  get section(): number {
    return this.sectionAt(this.word);
  }

  /** Section that contains a word, or -1 before the first one. */
  sectionAt(word: number): number {
    const first = this.sectionStarts[0];
    return first === undefined || word < first ? -1 : indexAt(this.sectionStarts, word);
  }

  /** Reading time with pauses under a minute, as the master specification asks. */
  get elapsedMs(): number {
    return this.activeMs + this.pauseMs;
  }

  /** Real speed, never to be confused with the chosen one. Null until there is enough to measure. */
  get realSpeed(): number | null {
    if (this.wordsRead < 25 || this.elapsedMs < 3000) return null;
    return (this.wordsRead * 60000) / this.elapsedMs;
  }

  unitText(unit: number): string {
    const from = this.units.start[unit];
    const to = this.units.start[unit + 1];
    if (from === undefined || to === undefined || from >= to) return '';
    const { model } = this;
    const source = model.blocks[model.block[from]!]!;
    return source.text.slice(model.start[from], model.end[to - 1]).replace(/\s+/g, ' ');
  }

  /** Time a step stays on screen, in milliseconds. */
  unitDuration(unit: number): number {
    const from = this.units.start[unit]!;
    const to = this.units.start[unit + 1]!;
    const base = ((this.cumulative[to]! - this.cumulative[from]!) * 60000) / this.settings.wpm;
    switch (this.model.blocks[this.model.block[from]!]!.kind) {
      case 'heading':
        return Math.min(Math.max(base * 1.2, 1000), 2600);
      case 'formula':
        return 2400;
      case 'figure':
        return 1200;
      default:
        return base;
    }
  }

  /** Where the reading is at this very moment: a word, and the share of it already passed. */
  place(now: number): number {
    const { cumulative } = this;
    const from = this.word;
    if (!this.playing) return from;
    const share = Math.min(Math.max((now - this.shownAt) / Math.max(this.due - this.shownAt, 1), 0), 1);
    const start = cumulative[from]!;
    const passed = start + (cumulative[this.wordEnd]! - start) * share;
    let word = from;
    while (word + 1 < this.wordEnd && cumulative[word + 1]! <= passed) word += 1;
    return word + Math.min((passed - cumulative[word]!) / (cumulative[word + 1]! - cumulative[word]!), 0.9999);
  }

  /** The same place, as a weight: equal steps take equal times. */
  weightAt(place: number): number {
    const word = Math.min(Math.floor(place), this.total - 1);
    const start = this.cumulative[word]!;
    return start + (this.cumulative[word + 1]! - start) * Math.min(place - word, 1);
  }

  /** Time needed for words [from, to) at the chosen speed. */
  timeBetween(from: number, to: number): number {
    const last = this.total;
    const a = this.cumulative[Math.min(Math.max(from, 0), last)]!;
    const b = this.cumulative[Math.min(Math.max(to, 0), last)]!;
    return (Math.max(b - a, 0) * 60000) / this.settings.wpm;
  }

  /** Time needed for the rest of the book. Pages still to be recognised count like the others. */
  get timeLeft(): number {
    return this.timeBetween(this.word, this.total) + this.timeBetween(0, this.total) * (1 / this.share - 1);
  }

  configure(settings: EngineSettings) {
    const { word } = this;
    const before = this.settings;
    this.settings = settings;
    if (before.adaptive !== settings.adaptive) this.cumulative = this.makeCumulative();
    if (before.mode !== settings.mode || before.join !== settings.join) {
      this.units = this.makeUnits();
      this.unit = this.units.of[word] ?? 0;
      this.jumps += 1;
    }
    this.emit();
  }

  play(now: number) {
    if (this.playing || this.total === 0 || this.halt === 'wait') return;
    if (this.halt === 'end') {
      this.unit = 0;
      this.runStart = 0;
      this.moved = true;
      this.jumps += 1;
    } else if (this.halt !== 'break' && this.stopsAt(this.unit)) {
      // The table was on screen during the pause: go on after it.
      if (this.unit + 2 >= this.units.start.length) {
        this.stop(this.last, now);
        this.emit();
        return;
      }
      this.unit += 1;
      this.moved = true;
    }
    const pause = this.endPause(now);
    if (pause > LOST_THREAD && !this.moved && this.halt === null) {
      this.unit = this.units.of[this.model.sentenceStart[this.sentence]!]!;
      this.jumps += 1;
    }
    if (this.halt === 'break') this.sinceBreak = 0;
    this.halt = null;
    this.playing = true;
    this.pausedAt = null;
    this.moved = false;
    this.step = 0;
    this.show(now);
    this.emit();
  }

  /** Counts the pause that ends now, and returns its length. */
  private endPause(now: number): number {
    if (this.pausedAt === null) return 0;
    const pause = now - this.pausedAt;
    if (pause < LONGEST_PAUSE) this.pauseMs += pause;
    else this.sinceBreak = 0;
    return pause;
  }

  /** The finger lands on the text: from now on it sets the pace. */
  lead(now: number) {
    if (this.led || this.total === 0) return;
    this.pause(now);
    this.endPause(now);
    if (this.halt === 'break') this.sinceBreak = 0;
    this.halt = null;
    this.pausedAt = null;
    this.moved = false;
    this.led = true;
    this.shownAt = now;
    this.emit();
  }

  /** The finger has passed the words before `word`: they are read. */
  follow(word: number, now: number) {
    if (!this.led) return;
    const target = Math.min(Math.max(word, 0), this.total);
    const from = this.section;
    this.spend(now);
    this.shownAt = now;
    if (target <= this.word) return;
    this.wordsRead += target - this.word;
    this.unit = this.units.of[Math.min(target, this.total - 1)]!;
    if (target === this.total) this.stop(this.last, now);
    else if (this.settings.breaks && this.section !== from && this.sinceBreak >= BREAK_AFTER) this.stop('break', now);
    this.emit();
  }

  /** The finger leaves the text. */
  release(now: number) {
    if (!this.led) return;
    this.spend(now);
    this.led = false;
    this.pausedAt = now;
    this.emit();
  }

  pause(now: number) {
    if (this.led) return this.release(now);
    if (!this.playing) return;
    this.spend(now);
    this.playing = false;
    this.pausedAt = now;
    this.moved = false;
    this.emit();
  }

  toggle(now: number) {
    if (this.playing) this.pause(now);
    else this.play(now);
  }

  /** Advances the reading. Call on every frame while playing. */
  tick(now: number) {
    if (!this.playing) return;
    // The page was frozen in the background: carry on from here instead of skipping text.
    if (now - this.due > 600) this.due = now;
    let changed = false;
    while (this.playing && now >= this.due) {
      changed = true;
      this.finishUnit(this.due);
    }
    if (changed) this.emit();
  }

  private spend(until: number) {
    const time = Math.max(until - this.shownAt, 0);
    this.activeMs += time;
    this.sinceBreak += time;
  }

  private finishUnit(at: number) {
    const { unit } = this;
    const words = this.units.start[unit + 1]! - this.units.start[unit]!;
    this.spend(at);
    this.wordsRead += words;
    this.step += 1;
    if (unit + 2 >= this.units.start.length) return this.stop(this.last, at);

    const from = this.section;
    this.unit = unit + 1;
    if (this.settings.breaks && this.section !== from && this.sinceBreak >= BREAK_AFTER) {
      return this.stop('break', at);
    }
    this.show(at);
  }

  /** After the last word: the end of the book, or only of the pages recognised so far. */
  private get last(): Halt {
    return this.share < 1 ? 'wait' : 'end';
  }

  /** Tables and code are shown whole, and the reader decides when to go on. */
  private stopsAt(unit: number): boolean {
    const word = this.units.start[unit]!;
    const kind = this.model.blocks[this.model.block[word]!]?.kind;
    return kind === 'table' || kind === 'code';
  }

  private stop(halt: Halt, now: number) {
    this.playing = false;
    this.led = false;
    this.halt = halt;
    this.pausedAt = now;
    this.moved = false;
  }

  private show(now: number) {
    if (this.stopsAt(this.unit)) return this.stop('whole', now);
    this.shownAt = now;
    this.due = now + this.unitDuration(this.unit) * settleFactor(this.step);
  }

  seek(word: number, now: number) {
    const target = Math.min(Math.max(word, 0), this.total - 1);
    const unit = this.units.of[target] ?? 0;
    if (this.playing || this.led) this.spend(now);
    this.shownAt = now;
    // A jump starts a new run: the comprehension check must cover only what was read.
    if (Math.abs(target - this.word) > 60) this.runStart = this.units.start[unit]!;
    this.unit = unit;
    this.halt = null;
    this.moved = true;
    this.jumps += 1;
    if (this.playing) this.show(now);
    this.emit();
  }

  /** First word of the current sentence, paragraph or section, and the word after its last one. */
  passage(step: 'sentence' | 'paragraph' | 'section'): [number, number] {
    const { model, sentence, block, section } = this;
    if (step === 'sentence') return [model.sentenceStart[sentence]!, model.sentenceStart[sentence + 1]!];
    if (step === 'paragraph') return [model.blockStart[block]!, model.blockStart[block + 1]!];
    const now = this.sections[section];
    return now ? [now.start, now.end] : [0, this.sections[0]?.start ?? this.total];
  }

  nextSentence(now: number) {
    const start = this.model.sentenceStart[this.sentence + 1]!;
    if (start < this.total) this.seek(start, now);
  }

  /** Start of this sentence first, then the one before, like a music player. */
  previousSentence(now: number) {
    const start = this.model.sentenceStart[this.sentence]!;
    const inside = this.word - start > (this.settings.mode === 'rsvp' ? 3 : 5);
    this.seek(inside ? start : (this.model.sentenceStart[this.sentence - 1] ?? 0), now);
  }

  nextParagraph(now: number) {
    const start = this.model.blockStart[this.block + 1]!;
    if (start < this.total) this.seek(start, now);
  }

  previousParagraph(now: number) {
    const start = this.model.blockStart[this.block]!;
    if (this.word > start) return this.seek(start, now);
    this.seek(this.model.blockStart[this.model.block[Math.max(start - 1, 0)]!]!, now);
  }

  nextSection(now: number) {
    const next = this.sections[this.section + 1];
    if (next) this.seek(next.start, now);
  }

  previousSection(now: number) {
    const current = this.sections[this.section];
    if (!current) return this.seek(0, now);
    if (this.word > current.start) return this.seek(current.start, now);
    this.seek(this.sections[this.section - 1]?.start ?? 0, now);
  }

  private makeUnits(): Units {
    const { mode, join } = this.settings;
    if (mode === 'finger') return singleUnits(this.model);
    return mode === 'rsvp' ? wordUnits(this.model, join) : phraseUnits(this.model);
  }

  private makeCumulative(): Float64Array {
    const weights = wordWeights(this.model, this.settings.adaptive);
    const cumulative = new Float64Array(weights.length + 1);
    for (let i = 0; i < weights.length; i += 1) cumulative[i + 1] = cumulative[i]! + weights[i]!;
    return cumulative;
  }
}

function toSections(model: TextModel, toc: TocEntry[]): Section[] {
  const total = model.words.length;
  const starts = toc
    .map((entry) => ({ title: entry.title, level: entry.level, start: model.blockStart[entry.block] ?? total }))
    .filter((entry) => entry.start < total)
    .sort((a, b) => a.start - b.start);
  return starts.map((entry, i) => ({ ...entry, end: starts[i + 1]?.start ?? total }));
}
