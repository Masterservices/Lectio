import { describe, expect, test } from 'vitest';

import { ReadingEngine, type EngineSettings } from '@/core/engine';
import { Finger } from '@/core/finger';
import { Pace } from '@/core/pace';
import { buildModel } from '@/core/tokenize';
import { distanceAt, ease, lengthOf, tracePath, waveAt, wordsPassed, type LineMap } from '@/core/trace';
import type { Block } from '@/core/types';

const line = (widths: number[], more: Partial<LineMap> = {}): LineMap => {
  const at = [0];
  for (const width of widths) at.push(at[at.length - 1]! + width);
  const from = more.from ?? 0;
  return {
    from,
    to: from + widths.length,
    start: 0,
    side: 1,
    at,
    time: at.map((_, i) => i / widths.length),
    top: 0,
    bottom: 28,
    base: 31,
    swing: 4.6,
    ...more,
  };
};

describe('wave under the words', () => {
  const words = line([60, 20, 130, 45]);

  test('every word has its own wave, and the waves join', () => {
    for (const edge of words.at) expect(Math.abs(waveAt(words, edge))).toBeLessThan(1e-9);
    // Up during the first half of a word, down during the second.
    expect(waveAt(words, 15)).toBeLessThan(-1);
    expect(waveAt(words, 45)).toBeGreaterThan(1);
    let before = waveAt(words, 0);
    for (let x = 0.5; x <= lengthOf(words); x += 0.5) {
      const now = waveAt(words, x);
      expect(Math.abs(now - before)).toBeLessThan(0.5);
      before = now;
    }
  });

  test('a long word has a higher wave than a small one, within the room between two lines', () => {
    const top = (from: number, to: number) => {
      let highest = 0;
      for (let x = from; x < to; x += 0.5) highest = Math.max(highest, -waveAt(words, x));
      return highest;
    };
    expect(top(0, 60)).toBeGreaterThan(top(60, 80) * 1.5);
    expect(top(80, 210)).toBeLessThanOrEqual(4.6);
    expect(waveAt({ ...words, swing: 0 }, 15)).toBe(0);
  });

  test('a very long word carries several waves', () => {
    const long = line([220]);
    let turns = 0;
    for (let x = 1; x < 219; x += 1) if (Math.sign(waveAt(long, x + 0.4)) !== Math.sign(waveAt(long, x - 0.6))) turns += 1;
    expect(turns).toBeGreaterThanOrEqual(5);
  });

  test('the guide spends on each word the time the tempo gives it', () => {
    const paced = line([50, 50], { time: [0, 0.8, 1] });
    expect(distanceAt(paced, 0.4)).toBeCloseTo(25);
    expect(distanceAt(paced, 0.9)).toBeCloseTo(75);
    expect(distanceAt(paced, -1)).toBe(0);
    expect(distanceAt(paced, 2)).toBe(100);
  });

  test('the way back to the start of the line is taken from its time', () => {
    const paced = line([50, 50], { time: [0, 0.5, 1] });
    // A quarter of the time goes to the way back: the guide waits, then catches up before the end.
    expect(distanceAt(paced, 0.25, 0.25)).toBe(0);
    expect(distanceAt(paced, 0.625, 0.25)).toBeCloseTo(50);
    expect(distanceAt(paced, 1, 0.25)).toBe(100);
  });

  test('in Arabic the line is drawn from the right', () => {
    const path = tracePath(line([40, 40], { start: 300, side: -1 }));
    expect(path.startsWith('M300.0 31.00')).toBe(true);
    expect(path.endsWith('220.0 31.00')).toBe(true);
  });

  test('a word counts once its middle is passed', () => {
    expect([0, 29, 30, 69, 70, 255].map((x) => wordsPassed(words, x))).toEqual([0, 0, 1, 1, 2, 4]);
    expect([ease(-1), ease(0), ease(0.5), ease(1), ease(3)].map((x) => +x.toFixed(6))).toEqual([0, 0, 0.5, 1, 1]);
  });
});

