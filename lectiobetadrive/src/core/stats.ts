import type { ReadingMode } from './types';

/** A comprehension check taken during a session. */
export interface Check {
  at: number;
  /** Speed at which the passage was read. */
  wpm: number;
  correct: number;
  asked: number;
}

export interface Session {
  id: string;
  book: string;
  title: string;
  startedAt: number;
  endedAt: number;
  words: number;
  activeMs: number;
  /** With pauses under a minute. */
  elapsedMs: number;
  wpm: number;
  mode: ReadingMode;
  checks: Check[];
}

export interface Day {
  /** Local date, as YYYY-MM-DD. */
  key: string;
  date: Date;
  minutes: number;
  words: number;
}

export function dayKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The last `count` days, oldest first, with empty days included. */
export function lastDays(sessions: readonly Session[], count: number, now: Date): Day[] {
  const days = Array.from({ length: count }, (_, i): Day => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (count - 1 - i));
    return { key: dayKey(date), date, minutes: 0, words: 0 };
  });
  const byKey = new Map(days.map((day) => [day.key, day]));
  for (const session of sessions) {
    const day = byKey.get(dayKey(new Date(session.startedAt)));
    if (!day) continue;
    day.minutes += session.elapsedMs / 60000;
    day.words += session.words;
  }
  return days;
}

export function minutesToday(sessions: readonly Session[], now: Date): number {
  return lastDays(sessions, 1, now)[0]!.minutes;
}

/** Days in a row with some reading, up to today, or up to yesterday if today has just begun. */
export function streak(sessions: readonly Session[], now: Date): number {
  const read = new Set(
    sessions.filter((s) => s.words > 0).map((s) => dayKey(new Date(s.startedAt))),
  );
  const at = (back: number) =>
    dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back));
  let back = read.has(at(0)) ? 0 : 1;
  let count = 0;
  while (read.has(at(back))) {
    count += 1;
    back += 1;
  }
  return count;
}

export interface Totals {
  words: number;
  elapsedMs: number;
  /** Words over real time. Null before 100 words. */
  speed: number | null;
  /** Share of right answers. Null before the first check. */
  comprehension: number | null;
  asked: number;
}

export function totals(sessions: readonly Session[]): Totals {
  let words = 0;
  let elapsedMs = 0;
  let correct = 0;
  let asked = 0;
  for (const session of sessions) {
    words += session.words;
    elapsedMs += session.elapsedMs;
    for (const check of session.checks) {
      correct += check.correct;
      asked += check.asked;
    }
  }
  return {
    words,
    elapsedMs,
    speed: words >= 100 && elapsedMs > 0 ? (words * 60000) / elapsedMs : null,
    comprehension: asked > 0 ? correct / asked : null,
    asked,
  };
}

export const GOOD_SCORE = 0.75;

/** Checks needed before saying anything about a speed. */
const ENOUGH_CHECKS = 3;

export type Followed =
  { kind: 'speed'; wpm: number } | { kind: 'more'; checks: number } | { kind: 'none' };

const share = (checks: readonly Check[]) =>
  checks.reduce((sum, check) => sum + check.correct, 0) /
  checks.reduce((sum, check) => sum + check.asked, 0);

/**
 * The fastest speed at which the reader still follows the text, from their own checks. A speed
 * counts when its own checks are good, and when they are still good together with those taken
 * just below it: one lucky answer is not enough.
 */
export function followedSpeed(checks: readonly Check[]): Followed {
  if (checks.length < ENOUGH_CHECKS) return { kind: 'more', checks: ENOUGH_CHECKS - checks.length };
  const speeds = [...new Set(checks.map((check) => check.wpm))].sort((a, b) => b - a);
  const promising = speeds.filter(
    (wpm) => share(checks.filter((check) => check.wpm === wpm)) >= GOOD_SCORE,
  );
  for (const wpm of promising) {
    const near = checks.filter((check) => check.wpm <= wpm && check.wpm >= wpm - 100);
    if (near.length > 1 && share(near) >= GOOD_SCORE) return { kind: 'speed', wpm };
  }
  return promising.length > 0 ? { kind: 'more', checks: 1 } : { kind: 'none' };
}

/** Speed to try next, from the last check. Moves by small steps, in both directions. */
export function suggestedSpeed(wpm: number, score: number, lowest: number, highest: number): number {
  const step = score >= 0.99 ? 25 : score >= GOOD_SCORE ? 0 : score >= 0.5 ? -25 : -50;
  return Math.min(Math.max(wpm + step, lowest), highest);
}
