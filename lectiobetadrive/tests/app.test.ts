import { describe, expect, it, vi } from 'vitest';

import { saveFile } from '@/app/host';
import { currentProfile, defaults, profiles, sanitizePrefs } from '@/app/prefs';
import { followedSpeed, lastDays, streak, suggestedSpeed, totals, type Check, type Session } from '@/core/stats';
import { groupChecks } from '@/features/progress/charts';
import { fold, searchBook } from '@/features/reader/search';

import { modelOf } from './helpers';

const now = new Date(2026, 2, 10, 15, 0);
const daysAgo = (days: number) => new Date(2026, 2, 10 - days, 9, 0).getTime();

const session = (days: number, more: Partial<Session> = {}): Session => ({
  id: `s${days}`,
  book: 'b',
  title: 'Livre',
  startedAt: daysAgo(days),
  endedAt: daysAgo(days) + 600_000,
  words: 3000,
  activeMs: 540_000,
  elapsedMs: 600_000,
  wpm: 330,
  mode: 'rsvp',
  checks: [],
  ...more,
});

const check = (wpm: number, correct: number, asked = 3): Check => ({ at: 0, wpm, correct, asked });

describe('statistics', () => {
  it('counts the minutes of each day, with the empty days', () => {
    const days = lastDays([session(0), session(0), session(2), session(40)], 5, now);
    expect(days.map((day) => day.minutes)).toEqual([0, 0, 10, 0, 20]);
    expect(days[4]!.key).toBe('2026-03-10');
  });

  it('keeps a streak alive until the end of the day', () => {
    expect(streak([session(0), session(1), session(2), session(4)], now)).toBe(3);
    expect(streak([session(1), session(2)], now)).toBe(2);
    expect(streak([session(2)], now)).toBe(0);
    expect(streak([], now)).toBe(0);
  });

  it('measures the real speed with the pauses, and says nothing without enough words', () => {
    expect(totals([session(0)]).speed).toBe(300);
    expect(totals([session(0, { words: 40 })]).speed).toBeNull();
    expect(totals([session(0)]).comprehension).toBeNull();
    expect(totals([session(0, { checks: [check(300, 2), check(300, 1)] })]).comprehension).toBe(0.5);
  });

  it('never announces a speed from one lucky answer', () => {
    expect(followedSpeed([check(300, 3)])).toEqual({ kind: 'more', checks: 2 });
    // 700 stands alone: the checks just below it are missing.
    expect(followedSpeed([check(300, 3), check(350, 3), check(700, 3)])).toEqual({ kind: 'speed', wpm: 350 });
    expect(followedSpeed([check(150, 3), check(400, 3), check(700, 3)])).toEqual({ kind: 'more', checks: 1 });
    expect(followedSpeed([check(300, 1), check(350, 1), check(400, 0)])).toEqual({ kind: 'none' });
  });

  it('announces a speed that its own checks confirm', () => {
    const checks = [check(300, 3), check(325, 3), check(350, 2), check(375, 3), check(400, 2), check(400, 2)];
    expect(followedSpeed(checks)).toEqual({ kind: 'speed', wpm: 375 });
  });

  it('moves the speed by small steps, inside the limits', () => {
    expect(suggestedSpeed(400, 1, 150, 700)).toBe(425);
    expect(suggestedSpeed(400, 0.8, 150, 700)).toBe(400);
    expect(suggestedSpeed(400, 0.5, 150, 700)).toBe(375);
    expect(suggestedSpeed(160, 0, 150, 700)).toBe(150);
    expect(suggestedSpeed(700, 1, 150, 700)).toBe(700);
  });

  it('shows checks with the same result as one larger dot', () => {
    expect(groupChecks([check(400, 2), check(300, 3), check(400, 2), check(400, 3)])).toEqual([
      { wpm: 300, score: 1, count: 1 },
      { wpm: 400, score: 2 / 3, count: 2 },
      { wpm: 400, score: 1, count: 1 },
    ]);
  });
});

describe('saved settings', () => {
  it('keeps what makes sense and replaces the rest', () => {
    const kept = sanitizePrefs({ wpm: 450, mode: 'wave', textSize: 900, theme: 'pink', tempo: 'yes', unknown: 1 });
    expect(kept).toEqual({ ...defaults, wpm: 450, mode: 'wave' });
    expect(sanitizePrefs(null)).toEqual(defaults);
    expect(sanitizePrefs('broken')).toEqual(defaults);
    expect(sanitizePrefs({ wpm: Number.NaN, speedTest: { at: 1 } })).toEqual(defaults);
  });

  it('recognises a profile until one setting changes', () => {
    expect(currentProfile(profiles.study)).toBe('study');
    expect(currentProfile({ ...profiles.study, wpm: 250 })).toBeNull();
  });
});

describe('search in a book', () => {
  const model = modelOf(['Les cellules produisent de l’énergie.', { kind: 'heading', level: 1, text: 'Énergie' }, 'Une œuvre d’art.']);

  it('ignores case and accents, and gives the place of the word', () => {
    const hits = searchBook(model, 'ENERGIE', 10);
    expect(hits.map((hit) => hit.match)).toEqual(['énergie', 'Énergie']);
    expect(model.words[hits[0]!.word]).toBe('l’énergie.');
  });

  it('accepts a typed apostrophe and several words', () => {
    expect(searchBook(model, "de l'energie", 10)[0]!.match).toBe('de l’énergie');
    expect(searchBook(model, 'x', 10)).toEqual([]);
    expect(searchBook(model, 'absent', 10)).toEqual([]);
  });

  it('finds Arabic words with or without vowel signs', () => {
    const arabic = modelOf(['قَرَأَ الطَّالِبُ الكِتَابَ.'], 'ar');
    expect(searchBook(arabic, 'الكتاب', 10)).toHaveLength(1);
    expect(fold('مدرسة').text).toBe(fold('مدرسه').text);
  });

  it('stops at the limit', () => {
    expect(searchBook(modelOf(['la la la la la la la la']), 'la', 3)).toHaveLength(3);
  });
});

describe('saving a file inside a page of claude.ai', () => {
  const host = (save: () => Promise<unknown>) => ({ use: async () => ({ save }) });
  const save = async (claude: unknown) => {
    vi.stubGlobal('claude', claude);
    return saveFile('lectio.json', '{}', 'application/json').finally(() => vi.unstubAllGlobals());
  };

  it('the host asks and saves', async () => {
    const asked = vi.fn(async () => ({ status: 'saved' }));
    expect(await save(host(asked))).toBe('saved');
    expect(asked).toHaveBeenCalledWith({ filename: 'lectio.json', data: '{}' });
  });

  it('a refusal is not an error, an application that cannot save is', async () => {
    expect(await save(host(() => Promise.reject({ code: 'declined' })))).toBe('declined');
    expect(await save(host(() => Promise.reject({ code: 'host_unavailable' })))).toBe('elsewhere');
    expect(await save({ use: async () => null })).toBe('elsewhere');
  });
});
