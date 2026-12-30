import type { LineMap } from '@/core/trace';

import { Stroke, type Pen } from './Stroke';

/** Lines that keep the wave of the guide, from the newest to the oldest. */
const AGES = [0.95, 0.5, 0.34, 0.22, 0.15, 0.1];
/** Lines that keep the colour of the highlighter. */
const LIT_LINES = 90;

/** Words [from, to) read without a break, and what is drawn of them. */
interface Run {
  from: number;
  to: number;
  strokes: Stroke[];
}

/** What the reading leaves on the page: a wave that fades away, or the colour of a highlighter, which stays. */
export class Ink {
  readonly layer = document.createElement('div');
  private pen: Pen | null = null;
  private run: Run = { from: 0, to: -1, strokes: [] };
  /** What the highlighter covered elsewhere. */
  private older: Run[] = [];

  /** Takes another pen, and forgets what the last one drew. Null: nothing is drawn. */
  take(pen: Pen | null) {
    if (pen === this.pen) return;
    this.clear();
    this.pen = pen;
    this.layer.className = `ink ${pen ?? ''}`;
    this.run = { from: 0, to: -1, strokes: [] };
    this.older = [];
  }

  /** Starts to cover a line, from a distance to its start. */
  begin(line: LineMap, from = 0) {
    this.draw(this.run, line, from);
    this.fade();
  }

  /** Covers the current line up to a distance from its start. */
  reach(distance: number) {
    this.run.strokes[this.run.strokes.length - 1]?.reach(distance);
  }

  /** The reading has come to this word. */
  follow(word: number) {
    this.run.to = Math.max(this.run.to, word);
  }

  /** The reading starts again at a word of a line, here or somewhere else. */
  restart(line: LineMap, word: number) {
    const { run } = this;
    if (word >= run.from && word <= run.to) {
      // Back inside what was covered: what follows is to be read again.
      run.to = word;
      const kept = run.strokes.filter((stroke) => stroke.line.from <= line.from);
      for (const stroke of run.strokes.slice(kept.length)) stroke.remove();
      run.strokes = kept;
      if (kept[kept.length - 1]?.line.from === line.from) this.fade();
      else this.begin(line, line.at[Math.max(run.from - line.from, 0)]);
      return;
    }
    this.leave(word);
    this.begin(line, line.at[word - line.from]);
  }

  /** Reads from another place. What was highlighted stays visible. */
  private leave(word: number) {
    const { run } = this;
    if (this.pen === 'fluo' && run.to > run.from) this.older.push(run);
    else for (const stroke of run.strokes) stroke.remove();
    this.run = { from: word, to: word, strokes: [] };
  }

  /** Draws everything again up to a word, on the lines as they are now. */
  redraw(word: number, lineAt: (word: number) => LineMap | null) {
    this.clear();
    if (word < this.run.from || word > this.run.to) this.leave(word);
    else this.run.to = word;
    for (const run of [...this.older, this.run]) {
      const lines: LineMap[] = [];
      const most = this.pen === 'fluo' ? LIT_LINES : AGES.length;
      for (let at = run.to; at >= run.from && lines.length < most; at = lines[0]!.from - 1) {
        const line = lineAt(at);
        if (!line) break;
        lines.unshift(line);
      }
      for (const line of lines) {
        const stroke = this.draw(run, line, line.at[Math.max(run.from - line.from, 0)]!);
        stroke?.reach(line.at[Math.min(run.to - line.from, line.at.length - 1)]!);
      }
    }
    this.fade();
  }

  /** Removes the drawing, not the memory of what was read. */
  clear() {
    this.layer.replaceChildren();
    for (const run of [...this.older, this.run]) run.strokes = [];
  }

  private draw(run: Run, line: LineMap, from: number): Stroke | null {
    if (!this.pen) return null;
    const stroke = new Stroke(this.layer, line, from, this.pen);
    run.strokes.push(stroke);
    return stroke;
  }

  /** Old waves fade away; the highlighter stays on the last pages. */
  private fade() {
    const { strokes } = this.run;
    if (this.pen === 'wave') {
      for (const stroke of strokes.splice(0, strokes.length - AGES.length)) stroke.remove();
      strokes.forEach((stroke, i) => stroke.fade(AGES[strokes.length - 1 - i]!));
      return;
    }
    let extra = [...this.older, this.run].reduce((sum, run) => sum + run.strokes.length, 0) - LIT_LINES;
    for (const run of [...this.older, this.run]) {
      for (; extra > 0 && run.strokes.length; extra -= 1) run.strokes.shift()!.remove();
    }
  }
}
