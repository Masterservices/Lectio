import { bareWord, isFunctionWord } from './language';
import type { TextModel } from './tokenize';
import type { TextLanguage } from './types';

/** A sentence that was just read, with one word missing. */
export interface GapQuestion {
  before: string;
  after: string;
  answer: string;
  choices: string[];
}

/** What the word before announces: a noun after "the", a verb after "they". */
type Role = 'noun' | 'verb';

interface Candidate {
  text: string;
  bare: string;
  capital: boolean;
  /** Roles in which the book uses this word. */
  roles: Set<Role>;
}

const list = (text: string) => new Set(text.split(' '));

/** German nouns have their capital, Arabic ones their article: see `sameShape`. */
const announces: Partial<Record<TextLanguage, Record<Role, Set<string>>>> = {
  fr: {
    noun: list('le la les un une des du de au aux en ce cet cette ces mon ma mes son sa ses notre nos votre vos leur leurs chaque quelques plusieurs par sans sous sur dans avec vers chez entre'),
    verb: list('je tu il elle on nous vous ils elles ne se me te qui'),
  },
  en: {
    noun: list('the a an my your his her its our their this these those some any each every of in on at with without into from by'),
    verb: list('i you he she it we they to would will can could may might should must did does do who'),
  },
  de: {
    noun: list('der die das den dem des ein eine einen einem einer eines'),
    verb: list('ich du er sie es wir ihr man zu nicht'),
  },
  ru: {
    noun: list('в во на с со к ко о об от до из за по под над при для без через между перед после около среди'),
    verb: list('я ты он она оно мы вы они не кто'),
  },
};

function roleOf(model: TextModel, word: number): Role | null {
  const known = announces[model.language];
  if (!known || word === 0 || model.sentence[word] !== model.sentence[word - 1]) return null;
  const before = bareWord(model.words[word - 1]!);
  if (known.noun.has(before)) return 'noun';
  return known.verb.has(before) ? 'verb' : null;
}

/** Arabic articles and joined letters: "البحر" must not stand alone among verbs. */
const article = /^[وفبكل]?ال/;
const sameShape = (a: string, b: string) => article.test(a) === article.test(b);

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
  return { text, bare: bareWord(text), capital, roles: new Set() };
}

/** Arabic joins small words to the next one: "لخلية" holds "خلية". */
const core = (bare: string) => bare.replace(/^[وف]?[بكل]?(?:ال)?(?=.{3})/u, '');

/** Two forms of one word: both could be right, so they never meet in a question. */
function related(a: string, b: string): boolean {
  const [x, y] = [core(a), core(b)];
  return x.includes(y.slice(0, 4)) || y.includes(x.slice(0, 4)) || x.slice(1) === y.slice(1);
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
    if (!found) continue;
    if (!pool.has(found.bare)) pool.set(found.bare, found);
    const role = roleOf(model, i);
    if (role) pool.get(found.bare)!.roles.add(role);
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
      const role = roleOf(model, word);
      // A wrong answer has to fit the sentence: "faire de | lumière", not "faire de | tendit".
      const fits = (other: Candidate) => (role && other.roles.size > 0 ? (other.roles.has(role) ? 5 : -6) : 0);
      const wrong = others
        .filter(
          (other) =>
            !inSentence.has(other.bare) &&
            other.capital === found.capital &&
            !related(other.bare, found.bare) &&
            Math.abs(other.bare.length - found.bare.length) <= 4,
        )
        .map((other) => ({
          other,
          score:
            fits(other) +
            (sameShape(other.bare, found.bare) ? 0 : -6) +
            sharedEnding(other.bare, found.bare) * 2 -
            Math.abs(other.bare.length - found.bare.length) * 0.5 +
            random() * 1.5,
        }))
        .sort((a, b) => b.score - a.score);
      const chosen: Candidate[] = [];
      for (const { other } of wrong) {
        if (chosen.some((c) => related(c.bare, other.bare))) continue;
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
