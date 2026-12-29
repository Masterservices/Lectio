import { bareWord, isFunctionWord } from './language';
import type { TextModel } from './tokenize';

/** A sentence that was just read, with one word missing. */
export interface GapQuestion {
  before: string;
  after: string;
  answer: string;
  choices: string[];
}

interface Candidate {
  text: string;
  bare: string;
  capital: boolean;
}

const plain = /^\p{L}+$/u;

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function candidate(model: TextModel, word: number): Candidate | null {
  const raw = model.words[word]!;
  const text = raw.replace(/^[^\p{L}]+/u, '').replace(/[^\p{L}]+$/u, '');
  const shortest = model.language === 'ar' ? 4 : 5;
  if (!plain.test(text) || text.length < shortest || isFunctionWord(raw, model.language)) return null;
  const capital = text[0] !== text[0]!.toLowerCase();
  if (capital && text === text.toUpperCase() && text !== text.toLowerCase()) return null;
  return { text, bare: bareWord(text), capital };
}

const sharedEnding = (a: string, b: string) => {
  let count = 0;
  while (count < 4 && count < a.length && a[a.length - 1 - count] === b[b.length - 1 - count]) count += 1;
  return count;
};

/**
 * Gap questions on words [from, to). They measure whether the passage was followed, not deep
 * understanding, and are built on the device from the book alone.
 */
export function makeQuiz(
  model: TextModel,
  from: number,
  to: number,
  count: number,
  random: () => number = Math.random,
): GapQuestion[] {
  const { sentence, sentenceStart, block, blocks, start, end, language } = model;
  if (to - from < 40) return [];

  // Wrong answers come from the book around the passage, so they fit its subject.
  const pool = new Map<string, Candidate>();
  const reach = 1500;
  for (let i = Math.max(from - reach, 0); i < Math.min(to + reach, model.words.length); i += 1) {
    const kind = blocks[block[i]!]!.kind;
    if (kind !== 'text' && kind !== 'item' && kind !== 'quote') continue;
    const found = candidate(model, i);
    if (found && !pool.has(found.bare)) pool.set(found.bare, found);
  }
  const others = [...pool.values()];

  const usable: number[] = [];
  for (let s = sentence[from]!; s <= sentence[to - 1]!; s += 1) {
    const first = sentenceStart[s]!;
    const last = sentenceStart[s + 1]!;
    const kind = blocks[block[first]!]!.kind;
    if (first < from || last > to || last - first < 7 || last - first > 34) continue;
    if (kind === 'text' || kind === 'item' || kind === 'quote') usable.push(s);
  }

  const questions: GapQuestion[] = [];
  const used = new Set<string>();
  // One question per part of the passage, so that the whole of it is covered.
  for (let part = 0; part < count; part += 1) {
    const slice = usable.slice(
      Math.floor((part * usable.length) / count),
      Math.floor(((part + 1) * usable.length) / count),
    );
    for (const s of shuffle(slice, random)) {
      const question = ask(s);
      if (!question) continue;
      questions.push(question);
      break;
    }
  }
  return questions;

  function ask(s: number): GapQuestion | null {
    const first = sentenceStart[s]!;
    const last = sentenceStart[s + 1]!;
    const inSentence = new Set<string>();
    for (let i = first; i < last; i += 1) inSentence.add(bareWord(model.words[i]!));

    const targets: { word: number; found: Candidate }[] = [];
    for (let i = first + 1; i < last; i += 1) {
      const found = candidate(model, i);
      if (!found || used.has(found.bare)) continue;
      // Names are guessed, not understood. German writes every noun with a capital.
      if (found.capital && language !== 'de') continue;
      targets.push({ word: i, found });
    }
    for (const { word, found } of shuffle(targets, random)) {
      const stem = found.bare.slice(0, 4);
      const wrong = others
        .filter(
          (other) =>
            !inSentence.has(other.bare) &&
            other.capital === found.capital &&
            other.bare.slice(0, 4) !== stem &&
            Math.abs(other.bare.length - found.bare.length) <= 4,
        )
        .map((other) => ({
          other,
          score:
            sharedEnding(other.bare, found.bare) * 2 -
            Math.abs(other.bare.length - found.bare.length) * 0.5 +
            random() * 1.5,
        }))
        .sort((a, b) => b.score - a.score);
      const chosen: Candidate[] = [];
      for (const { other } of wrong) {
        if (chosen.some((c) => c.bare.slice(0, 4) === other.bare.slice(0, 4))) continue;
        chosen.push(other);
        if (chosen.length === 3) break;
      }
      if (chosen.length < 3) continue;
      const source = blocks[block[word]!]!.text;
      const raw = model.words[word]!;
      const at = start[word]! + raw.indexOf(found.text);
      used.add(found.bare);
      return {
        before: source.slice(start[first]!, at).trimStart(),
        after: source.slice(at + found.text.length, end[last - 1]!).trimEnd(),
        answer: found.text,
        choices: shuffle([found.text, ...chosen.map((c) => c.text)], random),
      };
    }
    return null;
  }
}
