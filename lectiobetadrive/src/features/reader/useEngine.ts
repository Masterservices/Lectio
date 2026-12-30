import { useEffect, useSyncExternalStore } from 'react';

import type { ReadingEngine } from '@/core/engine';
import type { TextModel } from '@/core/tokenize';

/** Follows one value of the engine. The selector must return a simple value. */
export function useEngine<T extends string | number | boolean | null>(
  engine: ReadingEngine,
  select: (engine: ReadingEngine) => T,
): T {
  return useSyncExternalStore(engine.subscribe, () => select(engine));
}

/** The text of the engine: it grows when more pages of a scan are recognised. */
export const useModel = (engine: ReadingEngine): TextModel => useSyncExternalStore(engine.subscribe, () => engine.model);

/** Runs the clock of the engine while it plays. */
export function useClock(engine: ReadingEngine) {
  const playing = useEngine(engine, (e) => e.playing);
  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function loop() {
      engine.tick(performance.now());
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, [engine, playing]);
}

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
