import type { TextModel } from './tokenize';

/**
 * Lectio draws a book as a wave. Its height follows the text: calm where words and sentences are
 * short, high where they are long. Nothing here comes from SinusEngine.
 */

/** Text density along the book, from 0 (light) to 1 (dense), in `buckets` equal parts. */
export function densityProfile(model: TextModel, buckets: number): number[] {
  const { words, sentence, sentenceStart, block, blocks } = model;
  if (words.length === 0) return Array.from({ length: buckets }, () => 0.5);
  const raw = Array.from({ length: buckets }, (_, bucket) => {
    const from = Math.floor((bucket * words.length) / buckets);
    const to = Math.max(from + 1, Math.floor(((bucket + 1) * words.length) / buckets));
    const step = Math.max(1, Math.floor((to - from) / 400));
    let load = 0;
    let count = 0;
    for (let i = from; i < to && i < words.length; i += step) {
      const s = sentence[i]!;
      const length = sentenceStart[s + 1]! - sentenceStart[s]!;
      const kind = blocks[block[i]!]!.kind;
      const letters = kind === 'table' || kind === 'code' ? 12 : Math.min(words[i]!.length, 16);
      load += letters + Math.min(length, 45) * 0.16;
      count += 1;
    }
    return load / Math.max(count, 1);
  });
  // Light smoothing, then stretch between the extremes so that every book has relief.
  const smooth = raw.map(
    (value, i) => ((raw[i - 1] ?? value) + value * 2 + (raw[i + 1] ?? value)) / 4,
  );
  const sorted = [...smooth].sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.05)]!;
  const high = sorted[Math.floor(sorted.length * 0.95)]!;
  if (high - low < 0.01) return smooth.map(() => 0.5);
  return smooth.map((value) => Math.min(Math.max((value - low) / (high - low), 0), 1));
}

export function sample(profile: readonly number[], at: number): number {
  if (profile.length === 0) return 0.5;
  const place = Math.min(Math.max(at, 0), 1) * (profile.length - 1);
  const index = Math.floor(place);
  const a = profile[index]!;
  const b = profile[Math.min(index + 1, profile.length - 1)]!;
  return a + (b - a) * (place - index);
}

export interface WaveShape {
  width: number;
  middle: number;
  amplitude: number;
  period: number;
  /** Smallest height, as a share of the amplitude. */
  floor?: number;
  phase?: number;
}

/** Height of the wave at `x`, so that a mark can ride on it. */
export function waveY(profile: readonly number[], x: number, shape: WaveShape): number {
  const { width, middle, amplitude, period, floor = 0.25, phase = 0 } = shape;
  const height = amplitude * (floor + (1 - floor) * sample(profile, width ? x / width : 0));
  return middle - height * Math.sin((2 * Math.PI * x) / period + phase);
}

/** SVG path of the wave. */
export function wavePath(profile: readonly number[], shape: WaveShape, step = 3): string {
  const points: string[] = [];
  for (let x = 0; x < shape.width; x += step) {
    points.push(`${x.toFixed(1)} ${waveY(profile, x, shape).toFixed(2)}`);
  }
  points.push(`${shape.width.toFixed(1)} ${waveY(profile, shape.width, shape).toFixed(2)}`);
  return `M${points.join('L')}`;
}

/** Vertical shift of a letter in the handwritten rendering, in em. Zero at the pivot. */
export function letterShift(distance: number, amplitude: number): number {
  return amplitude * Math.sin((2 * Math.PI * distance) / 7);
}

/** Tilt of the same letter, in degrees: the slope of the wave. */
export function letterTilt(distance: number, amplitude: number): number {
  const slope = ((2 * Math.PI * amplitude) / (7 * 0.52)) * Math.cos((2 * Math.PI * distance) / 7);
  return (Math.atan(slope) * 180) / Math.PI;
}
