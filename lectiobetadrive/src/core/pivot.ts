/** A letter with its accents, as [index in the string, length]. */
type Cluster = [number, number];

function clusters(text: string): Cluster[] {
  return [...text.matchAll(/[\p{L}\p{N}]\p{M}*/gu)].map((match) => [match.index, match[0].length]);
}

/**
 * The letter where the eye settles: slightly before the middle of the word. This is a visual
 * anchor, not a promise of better understanding.
 */
export function pivotOf(text: string): { index: number; length: number } {
  const letters = clusters(text);
  if (letters.length === 0) return { index: 0, length: Math.min(1, text.length) };
  const [index, length] = letters[Math.floor((letters.length - 1) * 0.4)]!;
  return { index, length };
}

/**
 * Splits a word for word-start emphasis. `strength` goes from 0 (off) to 1; accents and case are
 * never changed.
 */
export function splitStart(word: string, strength: number): [lead: string, start: string, rest: string] {
  const letters = clusters(word);
  if (strength <= 0 || letters.length === 0) return ['', '', word];
  const share = 0.25 + strength * 0.35;
  const count = letters.length <= 3 ? 1 : Math.max(1, Math.round(letters.length * share));
  const first = letters[0]![0];
  const last = letters[count - 1]!;
  const cut = last[0] + last[1];
  return [word.slice(0, first), word.slice(first, cut), word.slice(cut)];
}
