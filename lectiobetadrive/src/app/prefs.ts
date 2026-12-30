import type { ReadingMode } from '@/core/types';
import { isLocale, preferredLocale, type Locale } from '@/i18n/locales';

import { createStore, useStore } from './store';

export type Handwriting = 'off' | 'light' | 'medium' | 'strong';
export type Paper = 'auto' | 'white' | 'sepia' | 'night';
export type Step = 'sentence' | 'paragraph' | 'section';
export type Marker = 'yellow' | 'green' | 'pink' | 'blue';

export const SLOWEST = 150;
export const FASTEST = 700;

/** Everything a profile decides. */
export interface ReadingSettings {
  mode: ReadingMode;
  wpm: number;
  /** Slower on long words and at the end of sentences. */
  tempo: boolean;
  /** Mark and align the letter where the eye settles. */
  pivot: boolean;
  /** Small words travel with the next one. */
  groups: boolean;
  wordStarts: boolean;
  gradient: boolean;
  /** Only the text around the current phrase stays bright. */
  spotlight: boolean;
}

export interface Prefs extends ReadingSettings {
  language: Locale;
  theme: 'auto' | 'light' | 'dark';
  paper: Paper;
  handwriting: Handwriting;
  textSize: number;
  spacing: 'compact' | 'normal' | 'airy';
  /** Offer a break at the end of long sections. */
  breaks: boolean;
  /** Fade the interface while the text is moving. */
  focus: boolean;
  /** Keep the current sentence under the word. */
  context: boolean;
  /** The guide rides the wave of the words and leaves it behind. */
  trail: boolean;
  /** Lines read before the text moves up, with the guide and with a finger. */
  rise: 1 | 3;
  fingerRise: 1 | 3;
  /** Colour of the words read with a finger. */
  marker: Marker;
  /** On the pages of a PDF: the page itself grows, or a glass enlarges a part of it. */
  enlarge: 'zoom' | 'glass';
  glassPower: number;
  glassShape: 'round' | 'wide';
  /** How much the glass that follows the reading enlarges the words. */
  lensPower: number;
  step: Step;
  goalMinutes: number;
  welcomed: boolean;
  speedTest: { at: number; wpm: number; score: number } | null;
}

export type ProfileName = 'study' | 'comfort' | 'fast' | 'skim';

/** Starting points, from the slowest to the fastest. The reader can change every setting. */
export const profiles: Record<ProfileName, ReadingSettings> = {
  study: { mode: 'groups', wpm: 225, tempo: true, pivot: true, groups: true, wordStarts: false, gradient: false, spotlight: true },
  comfort: { mode: 'classic', wpm: 300, tempo: true, pivot: true, groups: true, wordStarts: false, gradient: true, spotlight: false },
  fast: { mode: 'rsvp', wpm: 450, tempo: true, pivot: true, groups: true, wordStarts: false, gradient: false, spotlight: false },
  skim: { mode: 'rsvp', wpm: 600, tempo: true, pivot: true, groups: true, wordStarts: false, gradient: false, spotlight: false },
};

export const defaults: Prefs = {
  ...profiles.fast,
  wpm: 300,
  language: 'fr',
  theme: 'auto',
  paper: 'auto',
  handwriting: 'light',
  textSize: 20,
  spacing: 'normal',
  breaks: true,
  focus: true,
  context: true,
  trail: true,
  rise: 1,
  fingerRise: 3,
  marker: 'yellow',
  enlarge: 'zoom',
  glassPower: 2,
  glassShape: 'round',
  lensPower: 1.75,
  step: 'sentence',
  goalMinutes: 15,
  welcomed: false,
  speedTest: null,
};

const key = 'lectiobetadrive.prefs';

const between = (low: number, high: number) => (value: unknown) =>
  typeof value === 'number' && value >= low && value <= high;
const oneOf = (...values: unknown[]) => (value: unknown) => values.includes(value);
const isBoolean = (value: unknown) => typeof value === 'boolean';

const valid: { [K in keyof Prefs]: (value: unknown) => boolean } = {
  mode: oneOf('classic', 'rsvp', 'groups', 'wave', 'finger', 'lens'),
  wpm: between(SLOWEST, FASTEST),
  tempo: isBoolean,
  pivot: isBoolean,
  groups: isBoolean,
  wordStarts: isBoolean,
  gradient: isBoolean,
  spotlight: isBoolean,
  language: isLocale,
  theme: oneOf('auto', 'light', 'dark'),
  paper: oneOf('auto', 'white', 'sepia', 'night'),
  handwriting: oneOf('off', 'light', 'medium', 'strong'),
  textSize: between(14, 40),
  spacing: oneOf('compact', 'normal', 'airy'),
  breaks: isBoolean,
  focus: isBoolean,
  context: isBoolean,
  trail: isBoolean,
  rise: oneOf(1, 3),
  fingerRise: oneOf(1, 3),
  marker: oneOf('yellow', 'green', 'pink', 'blue'),
  enlarge: oneOf('zoom', 'glass'),
  glassPower: between(1.5, 4),
  glassShape: oneOf('round', 'wide'),
  lensPower: between(1.5, 2.5),
  step: oneOf('sentence', 'paragraph', 'section'),
  goalMinutes: between(5, 240),
  welcomed: isBoolean,
  speedTest: (value) =>
    value === null ||
    (typeof value === 'object' && ['at', 'wpm', 'score'].every((k) => typeof (value as Record<string, unknown>)[k] === 'number')),
};

/** Keeps the settings that make sense and replaces the others by their default value. */
export function sanitizePrefs(saved: unknown, base: Prefs = defaults): Prefs {
  const result: Record<string, unknown> = { ...base };
  if (saved && typeof saved === 'object') {
    for (const [name, isValid] of Object.entries(valid)) {
      const value = (saved as Record<string, unknown>)[name];
      if (value !== undefined && isValid(value)) result[name] = value;
    }
  }
  return result as unknown as Prefs;
}

function load(): Prefs {
  const base = { ...defaults, language: preferredLocale() };
  try {
    return sanitizePrefs(JSON.parse(localStorage.getItem(key) ?? 'null'), base);
  } catch {
    return base;
  }
}

export const prefs = createStore<Prefs>(load());

prefs.subscribe(() => {
  try {
    localStorage.setItem(key, JSON.stringify(prefs.get()));
  } catch {
    // Private window: settings last until the page is closed.
  }
});

export const usePref = <K extends keyof Prefs>(name: K): Prefs[K] => useStore(prefs, (state) => state[name]);

export const usePrefs = (): Prefs => useStore(prefs, (state) => state);

/** The profile that matches the current settings, or null once the reader has changed one. */
export function currentProfile(settings: ReadingSettings): ProfileName | null {
  const names = Object.keys(profiles) as ProfileName[];
  return (
    names.find((name) =>
      (Object.keys(profiles[name]) as (keyof ReadingSettings)[]).every((k) => profiles[name][k] === settings[k]),
    ) ?? null
  );
}
