import { useEffect, useMemo, useRef, useState } from 'react';

import { useLibrary } from '@/app/library';
import { go } from '@/app/navigation';
import { prefs } from '@/app/prefs';
import { loadContent, parseContent } from '@/content';
import { ReadingEngine } from '@/core/engine';
import { buildModel, type TextModel } from '@/core/tokenize';
import type { ReadingMode } from '@/core/types';
import { openDemo } from '@/features/importer/importer';
import { guides, PageStage } from '@/features/reader/PageStage';
import { modeIcons, modes } from '@/features/reader/ReadingSettings';
import { RiverStage } from '@/features/reader/RiverStage';
import { calm, useClock } from '@/features/reader/useEngine';
import { WordStage } from '@/features/reader/WordStage';
import { useI18n } from '@/i18n';

/** Time each example plays before the next one takes over. */
const TURN = 5200;

/** Windows on the real reading engine, playing one after the other. */
export function Ways() {
  const { t, locale, direction } = useI18n();
  const [model, setModel] = useState<TextModel | null>(null);
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const [visible, setVisible] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const current = useLibrary((state) => state.books.find((book) => book.openedAt !== null && book.finishedAt === null));

  useEffect(() => {
    let present = true;
    void loadContent(locale).then(({ demo }) => {
      if (!present) return;
      const blocks = parseContent(demo.text).blocks.filter((block) => block.kind === 'text');
      setModel(buildModel(blocks.slice(0, 3), locale, direction));
    });
    return () => {
      present = false;
    };
  }, [locale, direction]);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry!.isIntersecting), { threshold: 0.25 });
    observer.observe(list.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || held || calm()) return;
    const timer = window.setTimeout(() => setActive((active + 1) % modes.length), TURN);
    return () => window.clearTimeout(timer);
  }, [visible, held, active]);

  const open = (mode: ReadingMode) => {
    prefs.set({ mode });
    if (current) go('read', current.id);
    else void openDemo();
  };

  return (
    <section className="ways">
      <h2 className="section-title">{t('waysTitle')}</h2>
      <p className="muted">{t('waysLead')}</p>
      <ul ref={list} onPointerLeave={() => setHeld(false)}>
        {modes.map(({ value, label, detail }, i) => {
          const Icon = modeIcons[value];
          return (
            <li key={value} className={`card way ${i === active ? 'active' : ''}`}>
              <button
                type="button"
                onClick={() => open(value)}
                onFocus={() => setActive(i)}
                onPointerEnter={(event) => {
                  if (event.pointerType !== 'mouse') return;
                  setActive(i);
                  setHeld(true);
                }}
              >
                <span className="way-window" aria-hidden="true">
                  {model && <Example key={model.language} model={model} mode={value} playing={visible && i === active && !calm()} />}
                </span>
                <span className="way-name">
                  <Icon size={20} aria-hidden="true" /> {t(label)}
                </span>
                <span className="muted">{t(detail)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Example({ model, mode, playing }: { model: TextModel; mode: ReadingMode; playing: boolean }) {
  const engine = useMemo(
    () => new ReadingEngine(model, [], { mode, wpm: mode === 'rsvp' ? 280 : 240, adaptive: true, join: true, breaks: false }, mode === 'wave' ? 6 : 0),
    [model, mode],
  );
  useClock(engine);
  useEffect(() => {
    if (!playing) return engine.pause(performance.now());
    engine.play(performance.now());
    // At the end of the text, start again.
    return engine.subscribe(() => {
      if (engine.halt === 'end') engine.play(performance.now());
    });
  }, [engine, playing]);

  const shared = { engine, handwriting: 'light', pivot: true, trail: true, wordStarts: false, spotlight: false } as const;
  if (mode === 'rsvp') return <WordStage {...shared} />;
  if (mode === 'wave') return <RiverStage {...shared} />;
  return (
    <PageStage
      engine={engine}
      guide={guides[mode]}
      textSize={14}
      spacing="normal"
      pivot
      trail
      rise={mode === 'finger' ? 3 : 1}
      marker="yellow"
      lensPower={1.75}
      wordStarts={false}
      gradient={false}
      spotlight={false}
      colors="none"
    />
  );
}
