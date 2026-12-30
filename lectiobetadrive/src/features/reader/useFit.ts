import { useLayoutEffect, useState, type RefObject } from 'react';

import { usePref } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { pivotOf } from '@/core/pivot';
import { scaleFor } from '@/ui/HandWord';

import { useEngine } from './useEngine';
import { useShape } from './useShape';

/** Share of the steps that may still be made smaller: one very long word must not shrink a whole book. */
const RARE = 0.015;
const SMALLEST = 0.68;
/** Steps measured, spread over the whole book. */
const SAMPLE = 500;

interface Look {
  /** Class that gives the letters their shape. */
  hand: string;
  /** Place of the pivot letter, or null when the words are centred. */
  anchor: number | null;
}

function measure(box: HTMLElement, engine: ReadingEngine, { hand, anchor }: Look): number {
  const { model, units } = engine;
  const width = box.clientWidth;
  const count = units.start.length - 1;
  if (!width || count < 1) return 1;
  const probe = document.createElement('div');
  probe.className = `hand-word probe ${hand}`;
  for (let unit = 0; unit < count; unit += Math.ceil(count / SAMPLE)) {
    const { kind } = model.blocks[model.block[units.start[unit]!]!]!;
    if (kind === 'heading' || kind === 'formula' || kind === 'figure' || kind === 'table' || kind === 'code') continue;
    probe.appendChild(document.createElement('span')).textContent = engine.unitText(unit);
  }
  box.append(probe);
  const scales = Array.from(probe.children, (span) => {
    const text = span.textContent!;
    const length = (span as HTMLElement).offsetWidth;
    const pivot = pivotOf(text);
    const centre = anchor === null ? 0.5 : (pivot.index + pivot.length / 2) / text.length;
    return scaleFor(width, length, length * centre, width * (anchor ?? 0.5));
  }).sort((a, b) => a - b);
  probe.remove();
  return Math.max(scales[Math.floor(scales.length * RARE)] ?? 1, SMALLEST);
}

/**
 * One size for the whole book: the largest at which nearly every step fits the width. Without it,
 * the words would grow and shrink before the eye.
 */
export function useFit(box: RefObject<HTMLElement | null>, engine: ReadingEngine, { hand, anchor }: Look): number {
  const [fit, setFit] = useState(1);
  const shape = useShape(box);
  const textSize = usePref('textSize');
  const steps = useEngine(engine, (e) => e.units.start.length);
  useLayoutEffect(() => {
    if (shape) setFit(measure(box.current!, engine, { hand, anchor }));
  }, [box, engine, hand, anchor, shape, textSize, steps]);
  return fit;
}
