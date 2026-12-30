import { bareWord, bindsNext, isDegree, isEnclitic, isFunctionWord, opensPhrase, setPhraseLength } from './language';
import { isWholeBlock, type TextModel } from './tokenize';

/** The steps of a reading: first word of each step, and the step that holds each word. */
export interface Units {
  /** First word of each unit, with the total word count as a last entry. */
  start: Uint32Array;
  /** Unit of each word. */
  of: Uint32Array;
}

const MAX_WORDS = 5;
const MAX_CHARS = 28;
/** Past this length, a phrase that has already said something may close. */
const COMFORT_CHARS = 17;

const pauses = /[,;:.!?…؟،؛)\]»”"—–](?:\s*[»”"')\]])*$/u;

function toUnits(starts: number[], total: number): Units {
  const start = Uint32Array.from([...starts, total]);
  const of = new Uint32Array(total);
  for (let unit = 0; unit < starts.length; unit += 1) of.fill(unit, start[unit], start[unit + 1]);
  return { start, of };
}

/**
 * Cuts each sentence into short phrases that make sense together: "Les cellules produisent",
 * "de l'énergie", "grâce aux mitochondries." Deterministic: punctuation first, then the small
 * words that open a phrase, then length.
 */
export function phraseUnits(model: TextModel): Units {
  const { words, sentenceStart, block, blocks } = model;
  const starts: number[] = [];
  for (let s = 0; s + 1 < sentenceStart.length; s += 1) {
    const from = sentenceStart[s]!;
    const to = sentenceStart[s + 1]!;
    if (blocks[block[from]!]!.kind === 'heading') starts.push(from);
    else for (const start of joinSingles(model, cutSentence(model, from, to), to)) starts.push(start);
  }
  return toUnits(starts, words.length);
}

function cutSentence(model: TextModel, from: number, to: number): number[] {
  const { words, language } = model;
  const starts = [from];
  let start = from;
  let chars = words[from]!.length;
  let meaning = isFunctionWord(words[from]!, language) ? 0 : 1;

  for (let i = from + 1; i < to; i += 1) {
    const word = words[i]!;
    const previous = words[i - 1]!;
    const length = chars + 1 + word.length;
    const leans = isEnclitic(word) || bindsNext(previous, language);
    const full = i - start >= MAX_WORDS || length > MAX_CHARS + (leans ? 6 : 0);
    const opens = meaning > 0 && !leans && opensPhrase(word, language);
    const long = meaning > 1 && !leans && length > COMFORT_CHARS;
    if (pauses.test(previous) || full || opens || long) {
      let cut = i;
      // Never end on a word that announces the next one: "почти 20 % | вашей энергии".
      if (!pauses.test(previous)) {
        const leads = (k: number) =>
          leadsOn(model, k, !opens) || (cut < i && isDegree(words[k]!, language));
        while (cut - 1 > start && leads(cut - 1)) cut -= 1;
        // Only small words so far: "à peu près | le poids" is better left whole.
        if (!full && cut < i && cut - 1 === start && leads(start)) cut = start;
      }
      if (cut === start) {
        chars = length;
        if (!isFunctionWord(word, language)) meaning += 1;
        continue;
      }
      starts.push(cut);
      start = cut;
      chars = 0;
      meaning = 0;
      for (let k = cut; k < i; k += 1) {
        chars += words[k]!.length + 1;
        if (!isFunctionWord(words[k]!, language)) meaning += 1;
      }
      chars += word.length;
    } else {
      chars = length;
    }
    if (!isFunctionWord(word, language)) meaning += 1;
  }
  return starts;
}

function leadsOn(model: TextModel, word: number, withBinders: boolean): boolean {
  const text = model.words[word]!;
  if (pauses.test(text)) return false;
  const { language } = model;
  return (
    (opensPhrase(text, language) && isFunctionWord(text, language)) ||
    (withBinders && bindsNext(text, language))
  );
}

/** A phrase of one word joins its neighbour when both stay short enough. */
function joinSingles(model: TextModel, starts: number[], to: number): number[] {
  const { words } = model;
  const size = (from: number, end: number) => words.slice(from, end).join(' ').length;
  const kept = [...starts];
  for (let i = 0; i < kept.length; i += 1) {
    const start = kept[i]!;
    const end = kept[i + 1] ?? to;
    if (end - start > 1 || kept.length === 1) continue;
    const before = kept[i - 1];
    const after = kept[i + 2] ?? to;
    const canJoinBefore =
      before !== undefined && !pauses.test(words[start - 1]!) && size(before, end) <= MAX_CHARS;
    if (canJoinBefore) {
      kept.splice(i, 1);
      i -= 1;
    } else if (end < to && !pauses.test(words[start]!) && size(start, after) <= MAX_CHARS - 2) {
      kept.splice(i + 1, 1);
    }
  }
  return kept;
}

const MERGED_CHARS = 13;

/** Every word by itself: the finger stops where it wants. */
export function singleUnits(model: TextModel): Units {
  return toUnits(Array.from(model.words, (_, word) => word), model.words.length);
}

/**
 * Steps of the one-word mode. With `join`, small words travel with the word they introduce
 * ("de la mer") instead of flickering alone. A heading is always one step: a title card.
 */
export function wordUnits(model: TextModel, join: boolean): Units {
  const { words, language, sentence, block, blocks } = model;
  const starts: number[] = [];
  let i = 0;
  while (i < words.length) {
    starts.push(i);
    const source = blocks[block[i]!]!;
    if (source.kind === 'heading') {
      i = model.blockStart[block[i]! + 1]!;
      continue;
    }
    let end = i + 1;
    if (join && !isWholeBlock(source)) {
      const fixed = setPhraseLength(words.slice(i, Math.min(i + 3, model.sentenceStart[sentence[i]! + 1]!)), language);
      end = i + Math.max(fixed, 1);
      let text = words.slice(i, end).join(' ');
      while (
        end < words.length &&
        end - i < 3 &&
        sentence[end] === sentence[i] &&
        bareWord(words[end - 1]!).length <= 4 &&
        isFunctionWord(words[end - 1]!, language) &&
        !pauses.test(words[end - 1]!) &&
        text.length + 1 + words[end]!.length <= MERGED_CHARS
      ) {
        text += ` ${words[end]!}`;
        end += 1;
      }
    }
    i = end;
  }
  return toUnits(starts, words.length);
}
