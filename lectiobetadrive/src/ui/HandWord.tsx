import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';

import type { Handwriting } from '@/app/prefs';
import { pivotOf, splitStart } from '@/core/pivot';
import { letterShift, letterTilt } from '@/core/wave';

import './HandWord.css';

/** Height of the wave that carries the letters, in em. */
const amplitudes: Record<Handwriting, number> = { off: 0, light: 0.028, medium: 0.06, strong: 0.105 };

const arabic = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;

/** Scale that lets a word of this length fit, its pivot at `centre` standing at `target`. */
export function scaleFor(width: number, length: number, centre: number, target: number): number {
  const margin = Math.min(width * 0.03, 16);
  return Math.min(1, (target - margin) / Math.max(centre, 1), (width - target - margin) / Math.max(length - centre, 1));
}

interface Props {
  text: string;
  handwriting: Handwriting;
  /** Keep the pivot letter at `anchor` instead of centring the word. */
  aligned: boolean;
  wordStarts?: boolean;
  /** Place of the pivot, as a share of the width counted from the side where reading starts. */
  anchor?: number;
  className?: string;
}

/**
 * One word, or a few small ones, written along a wave. The pivot letter always lands on the same
 * point of the screen, and a word that would be too wide is made smaller.
 *
 * Arabic letters are joined, so an Arabic word is never cut into pieces.
 */
export function HandWord({ text, handwriting, aligned, wordStarts = false, anchor = 0.5, className = '' }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const rtl = arabic.test(text);
  const pivot = useMemo(() => pivotOf(text), [text]);

  const place = useCallback(() => {
    const [outer, inner] = [box.current, word.current];
    if (!outer || !inner) return;
    const width = outer.clientWidth;
    const length = inner.offsetWidth;
    if (!width || !length) return;
    const centre = aligned ? pivotCentre(inner, pivot) : length / 2;
    const target = width * (aligned ? (rtl ? 1 - anchor : anchor) : 0.5);
    const scale = scaleFor(width, length, centre, target);
    inner.style.transform = `translateX(${(target - centre * scale).toFixed(2)}px) scale(${scale.toFixed(4)})`;
  }, [aligned, anchor, pivot, rtl]);

  useLayoutEffect(place);

  useEffect(() => {
    const observer = new ResizeObserver(place);
    observer.observe(box.current!);
    document.fonts?.addEventListener?.('loadingdone', place);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', place);
    };
  }, [place]);

  return (
    <div ref={box} className={`hand-word hand-${handwriting} ${className}`} aria-hidden="true">
      <span ref={word} dir={rtl ? 'rtl' : 'ltr'}>
        {rtl || (handwriting === 'off' && !wordStarts) ? text : letters(text, pivot.index, amplitudes[handwriting], wordStarts)}
      </span>
    </div>
  );
}

function letters(text: string, pivot: number, amplitude: number, wordStarts: boolean) {
  const strong = new Set<number>();
  if (wordStarts) {
    for (const match of text.matchAll(/\S+/g)) {
      const [lead, start] = splitStart(match[0], 0.5);
      for (let i = 0; i < start.length; i += 1) strong.add(match.index + lead.length + i);
    }
  }
  const parts: { text: string; at: number }[] = [];
  for (const match of text.matchAll(/\P{M}\p{M}*/gu)) parts.push({ text: match[0], at: match.index });
  const centre = parts.findIndex((part) => part.at === pivot);
  return parts.map((part, i) => {
    const distance = i - Math.max(centre, 0);
    const style: CSSProperties | undefined = amplitude
      ? { transform: `translateY(${(-letterShift(distance, amplitude)).toFixed(4)}em) rotate(${(-letterTilt(distance, amplitude) * 0.6).toFixed(2)}deg)` }
      : undefined;
    return (
      <i key={i} data-pivot={part.at === pivot || undefined} className={strong.has(part.at) ? 'start' : undefined} style={style}>
        {part.text === ' ' ? '\u00A0' : part.text}
      </i>
    );
  });
}

/** Distance from the left edge of the word to the middle of its pivot letter, before scaling. */
function pivotCentre(inner: HTMLSpanElement, pivot: { index: number; length: number }): number {
  const letter = inner.querySelector<HTMLElement>('[data-pivot]');
  if (letter) return letter.offsetLeft + letter.offsetWidth / 2;
  const node = inner.firstChild;
  if (!node || node.nodeType !== 3) return inner.offsetWidth / 2;
  const range = document.createRange();
  range.setStart(node, Math.min(pivot.index, node.textContent!.length));
  range.setEnd(node, Math.min(pivot.index + pivot.length, node.textContent!.length));
  const letterBox = range.getBoundingClientRect();
  const whole = inner.getBoundingClientRect();
  if (!whole.width || !letterBox.width) return inner.offsetWidth / 2;
  return ((letterBox.left + letterBox.width / 2 - whole.left) * inner.offsetWidth) / whole.width;
}
