import { useLayoutEffect, useRef, type CSSProperties } from 'react';

import { HandWord } from '@/ui/HandWord';

import { RiverGuide } from './RiverGuide';
import { useEngine } from './useEngine';
import { useFit } from './useFit';
import { useShape } from './useShape';
import type { StageProps } from './WordStage';

import './stages.css';

/** Sideways place of a phrase, in share of the width: the river bends, the present stays still. */
const bend = (distance: number) => Math.sin(distance * 0.95) * 7;

/**
 * Phrases flow from bottom to top along a river. The one being read is always at the same place,
 * between what has just been said and what comes next.
 */
export function RiverStage({ engine, handwriting, pivot, trail, wordStarts, spotlight }: StageProps) {
  const unit = useEngine(engine, (e) => e.unit);
  const river = useRef<HTMLDivElement>(null);
  const point = useRef<HTMLSpanElement>(null);
  const guide = useRef<RiverGuide | null>(null);
  const fit = useFit(river, engine, { hand: `hand-${handwriting}`, anchor: null });
  const shape = useShape(river);

  useLayoutEffect(() => {
    if (!pivot) return;
    guide.current = new RiverGuide(engine, river.current!, point.current!);
    return () => {
      guide.current!.destroy();
      guide.current = null;
    };
  }, [engine, pivot, trail]);
  useLayoutEffect(() => guide.current?.layout(), [engine, engine.model, pivot, trail, unit, fit, shape, handwriting, wordStarts]);

  const last = engine.units.start.length - 2;
  const [before, after] = spotlight ? [1, 1] : [2, 5];
  const rows: number[] = [];
  for (let i = Math.max(unit - before - 1, 0); i <= Math.min(unit + after + 1, last); i += 1) rows.push(i);
  return (
    <div ref={river} className="river" dir={engine.model.direction} style={{ '--fit': fit } as CSSProperties}>
      {rows.map((row) => {
        const distance = row - unit;
        const far = Math.abs(distance);
        const visible = distance >= -before && distance <= after;
        const heading = engine.model.blocks[engine.model.block[engine.units.start[row]!]!]?.kind === 'heading';
        const style = {
          '--row': distance + Math.sign(distance) * 0.2,
          '--bend': `${bend(distance)}%`,
          '--zoom': far === 0 ? 1 : far === 1 ? 0.82 : 0.74,
          opacity: !visible ? 0 : far === 0 ? 1 : 0.46 / far ** 0.6,
        } as CSSProperties;
        return (
          <div
            key={row}
            className={`river-row ${heading ? 'heading' : ''}`}
            style={style}
            data-row={row}
            data-word={distance ? engine.units.start[row] : undefined}
          >
            <HandWord text={engine.unitText(row)} handwriting={heading ? 'off' : handwriting} aligned={false} wordStarts={wordStarts && !heading} />
            {pivot && trail && distance <= 0 && (
              <svg className="trace" aria-hidden="true">
                <path />
              </svg>
            )}
          </div>
        );
      })}
      {pivot && <span ref={point} className="guide-point" />}
    </div>
  );
}
