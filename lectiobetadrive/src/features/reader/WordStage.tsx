import { useRef, type CSSProperties } from 'react';

import type { Handwriting } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { HandWord } from '@/ui/HandWord';

import { RhythmWave } from './RhythmWave';
import { useEngine } from './useEngine';
import { useFit } from './useFit';

import './stages.css';

export interface StageProps {
  engine: ReadingEngine;
  handwriting: Handwriting;
  pivot: boolean;
  /** The guide leaves a wave under the words. */
  trail: boolean;
  wordStarts: boolean;
  spotlight: boolean;
}

/** Place of the pivot, a little before the middle: most of a word stands after it. */
const ANCHOR = 0.42;

/** One word at a time, always at the same place and always at the same size. */
export function WordStage({ engine, handwriting, pivot, trail, wordStarts, spotlight }: StageProps) {
  const box = useRef<HTMLDivElement>(null);
  const fit = useFit(box, engine, { hand: `hand-${handwriting}`, anchor: pivot ? ANCHOR : null });
  const unit = useEngine(engine, (e) => e.unit);
  const text = engine.unitText(unit);
  const kind = engine.model.blocks[engine.block]?.kind;
  const titled = kind === 'heading' || kind === 'formula' || kind === 'figure';
  return (
    <div ref={box} className="word-stage" dir={engine.model.direction} style={{ '--fit': fit } as CSSProperties}>
      {titled ? (
        <p className={`title-card ${text.length > 60 ? 'long' : ''}`} dir="auto">
          {text}
        </p>
      ) : (
        <>
          <HandWord text={text} handwriting={handwriting} aligned={pivot} wordStarts={wordStarts} anchor={ANCHOR} />
          {pivot && trail && <RhythmWave engine={engine} anchor={ANCHOR} />}
          {pivot && <span className="pin" style={{ insetInlineStart: `${ANCHOR * 100}%` }} />}
        </>
      )}
      {spotlight && !titled && (
        <div className="neighbours" aria-hidden="true">
          <span style={{ width: `${ANCHOR * 100}%` }}>{engine.unitText(unit - 1)}</span>
          <span>{engine.unitText(unit + 1)}</span>
        </div>
      )}
    </div>
  );
}
