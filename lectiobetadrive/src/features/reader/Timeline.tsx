import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import type { BookMeta } from '@/app/library';
import type { ReadingEngine } from '@/core/engine';
import { pageOf, wordOnPage } from '@/core/tokenize';
import { waveY, wavePath } from '@/core/wave';
import { useI18n } from '@/i18n';

import { sectionTitle } from './Contents';
import { useEngine } from './useEngine';

const HEIGHT = 40;
const MIDDLE = 20;

/**
 * The whole book as a wave: high where the text is dense, low where it breathes. While the text
 * is moving it lies flat, so that nothing competes with the words. It rises during pauses.
 */
export function Timeline({ engine, book }: { engine: ReadingEngine; book: BookMeta }) {
  const i18n = useI18n();
  const { t } = i18n;
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [target, setTarget] = useState<number | null>(null);
  const dragging = useRef(false);
  const word = useEngine(engine, (e) => (e.finished ? e.total : e.word));
  const playing = useEngine(engine, (e) => e.playing);
  const page = pageOf(engine.model, Math.min(word, engine.total - 1));
  const rtl = i18n.direction === 'rtl';

  useEffect(() => {
    const element = box.current!;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The pages of a scan that are still to be recognised have no relief yet.
  const ready = width * engine.share;
  const shape = useMemo(() => ({ width: ready, middle: MIDDLE, amplitude: 13, period: 27, floor: 0.22 }), [ready]);
  const path = useMemo(() => (ready ? wavePath(book.wave, shape, 2) : ''), [book.wave, shape, ready]);
  const ticks = useMemo(() => {
    const main = engine.sections.filter((section) => section.level === 1 && section.start > 0);
    return main.length <= 40 ? main.map((section) => (section.start / engine.total) * ready) : [];
  }, [engine.sections, engine.total, ready]);

  const shown = target ?? word;
  const x = (shown / Math.max(engine.total, 1)) * ready;
  const flat = playing && target === null;

  const wordAt = (event: PointerEvent) => {
    const { left, width: size } = box.current!.getBoundingClientRect();
    const share = Math.min(Math.max((event.clientX - left) / size, 0), 1);
    return Math.round(Math.min((rtl ? 1 - share : share) / engine.share, 1) * (engine.total - 1));
  };
  const move = (event: KeyboardEvent) => {
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    const pages: Record<string, number> = { [forward]: 1, [back]: -1, ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
    const step = pages[event.key];
    if (step === undefined && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    event.stopPropagation();
    const next =
      event.key === 'Home' ? 0 : event.key === 'End' ? engine.total - 1 : wordOnPage(engine.model, Math.min(Math.max(page + step!, 1), book.pages));
    engine.seek(next, performance.now());
  };

  const aim = target === null ? null : { page: pageOf(engine.model, target), section: engine.sections[engine.sectionAt(target)] };
  return (
    <div className="timeline">
      <div
        ref={box}
        className="timeline-track"
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={t('position')}
        aria-valuemin={1}
        aria-valuemax={book.pages}
        aria-valuenow={page}
        aria-valuetext={t('pageOf', { page, total: book.pages })}
        onKeyDown={move}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          dragging.current = true;
          setTarget(wordAt(event));
        }}
        onPointerMove={(event) => {
          if (dragging.current || event.pointerType === 'mouse') setTarget(wordAt(event));
        }}
        onPointerUp={(event) => {
          if (!dragging.current) return;
          dragging.current = false;
          engine.seek(wordAt(event), performance.now());
          if (event.pointerType !== 'mouse') setTarget(null);
        }}
        onPointerCancel={() => {
          dragging.current = false;
          setTarget(null);
        }}
        onPointerLeave={() => !dragging.current && setTarget(null)}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} style={rtl ? { transform: 'scaleX(-1)' } : undefined} aria-hidden="true">
            <clipPath id={id}>
              <rect width={(word / Math.max(engine.total, 1)) * ready} height={HEIGHT} />
            </clipPath>
            {ticks.map((tick) => (
              <rect key={tick} x={tick - 0.75} y={MIDDLE + 13} width="1.5" height="6" rx="0.75" className="timeline-tick" />
            ))}
            <g className="timeline-wave" style={{ transform: flat ? 'scaleY(0.02)' : 'none' }}>
              <path d={path} className="timeline-rest" />
              <path d={path} className="timeline-done" clipPath={`url(#${id})`} />
            </g>
            {width - ready > 6 && <path d={`M${ready + 6} ${MIDDLE}H${width}`} className="timeline-ahead" />}
            <circle cx={x} cy={flat ? MIDDLE : waveY(book.wave, x, shape)} r={target === null ? 5.5 : 7} className="timeline-eye" />
          </svg>
        )}
        {aim && (
          <span className="timeline-tip" style={{ left: Math.min(Math.max(rtl ? width - x : x, 60), Math.max(width - 60, 60)) }}>
            <strong>{t('pageOf', { page: aim.page, total: book.pages })}</strong>
            {aim.section && <span dir="auto">{sectionTitle(aim.section, engine, i18n)}</span>}
          </span>
        )}
      </div>
      <span className="timeline-page numbers" dir="ltr">
        {i18n.number(page)} / {i18n.number(book.pages)}
      </span>
    </div>
  );
}
