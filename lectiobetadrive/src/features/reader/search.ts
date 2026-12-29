import type { TextModel } from '@/core/tokenize';

/** Text without case or accents, with the place of each letter in the original. */
interface Folded {
  text: string;
  /** Null when the two texts have the same length: places are then the same. */
  at: Uint32Array | null;
}

const strip = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\p{M}\u0640]/gu, '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s/g, ' ');

export function fold(text: string): Folded {
  const whole = strip(text);
  if (whole.length === text.length) return { text: whole, at: null };
  let folded = '';
  const at: number[] = [];
  for (const [letter, index] of [...text.matchAll(/./gsu)].map((match) => [match[0], match.index] as const)) {
    const plain = strip(letter);
    for (let i = 0; i < plain.length; i += 1) at.push(index);
    folded += plain;
  }
  at.push(text.length);
  return { text: folded, at: Uint32Array.from(at) };
}

const cache = new WeakMap<TextModel, (Folded | null)[]>();

export interface Hit {
  /** First word of the passage found. */
  word: number;
  before: string;
  match: string;
  after: string;
}

export function searchBook(model: TextModel, query: string, limit: number): Hit[] {
  const wanted = strip(query).replace(/ +/g, ' ').trim();
  if (wanted.length < 2) return [];
  let texts = cache.get(model);
  if (!texts) {
    texts = model.blocks.map((block, i) => (model.blockStart[i] === model.blockStart[i + 1] ? null : fold(block.text)));
    cache.set(model, texts);
  }
  const hits: Hit[] = [];
  for (let b = 0; b < texts.length; b += 1) {
    const folded = texts[b];
    if (!folded) continue;
    for (let i = folded.text.indexOf(wanted); i >= 0; i = folded.text.indexOf(wanted, i + wanted.length)) {
      const start = folded.at ? folded.at[i]! : i;
      const end = folded.at ? folded.at[i + wanted.length]! : i + wanted.length;
      const { text } = model.blocks[b]!;
      let word = model.blockStart[b]!;
      while (word + 1 < model.blockStart[b + 1]! && model.start[word + 1]! <= start) word += 1;
      const from = text.lastIndexOf(' ', Math.max(start - 45, 0)) + 1;
      const to = end + 70 >= text.length ? text.length : text.indexOf(' ', end + 60);
      hits.push({
        word,
        before: (from > 0 ? '…' : '') + text.slice(start - from > 60 ? start - 45 : from, start),
        match: text.slice(start, end),
        after: text.slice(end, to < 0 ? text.length : to) + (to >= 0 && to < text.length ? '…' : ''),
      });
      if (hits.length === limit) return hits;
    }
  }
  return hits;
}
