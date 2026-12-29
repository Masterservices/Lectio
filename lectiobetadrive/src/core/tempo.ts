import { bareWord, isFunctionWord } from './language';
import { isWholeBlock, type TextModel } from './tokenize';

/*
 * Adaptive timing: T = T0 × length × punctuation × familiarity × structure, as in section 7 of the
 * master specification. The values are experimental settings, not scientific constants.
 *
 * Weights are then scaled so that their average over the book is exactly 1. The speed chosen by
 * the reader is therefore the true average: time given to a hard word is taken from easy ones.
 */

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

function lengthFactor(letters: number): number {
  if (letters <= 3) return 0.8;
  if (letters <= 6) return 1;
  return Math.min(1 + (letters - 6) * 0.05, 1.6);
}

function punctuationFactor(word: string, endsBlock: boolean): number {
  if (endsBlock) return 2.1;
  if (/[.!?…؟](?:[\s"»”’')\]])*$/u.test(word)) return 1.75;
  if (/[,;:،؛—–)](?:[\s"»”’'])*$/u.test(word)) return 1.35;
  return 1;
}

/** Time given to each word, relative to the reader's speed. The average is 1. */
export function wordWeights(model: TextModel, adaptive: boolean): Float32Array {
  const { words, language, block, blocks, blockStart } = model;
  const weights = new Float32Array(words.length).fill(1);
  if (!adaptive || words.length === 0) return weights;

  const seen = new Map<string, number>();
  const effort = new Float32Array(words.length);
  const pause = new Float32Array(words.length);

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]!;
    const source = blocks[block[i]!]!;
    if (isWholeBlock(source)) {
      effort[i] = 1;
      pause[i] = 1;
      continue;
    }
    const bare = bareWord(word);
    const letters = bare.length;
    const times = seen.get(bare) ?? 0;
    seen.set(bare, times + 1);

    // Familiarity is learnt from the book itself: a long word met for the first time gets more
    // time than one the reader has already seen ten times.
    let familiarity = 1;
    if (/\p{N}/u.test(bare)) familiarity = 1.35;
    else if (isFunctionWord(word, language)) familiarity = 0.9;
    else if (letters >= 7 && times === 0) familiarity = 1.18;
    else if (times >= 5) familiarity = 0.92;

    effort[i] = lengthFactor(letters) * familiarity;
    const last = i + 1 === blockStart[block[i]! + 1]!;
    pause[i] = punctuationFactor(word, last) * (source.kind === 'heading' ? 1.25 : 1);
  }

  let sum = 0;
  for (let i = 0; i < words.length; i += 1) {
    // Neighbours soften each other, so the rhythm never jumps from one word to the next.
    const before = effort[i - 1] ?? effort[i]!;
    const after = effort[i + 1] ?? effort[i]!;
    const smooth = before * 0.2 + effort[i]! * 0.6 + after * 0.2;
    weights[i] = clamp(smooth * pause[i]!, 0.6, 2.8);
    sum += weights[i]!;
  }
  const average = sum / words.length;
  for (let i = 0; i < words.length; i += 1) weights[i] = weights[i]! / average;
  return weights;
}

/** Duration of words [from, to) in milliseconds. */
export function durationOf(weights: Float32Array, from: number, to: number, wpm: number): number {
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += weights[i]!;
  return (sum * 60000) / wpm;
}

/** Real speed over words [from, to): slower than the setting where the text is dense. */
export function localSpeed(weights: Float32Array, from: number, to: number, wpm: number): number {
  if (to <= from) return wpm;
  return ((to - from) * 60000) / durationOf(weights, from, to, wpm);
}

/** The first steps after pressing play are longer, so the eye has time to settle. */
export function settleFactor(step: number): number {
  return step >= 6 ? 1 : 1.7 - step * (0.7 / 6);
}