describe('reading with a finger', () => {
  /** Six lines of five words, 300 pixels wide, except the third: two words. */
  const start = () => {
    const lines: LineMap[] = [];
    let from = 0;
    for (const [i, count] of [5, 5, 2, 5, 5, 5].entries()) {
      lines.push(line(Array.from({ length: count }, () => 60), { from, start: 20, top: i * 34, bottom: i * 34 + 28 }));
      from += count;
    }
    const seen = { word: 0, jumps: [] as number[] };
    const hidden = new Set<LineMap>();
    const finger = new Finger(
      {
        lineOf: (word) => lines.find((l) => word >= l.from && word < l.to) ?? null,
        word: () => seen.word,
        seen: (l) => !hidden.has(l),
      },
      {
        onJump: (word) => {
          seen.word = word;
          seen.jumps.push(word);
        },
        onRead: (word) => (seen.word = Math.max(seen.word, word)),
      },
    );
    /** Slides from one place to another by small steps, like a real finger. */
    const slide = (from: number, to: number, y = 40) => {
      const steps = Math.ceil(Math.abs(to - from) / 6);
      for (let i = 1; i <= steps; i += 1) finger.move(from + ((to - from) * i) / steps, y);
    };
    return { finger, lines, seen, hidden, slide };
  };

  test('one stroke per line', () => {
    const { finger, lines, seen, slide } = start();
    for (let i = 0; i < 2; i += 1) {
      finger.press(24, 40, lines[i]!);
      slide(24, 322);
      finger.release();
    }
    expect(seen).toEqual({ word: 10, jumps: [] });
    expect(finger.line).toBe(lines[2]);
  });

  test('without lifting the finger, the way back reads nothing', () => {
    const { finger, lines, seen, slide } = start();
    finger.press(24, 40, lines[0]!);
    slide(24, 322);
    slide(322, 30, 60);
    expect(seen.word).toBe(5);
    slide(30, 145, 70);
    expect(seen.word).toBe(7);
    expect(finger.reach).toBeCloseTo(125);
  });

  test('trembling at the end of a line does not start the next one', () => {
    const { finger, lines, seen, slide } = start();
    finger.press(24, 40, lines[0]!);
    slide(24, 322);
    slide(322, 296);
    slide(296, 330);
    expect(seen.word).toBe(5);
  });

  test('after a short line, the finger must come back', () => {
    const { finger, seen, slide } = start();
    seen.word = 10;
    finger.press(22, 40, null);
    slide(22, 190);
    expect(seen.word).toBe(12);
    slide(190, 24);
    slide(24, 90);
    expect(seen.word).toBe(13);
  });

  test('a line left before its end is done when the finger comes back', () => {
    const { finger, lines, seen, slide } = start();
    finger.press(24, 40, lines[0]!);
    slide(24, 230);
    expect(seen.word).toBe(4);
    slide(230, 60);
    expect(seen.word).toBe(5);
    expect(finger.line).toBe(lines[1]);
  });

  test('the finger may stay under the words, even at the bottom of the screen', () => {
    const { finger, lines, seen, slide } = start();
    for (const [i, y] of [90, 400, 380].entries()) {
      finger.press(24, y, lines[i ? 5 : 2]!);
      slide(24, 330, y);
      finger.release();
    }
    expect(seen).toEqual({ word: 12, jumps: [] });
  });

  test('a finger that lands at the same height goes on, over a line already read too', () => {
    const { finger, lines, seen, slide } = start();
    for (let i = 0; i < 3; i += 1) {
      finger.press(24, 60 + i * 4, lines[1]!);
      slide(24, 330, 60 + i * 4);
      finger.release();
    }
    expect(seen).toEqual({ word: 12, jumps: [] });
    // Once the reader has moved the text, the same height is another choice.
    finger.leave();
    finger.press(24, 68, lines[1]!);
    expect(seen.jumps).toEqual([5]);
  });

  test('landing higher, or late in the line, starts again there', () => {
    const { finger, lines, seen, slide } = start();
    seen.word = 17;
    finger.press(90, 40, lines[1]!);
    expect(seen.jumps).toEqual([6]);
    slide(90, 200);
    expect(seen.word).toBeGreaterThan(6);

    const late = start();
    late.finger.press(210, 40, late.lines[0]!);
    late.slide(210, 240);
    expect(late.seen.jumps).toEqual([3]);
  });

  test('when the line to read is out of sight, the reading starts under the finger', () => {
    const { finger, lines, seen, hidden } = start();
    hidden.add(lines[0]!);
    finger.press(24, 40, lines[4]!);
    expect(seen.jumps).toEqual([17]);
  });

  test('when the finger leaves, a word more than half covered is read', () => {
    const { finger, lines, seen, slide } = start();
    finger.press(24, 40, lines[0]!);
    slide(24, 115);
    expect(finger.release()).toBe(120);
    expect(seen.word).toBe(2);
  });
});

