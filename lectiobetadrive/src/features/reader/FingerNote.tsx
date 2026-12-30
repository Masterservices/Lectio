import { Hand } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { ReadingEngine } from '@/core/engine';
import { Pace } from '@/core/pace';
import { useI18n } from '@/i18n';

import { useEngine } from './useEngine';

/** Time a measure stays on screen: a number that never stops moving is hard to ignore. */
const REFRESH = 4000;

/** Says what to do with the finger, then how fast it goes. */
export function FingerNote({ engine }: { engine: ReadingEngine }) {
  const { t } = useI18n();
  const playing = useEngine(engine, (e) => e.playing);
  const [speed, setSpeed] = useState<number | null>(null);
  useEffect(() => {
    const pace = new Pace();
    let shownAt = 0;
    return engine.subscribe(() => {
      if (!engine.led) return;
      const now = performance.now();
      const measure = pace.add(now, engine.wordsRead);
      if (measure === null || now - shownAt < REFRESH) return;
      shownAt = now;
      setSpeed(Math.round(measure / 5) * 5);
    });
  }, [engine]);
  if (playing) return null;
  return (
    <span className="chip finger-note">
      <Hand size={17} aria-hidden="true" />
      {speed === null ? t('fingerHint') : t('fingerPace', { speed: t('wpm', { n: speed }) })}
    </span>
  );
}
