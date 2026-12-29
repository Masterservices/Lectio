import { useCallback, useEffect, useState } from 'react';

import { saveSession, updateBook } from '@/app/library';
import { prefs } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import type { Check } from '@/core/stats';
import { positionOf } from '@/core/tokenize';

import { useEngine } from './useEngine';

/** Keeps the place in the book, and the statistics of this visit. */
export function useSession(engine: ReadingEngine, book: { id: string; title: string; pages: number }) {
  const { id, title, pages } = book;
  const [visit] = useState(() => ({
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    startedAt: Date.now(),
  }));
  const [checks, setChecks] = useState<Check[]>([]);
  const playing = useEngine(engine, (e) => e.playing);

  const save = useCallback(() => {
    const ended = engine.halt === 'end';
    updateBook(id, {
      position: positionOf(engine.model, engine.word),
      page: ended ? pages : engine.page,
      progress: engine.progress,
      ...(ended ? { finishedAt: Date.now() } : {}),
    });
    if (engine.wordsRead < 10) return;
    const { wpm, mode } = prefs.get();
    saveSession({
      id: visit.id,
      book: id,
      title,
      startedAt: visit.startedAt,
      endedAt: Date.now(),
      words: engine.wordsRead,
      activeMs: Math.round(engine.activeMs),
      elapsedMs: Math.round(engine.elapsedMs),
      wpm,
      mode,
      checks,
    });
  }, [engine, id, title, pages, visit, checks]);

  // At every pause, and every ten seconds in case the browser closes without warning.
  useEffect(() => {
    if (!playing) return save();
    const timer = window.setInterval(save, 10_000);
    return () => window.clearInterval(timer);
  }, [playing, save]);

  useEffect(() => {
    const hide = () => {
      if (document.visibilityState !== 'hidden') return;
      engine.pause(performance.now());
      save();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [engine, save]);

  useEffect(() => {
    updateBook(id, { openedAt: Date.now() });
    return () => engine.pause(performance.now());
  }, [engine, id]);

  return { checks, addCheck: (check: Check) => setChecks((list) => [...list, check]) };
}
