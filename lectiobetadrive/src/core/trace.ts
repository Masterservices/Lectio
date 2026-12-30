/**
 * The path of the guide under a line of text: one wave per word, long under long words, short under
 * small ones, so the line drawn shows the rhythm of the sentence. Distances are measured from the
 * side where the reading starts, so Arabic needs no special case. Nothing here comes from
 * SinusEngine.
 */
export interface LineMap {
  /** Words [from, to) stand on the line. */
  from: number;
  to: number;
  /** Where the reading of the line starts, in pixels, and where it goes: 1 to the right, -1 to the left. */
  start: number;
  side: 1 | -1;
  /** Distance to each word, in the order of the eye, then the length of the line. */
  at: number[];
  /** Share of the time of the line spent before each of these places, from 0 to 1. */
  time: number[];
  top: number;
  bottom: number;
  /** Height of the middle of the wave. */
  base: number;
  /** Largest swing of the wave on each side of its middle. Zero under a table or a figure. */
  swing: number;
}

export const lengthOf = (line: LineMap) => line.at[line.at.length - 1]!;

/** Last place of `sorted` that is not after `value`, never the final one. */
function pieceAt(sorted: number[], value: number): number {
  let piece = 0;
  while (piece + 2 < sorted.length && sorted[piece + 1]! <= value) piece += 1;
  return piece;
}

/**
 * Distance reached when `share` of the time of the line has passed. A part of this time, `turn`,
 * is spent on the way back to its start.
 */
export function distanceAt({ at, time }: LineMap, share: number, turn = 0): number {
  const read = (share - turn) / (1 - turn);
  const piece = pieceAt(time, read);
  const span = time[piece + 1]! - time[piece]!;
  const inside = span > 0 ? Math.min(Math.max((read - time[piece]!) / span, 0), 1) : 1;
  return at[piece]! + (at[piece + 1]! - at[piece]!) * inside;
}

/** Height of the guide above (negative) or below its base line, at a distance from the start. */
export function waveAt(line: LineMap, distance: number): number {
  if (line.swing <= 0) return 0;
  const { at, top, bottom, swing } = line;
  const height = bottom - top;
  const piece = pieceAt(at, distance);
  const word = at[piece + 1]! - at[piece]!;
  if (word <= 0) return 0;
  // A very long word carries several waves of about seven letters.
  const wave = word / Math.max(1, Math.round(word / (height * 2.6)));
  const rise = Math.min(height * 0.03 + wave * 0.042, swing);
  return -rise * Math.sin((2 * Math.PI * (distance - at[piece]!)) / wave);
}

/** SVG path of the guide from `from` to the end of the line, in the coordinates of the page. */
export function tracePath(line: LineMap, from = 0, step = 1.5): string {
  const end = lengthOf(line);
  const points: string[] = [];
  const add = (distance: number) =>
    points.push(`${(line.start + line.side * distance).toFixed(1)} ${(line.base + waveAt(line, distance)).toFixed(2)}`);
  for (let distance = from; distance < end; distance += step) add(distance);
  add(end);
  return `M${points.join('L')}`;
}

/** Words of the line whose middle has been passed. */
export function wordsPassed({ at }: LineMap, distance: number): number {
  let passed = 0;
  while (passed + 1 < at.length && (at[passed]! + at[passed + 1]!) / 2 <= distance) passed += 1;
  return passed;
}

/** Starts and ends gently. */
export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : (1 - Math.cos(Math.PI * t)) / 2);
