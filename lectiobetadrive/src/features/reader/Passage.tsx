import { useLayoutEffect, useRef } from 'react';

import { usePref } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';

import { stepOf } from './controls';
import { wordLines, type LineBox } from './textRects';
import { useEngine } from './useEngine';

const ROOM = 6;

/**
 * During a pause, lights up the sentence, the paragraph or the section that the arrows would leave.
 * Without it, nothing on the page tells one choice from another.
 */
export function Passage({ engine, layout }: { engine: ReadingEngine; layout: string }) {
  const layer = useRef<HTMLDivElement>(null);
  const step = stepOf(engine, usePref('step'));
  const word = useEngine(engine, (e) => (e.playing || e.led || e.halt !== null ? -1 : e.word));
  useLayoutEffect(() => {
    const outer = layer.current!;
    const sheet = outer.parentElement!;
    if (word < 0) return outer.replaceChildren();
    const { model } = engine;
    const [from, to] = engine.passage(step);
    let boxes: LineBox[];
    if (step === 'sentence') {
      boxes = wordLines(sheet, model, from, to);
    } else {
      // Only the blocks around the reading are drawn.
      const origin = sheet.getBoundingClientRect();
      const [first, last] = [model.block[from]!, model.block[to - 1]!];
      const drawn = Array.from(sheet.querySelectorAll<HTMLElement>('[data-block]')).filter(({ dataset }) => +dataset.block! >= first && +dataset.block! <= last);
      const rects = drawn.map((element) => element.getBoundingClientRect());
      boxes =
        rects.length === 0
          ? []
          : [
              {
                left: Math.min(...rects.map(({ left }) => left)) - origin.left,
                right: Math.max(...rects.map(({ right }) => right)) - origin.left,
                top: Math.min(...rects.map(({ top }) => top)) - origin.top,
                bottom: Math.max(...rects.map(({ bottom }) => bottom)) - origin.top,
              },
            ];
    }
    outer.replaceChildren(
      ...boxes.map(({ left, right, top, bottom }) => {
        const mark = document.createElement('span');
        mark.className = step === 'sentence' ? 'passage' : 'passage whole';
        Object.assign(mark.style, {
          left: `${left - ROOM}px`,
          top: `${top - 1}px`,
          width: `${right - left + ROOM * 2}px`,
          height: `${bottom - top + 2}px`,
        });
        return mark;
      }),
    );
  }, [engine, layout, step, word]);
  return <div ref={layer} className="marks" aria-hidden="true" />;
}
