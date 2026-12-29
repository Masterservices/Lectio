import type { Handwriting } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { HandWord } from '@/ui/HandWord';

import { useEngine } from './useEngine';

import './stages.css';

export interface StageProps {
  engine: ReadingEngine;
  handwriting: Handwriting;
  pivot: boolean;
  wordStarts: boolean;
}

/** Place of the pivot, a little before the middle: most of a word stands after it. */
const ANCHOR = 0.42;

/** The orange point: a dot under the letter where the eye rests, and its fading tail. */
export function Pin({ at }: { at: number }) {
  return <span className="pin" style={{ insetInlineStart: `${at * 100}%` }} />;
}

/** One word at a time, always at the same place. */
export function WordStage({ engine, handwriting, pivot, wordStarts, spotlight }: StageProps & { spotlight: boolean }) {
  const unit = useEngine(engine, (e) => e.unit);
  const text = engine.unitText(unit);
  const block = engine.model.blocks[engine.block];
  if (!block) return null;
  if (block.kind === 'heading' || block.kind === 'formula' || block.kind === 'figure') {
    return (
      <div className="word-stage">
        <p className={`title-card ${text.length > 60 ? 'long' : ''}`} dir="auto">
          {text}
        </p>
      </div>
    );
  }
  return (
    <div className="word-stage" dir={engine.model.direction}>
      <HandWord text={text} handwriting={handwriting} aligned={pivot} wordStarts={wordStarts} anchor={ANCHOR} />
      {pivot && <Pin at={ANCHOR} />}
      {spotlight && (
        <div className="neighbours" aria-hidden="true">
          <span style={{ width: `${ANCHOR * 100}%` }}>{engine.unitText(unit - 1)}</span>
          <span>{engine.unitText(unit + 1)}</span>
        </div>
      )}
    </div>
  );
}
