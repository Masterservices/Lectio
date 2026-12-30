import { ChevronDown, FastForward, Minus, Pause, Play, Plus, Rewind, RotateCcw } from 'lucide-react';

import { FASTEST, SLOWEST, usePref } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { useI18n } from '@/i18n';

import { backLabel, forwardLabel, stepOf, type Controls } from './controls';
import { useEngine } from './useEngine';

interface Props {
  engine: ReadingEngine;
  controls: Controls;
  onSpeed: () => void;
}

export function Transport({ engine, controls, onSpeed }: Props) {
  const { t } = useI18n();
  const playing = useEngine(engine, (e) => e.playing);
  const ended = useEngine(engine, (e) => e.halt === 'end');
  const waiting = useEngine(engine, (e) => e.halt === 'wait');
  const step = stepOf(engine, usePref('step'));
  const wpm = usePref('wpm');
  return (
    <div className="transport">
      <div className="transport-main">
        <button type="button" className="transport-step" onClick={() => controls.move(-1)}>
          <span className="transport-label">{t(backLabel[step])}</span>
          <Rewind size={25} className="flip" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="transport-play"
          data-play
          aria-label={t(playing ? 'pause' : ended ? 'replay' : 'play')}
          disabled={waiting}
          onClick={controls.toggle}
        >
          {playing ? <Pause size={32} fill="currentColor" strokeWidth={0} /> : ended ? <RotateCcw size={30} /> : <Play size={32} className="play-glyph flip" fill="currentColor" strokeWidth={0} />}
        </button>
        <button type="button" className="transport-step" onClick={() => controls.move(1)}>
          <FastForward size={25} className="flip" aria-hidden="true" />
          <span className="transport-label">{t(forwardLabel[step])}</span>
        </button>
      </div>
      <div className="speed-stepper">
        <button type="button" className="icon-button" aria-label={t('slower')} disabled={wpm <= SLOWEST} onClick={() => controls.changeSpeed(-25)}>
          <Minus size={20} />
        </button>
        <button type="button" className="speed-button" aria-haspopup="dialog" onClick={onSpeed}>
          <span className="numbers">{t('wpm', { n: wpm })}</span>
          <ChevronDown size={18} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-label={t('faster')} disabled={wpm >= FASTEST} onClick={() => controls.changeSpeed(25)}>
          <Plus size={20} />
        </button>
      </div>
    </div>
  );
}
