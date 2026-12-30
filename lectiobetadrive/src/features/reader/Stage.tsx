import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { prefs } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { useI18n } from '@/i18n';

import { clampSpeed, type Controls } from './controls';
import { wordAtPoint } from './textRects';

/** A press longer than this is held, not tapped. */
export const HOLD = 350;
/** In finger mode, time after which a touch is no longer a tap, in milliseconds. */
const REST = 700;

interface Props {
  engine: ReadingEngine;
  controls: Controls;
  /** The stage shows a page that scrolls, not a single word. */
  paged: boolean;
  /** Sliding along the page highlights the words: the guide of the page takes care of it. */
  finger: boolean;
  onHurry: (on: boolean) => void;
  children: ReactNode;
}

interface Press {
  id: number;
  x: number;
  y: number;
  wpm: number;
  axis: 'x' | 'y' | null;
  held: boolean;
  timer: number;
}

/**
 * The surface under the finger. Tap: read or pause. Hold: faster. Sideways: previous or next
 * sentence. Up and down: speed. Every gesture also has a button and a key.
 */
export function Stage({ engine, controls, paged, finger, onHurry, children }: Props) {
  const { t } = useI18n();
  const press = useRef<Press | null>(null);
  const [speed, setSpeed] = useState<number | null>(null);

  useEffect(() => () => window.clearTimeout(press.current?.timer), []);

  const release = (event: PointerEvent, cancelled: boolean) => {
    const start = press.current;
    if (!start || start.id !== event.pointerId) return;
    press.current = null;
    window.clearTimeout(start.timer);
    setSpeed(null);
    if (start.held) return onHurry(false);
    if (cancelled) return;
    if (!start.axis) return tap(event.clientX, event.clientY);
    if (finger) return;
    const dx = event.clientX - start.x;
    // With a mouse, a sideways movement on the page selects text.
    if (start.axis !== 'x' || Math.abs(dx) < 48 || (paged && event.pointerType === 'mouse')) return;
    const forward = engine.model.direction === 'rtl' ? dx > 0 : dx < 0;
    controls.move(forward ? 1 : -1, 'sentence');
  };

  const tap = (x: number, y: number) => {
    if (engine.playing) return controls.pause();
    const target = document.elementFromPoint(x, y);
    const page = target?.closest<HTMLElement>('.flow');
    const row = target?.closest('[data-word]')?.getAttribute('data-word');
    const word = page ? wordAtPoint(page, engine.model, x, y) : row ? Number(row) : null;
    if (word === null) controls.play();
    else engine.seek(word, performance.now());
  };

  return (
    <div
      className={`stage ${paged ? 'paged' : ''} ${finger ? 'finger' : ''}`}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as Element).closest('button, a, [data-still]')) return;
        const timer = window.setTimeout(() => {
          // A finger that rests on the text is about to read: it does not choose a word.
          if (finger) press.current = null;
          if (!press.current || (paged && !engine.playing)) return;
          press.current.held = true;
          onHurry(true);
        }, finger ? REST : HOLD);
        press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, wpm: prefs.get().wpm, axis: null, held: false, timer };
      }}
      onPointerMove={(event) => {
        const start = press.current;
        if (!start || start.id !== event.pointerId || start.held) return;
        const [dx, dy] = [event.clientX - start.x, event.clientY - start.y];
        if (!start.axis) {
          if (Math.hypot(dx, dy) < 10) return;
          window.clearTimeout(start.timer);
          start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
          if (!paged) event.currentTarget.setPointerCapture(event.pointerId);
        }
        if (start.axis === 'y' && !paged) {
          const wpm = clampSpeed(start.wpm - dy * 0.7);
          prefs.set({ wpm });
          setSpeed(wpm);
        }
      }}
      onPointerUp={(event) => release(event, false)}
      onPointerCancel={(event) => release(event, true)}
      onContextMenu={(event) => {
        // The long press of a phone must not open a menu over the words.
        if (press.current?.held || (event.nativeEvent as globalThis.PointerEvent).pointerType === 'touch') event.preventDefault();
      }}
    >
      {children}
      {speed !== null && (
        <div className="stage-note numbers" aria-hidden="true">
          {t('wpm', { n: speed })}
        </div>
      )}
    </div>
  );
}
