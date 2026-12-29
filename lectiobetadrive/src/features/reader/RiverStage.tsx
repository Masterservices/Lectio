import type { CSSProperties } from 'react';

import { HandWord } from '@/ui/HandWord';

import { useEngine } from './useEngine';
import { Pin, type StageProps } from './WordStage';

import './stages.css';

const ANCHOR = 0.5;

/** Sideways place of a phrase, in share of the width: the river bends, the present stays still. */
const bend = (distance: number) => Math.sin(distance * 0.95) * 13;

/**
 * Phrases flow from bottom to top along a river. The one being read is always at the same place,
 * between what has just been said and what comes next.
 */
export function RiverStage({ engine, handwriting, pivot, wordStarts, spotlight }: StageProps & { spotlight: boolean }) {
  const unit = useEngine(engine, (e) => e.unit);
  const last = engine.units.start.length - 2;
  const [before, after] = spotlight ? [1, 1] : [2, 5];
  const rows: number[] = [];
  for (let i = Math.max(unit - before - 1, 0); i <= Math.min(unit + after + 1, last); i += 1) rows.push(i);
  return (
    <div className="river" dir={engine.model.direction}>
      {rows.map((row) => {
        const distance = row - unit;
        const far = Math.abs(distance);
        const visible = distance >= -before && distance <= after;
        const heading = engine.model.blocks[engine.model.block[engine.units.start[row]!]!]?.kind === 'heading';
        const style = {
          '--row': distance + Math.sign(distance) * 0.35,
          '--bend': `${bend(distance)}%`,
          '--size': far === 0 ? 1 : far === 1 ? 0.62 : 0.52,
          opacity: !visible ? 0 : far === 0 ? 1 : 0.7 / far ** 0.8,
        } as CSSProperties;
        return (
          <div key={row} className={`river-row ${heading ? 'heading' : ''}`} style={style} data-word={distance ? engine.units.start[row] : undefined}>
            <HandWord
              text={engine.unitText(row)}
              handwriting={heading ? 'off' : handwriting}
              aligned={pivot}
              wordStarts={wordStarts && !heading}
              anchor={ANCHOR}
            />
          </div>
        );
      })}
      {pivot && <Pin at={ANCHOR} />}
    </div>
  );
}