describe('place of the guide', () => {
  const settings: EngineSettings = { mode: 'classic', wpm: 300, adaptive: true, join: true, breaks: false };
  const prose: Block[] = [
    { kind: 'heading', level: 1, text: 'Le phare', page: 1 },
    { kind: 'text', text: 'Elle monta l’escalier sans faire de bruit. La troisième marche craquait, elle s’en souvenait encore.', page: 1 },
    { kind: 'text', text: 'Le vieux gardien comptait les vagues, assis devant la fenêtre ouverte.', page: 1 },
  ];
  const model = () => buildModel(prose, 'fr', 'ltr');

  test('moves without a jump from the first word to the last', () => {
    const engine = new ReadingEngine(model(), [], settings);
    engine.play(0);
    let before = engine.weightAt(engine.place(0));
    for (let now = 16; engine.playing && now < 60_000; now += 16) {
      engine.tick(now);
      if (!engine.playing) break;
      const weight = engine.weightAt(engine.place(now));
      expect(weight).toBeGreaterThanOrEqual(before - 1e-6);
      expect(weight - before).toBeLessThan(0.25);
      before = weight;
    }
    expect(engine.halt).toBe('end');
  });

  test('stays on the current step while the reading is paused', () => {
    const engine = new ReadingEngine(model(), [], settings, 6);
    expect(engine.place(5000)).toBe(engine.word);
  });

  test('counts what the finger reads, at its own pace', () => {
    const engine = new ReadingEngine(model(), [], { ...settings, mode: 'finger' }, 2);
    engine.lead(1000);
    engine.follow(5, 2000);
    engine.follow(12, 4000);
    engine.release(4000);
    expect(engine.word).toBe(12);
    expect(engine.wordsRead).toBe(10);
    expect(engine.activeMs).toBe(3000);
    // The time to come back to the next line belongs to the reading.
    engine.lead(4600);
    expect(engine.elapsedMs).toBe(3600);
    engine.follow(8, 5000);
    expect(engine.word).toBe(12);
  });

  test('the finger reaches the end of the book, or a break', () => {
    const engine = new ReadingEngine(model(), [], { ...settings, mode: 'finger' }, 20);
    engine.lead(0);
    engine.follow(engine.total, 1000);
    expect([engine.halt, engine.led, engine.progress]).toEqual(['end', false, 1]);

    const toc = [
      { title: 'Un', level: 1, block: 0 },
      { title: 'Deux', level: 1, block: 2 },
    ];
    const long = new ReadingEngine(model(), toc, { ...settings, mode: 'finger', breaks: true });
    long.lead(0);
    long.follow(10, 6 * 60_000);
    long.follow(long.sections[1]!.start, 6 * 60_000 + 500);
    expect([long.halt, long.led]).toEqual(['break', false]);
  });

  test('knows a jump from reading', () => {
    const engine = new ReadingEngine(model(), [], settings);
    engine.play(0);
    for (let now = 16; now < 4000; now += 16) engine.tick(now);
    expect([engine.word > 0, engine.jumps]).toEqual([true, 0]);
    engine.seek(2, 4000);
    engine.configure({ ...settings, mode: 'finger' });
    expect(engine.jumps).toBe(2);
    engine.lead(4100);
    engine.follow(4, 4500);
    engine.release(4600);
    expect(engine.jumps).toBe(2);
  });

  test('one word is one step under the finger', () => {
    const engine = new ReadingEngine(model(), [], { ...settings, mode: 'finger' });
    expect(engine.units.start.length - 1).toBe(engine.total);
  });
});

describe('speed of a finger', () => {
  test('is measured on the last seconds, once there is enough to measure', () => {
    const pace = new Pace();
    const speeds: (number | null)[] = [];
    // Five words per second, then twice as slow.
    for (let i = 0; i <= 40; i += 1) speeds.push(pace.add(i * 200, i));
    expect(speeds.slice(0, 13).every((speed) => speed === null)).toBe(true);
    expect(speeds[40]).toBeCloseTo(300);
    let last: number | null = null;
    for (let i = 1; i <= 30; i += 1) last = pace.add(8000 + i * 400, 40 + i);
    expect(last).toBeCloseTo(150);
  });

  test('a pause starts the measure again', () => {
    const pace = new Pace();
    for (let i = 0; i <= 20; i += 1) pace.add(i * 200, i);
    expect(pace.add(20_000, 21)).toBeNull();
  });
});
