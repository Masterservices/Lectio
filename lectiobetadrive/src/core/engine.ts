import { phraseUnits, wordUnits, type Units } from './groups';
import { settleFactor, wordWeights } from './tempo';
import { indexAt, pageOf, type TextModel } from './tokenize';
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

/** Why the reading stopped by itself. */
export type Halt = 'whole' | 'break' | 'end' | null;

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
  readonly model: TextModel;
  readonly sections: Section[];
  private readonly sectionStarts: number[];
  settings: EngineSettings;
  units: Units;
  /** Weight of all the words before each word. */
  cumulative: Float64Array;
  unit = 0;
  playing = false;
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

  constructor(model: TextModel, toc: TocEntry[], settings: EngineSettings, word = 0) {
    this.model = model;
    this.settings = settings;
    this.sections = toSections(model, toc);
    this.sectionStarts = this.sections.map((section) => section.start);
    this.units = this.makeUnits();
    this.cumulative = this.makeCumulative();
    this.unit = this.units.of[word] ?? 0;
    this.runStart = this.word;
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
    return this.total > 1 ? this.word / this.total : 0;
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

  /** Time needed for words [from, to) at the chosen speed. */
  timeBetween(from: number, to: number): number {
    const last = this.total;
    const a = this.cumulative[Math.min(Math.max(from, 0), last)]!;
    const b = this.cumulative[Math.min(Math.max(to, 0), last)]!;
    return (Math.max(b - a, 0) * 60000) / this.settings.wpm;
  }

  configure(settings: EngineSettings) {
    const { word } = this;
    const before = this.settings;
    this.settings = settings;
    if (before.adaptive !== settings.adaptive) this.cumulative = this.makeCumulative();
    if (before.mode !== settings.mode || before.join !== settings.join) {
      this.units = this.makeUnits();
      this.unit = this.units.of[word] ?? 0;
    }
    this.emit();
  }

  play(now: number) {
    if (this.playing || this.total === 0) return;
    if (this.halt === 'end') {
      this.unit = 0;
      this.runStart = 0;
      this.moved = true;
    } else if (this.halt !== 'break' && this.stopsAt(this.unit)) {
      // The table was on screen during the pause: go on after it.
      if (this.unit + 2 >= this.units.start.length) {
        this.stop('end', now);
        this.emit();
        return;
      }
      this.unit += 1;
      this.moved = true;
    }
    if (this.pausedAt !== null) {
      const pause = now - this.pausedAt;
      if (pause < LONGEST_PAUSE) this.pauseMs += pause;
      else this.sinceBreak = 0;
      if (pause > LOST_THREAD && !this.moved && this.halt === null) {
        this.unit = this.units.of[this.model.sentenceStart[this.sentence]!]!;
      }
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

  pause(now: number) {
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
    if (unit + 2 >= this.units.start.length) return this.stop('end', at);

    const from = this.section;
    this.unit = unit + 1;
    if (this.settings.breaks && this.section !== from && this.sinceBreak >= BREAK_AFTER) {
      return this.stop('break', at);
    }
    this.show(at);
  }

  /** Tables and code are shown whole, and the reader decides when to go on. */
  private stopsAt(unit: number): boolean {
    const word = this.units.start[unit]!;
    const kind = this.model.blocks[this.model.block[word]!]?.kind;
    return kind === 'table' || kind === 'code';
  }

  private stop(halt: Halt, now: number) {
    this.playing = false;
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
    if (this.playing) this.spend(now);
    // A jump starts a new run: the comprehension check must cover only what was read.
    if (Math.abs(target - this.word) > 60) this.runStart = this.units.start[unit]!;
    this.unit = unit;
    this.halt = null;
    this.moved = true;
    if (this.playing) this.show(now);
    this.emit();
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
    return this.settings.mode === 'rsvp'
      ? wordUnits(this.model, this.settings.join)
      : phraseUnits(this.model);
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
