import { useEffect, useRef } from 'react';

import { usePref } from '@/app/prefs';
import { useMode } from '@/app/theme';
import type { ReadingEngine } from '@/core/engine';

import { calm } from './useEngine';
import { useShape } from './useShape';

/** The wave flows at the same speed, in pixels per minute, whatever the speed of reading. */
const FLOW = 5700;
/** Around the point the wave is almost flat: the eye rests there and nothing moves. */
const STILL = 46;

/**
 * The guide of the one-word mode. The point stays where the eye is, and the rhythm of the words
 * flows through it, sideways: each step is half a wave, long for a long word. What has been read
 * leaves in orange, what comes is still pale.
 */
export function RhythmWave({ engine, anchor }: { engine: ReadingEngine; anchor: number }) {
  const box = useRef<HTMLCanvasElement>(null);
  const shape = useShape(box);
  // The colours are read once: another theme or another paper changes them.
  const colours = `${useMode()} ${usePref('paper')}`;

  useEffect(() => {
    const canvas = box.current!;
    const pen = canvas.getContext('2d');
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    if (!pen || !width || calm()) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * density;
    canvas.height = height * density;
    const side = engine.model.direction === 'rtl' ? -1 : 1;
    const eye = width * (side === 1 ? anchor : 1 - anchor);
    const style = getComputedStyle(canvas);
    const colors = { read: style.getPropertyValue('--eye'), next: style.getPropertyValue('--primary-ink') };

    /** Path of the wave between two weights of the text. `at` is the place of the point. */
    const trace = (from: number, to: number, at: number, scale: number) => {
      const { cumulative, units, model } = engine;
      const last = units.start.length - 1;
      let unit = engine.unit;
      while (unit > 0 && cumulative[units.start[unit]!]! > from) unit -= 1;
      pen.beginPath();
      let begun = false;
      for (; unit < last; unit += 1) {
        const start = cumulative[units.start[unit]!]!;
        const end = cumulative[units.start[unit + 1]!]!;
        if (start >= to) break;
        const length = (end - start) * scale;
        // A title is one step but many words. An odd number of halves keeps the next one going the other way.
        const titled = model.blocks[model.block[units.start[unit]!]!]!.kind === 'heading';
        const halves = titled ? (units.start[unit + 1]! - units.start[unit]!) | 1 : 1;
        const swing = Math.min(Math.max((length / halves) * 0.24, 2.5), 8.5) * (unit % 2 ? 1 : -1);
        const steps = Math.max(Math.ceil(length / 2), 2);
        for (let i = 0; i <= steps; i += 1) {
          const weight = start + ((end - start) * i) / steps;
          if (weight < from || weight > to) continue;
          const distance = (weight - at) * scale;
          const calmed = 0.16 + 0.84 * (1 - Math.exp(-((distance / STILL) ** 2)));
          const y = height / 2 + swing * calmed * Math.sin((Math.PI * halves * i) / steps);
          if (begun) pen.lineTo(eye + side * distance, y);
          else pen.moveTo(eye + side * distance, y);
          begun = true;
        }
      }
      pen.stroke();
    };

    const draw = (now: number) => {
      const scale = Math.min(Math.max(FLOW / engine.settings.wpm, 9), 34);
      const at = engine.weightAt(engine.place(now));
      const [behind, ahead] = [(side === 1 ? eye : width - eye) / scale, (side === 1 ? width - eye : eye) / scale];
      const began = Math.max(engine.cumulative[engine.runStart]!, at - behind);
      pen.setTransform(density, 0, 0, density, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.lineWidth = 2.4;
      pen.lineCap = 'round';
      pen.lineJoin = 'round';
      pen.strokeStyle = colors.next;
      pen.globalAlpha = 0.26;
      trace(at, at + ahead, at, scale);
      if (began < at) {
        pen.strokeStyle = colors.read;
        pen.globalAlpha = 0.9;
        trace(began, at, at, scale);
      }
    };

    let frame = 0;
    const loop = (now: number) => {
      draw(now);
      frame = engine.playing ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(loop);
    };
    draw(performance.now());
    wake();
    const unsubscribe = engine.subscribe(wake);
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
    };
  }, [engine, anchor, shape, colours]);

  return <canvas ref={box} className="rhythm" aria-hidden="true" />;
}
