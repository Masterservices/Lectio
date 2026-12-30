import { ChevronDown, Lightbulb } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { prefs, usePref, type Step } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { isWholeBlock, type TextModel } from '@/core/tokenize';
import type { Direction } from '@/core/types';
import { useI18n } from '@/i18n';
import { Segments } from '@/ui/controls';

import { sectionTitle } from './Contents';
import { forwardLabel, hasSections, stepOf } from './controls';
import { Light } from './Light';
import { boxesOf } from './textRects';
import { calm, useEngine } from './useEngine';

/** Words [first, last) of one block, cut around the words being read. */
function partsAround(model: TextModel, first: number, last: number, from: number, to: number) {
  const { text } = model.blocks[model.block[first]!]!;
  const [start, end] = [model.start[first]!, model.end[last - 1]!];
  const a = Math.max(model.start[from]!, start);
  const b = Math.min(model.end[Math.min(to, last) - 1]!, end);
  return { before: text.slice(start, a), now: text.slice(a, b), after: text.slice(b, end) };
}

function sentenceText(model: TextModel, sentence: number): string {
  const first = model.sentenceStart[sentence];
  const last = model.sentenceStart[sentence + 1];
  if (first === undefined || last === undefined || first >= last) return '';
  const block = model.blocks[model.block[first]!]!;
  if (isWholeBlock(block)) return block.text.replace(/\s+/g, ' ').slice(0, 160);
  return block.text.slice(model.start[first], model.end[last - 1]);
}

/**
 * The text around the word. One-word reading removes what one could glance back at: this card
 * gives it back. During a pause its tabs choose how far to look, and how far the arrows jump.
 */
export function ContextCard({ engine }: { engine: ReadingEngine }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { model } = engine;
  const unit = useEngine(engine, (e) => e.unit);
  const playing = useEngine(engine, (e) => e.playing);
  const open = usePref('context');
  const chosen = stepOf(engine, usePref('step'));
  const step = playing ? 'sentence' : chosen;
  const text = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLElement>(null);
  const layer = useRef<HTMLSpanElement>(null);
  const light = useRef<{ of: HTMLElement; passage: string; light: Light } | null>(null);
  const passage = `${step} ${engine.sentence} ${engine.block}`;

  // Long passages scroll by whole lines, to keep the current one in the second line of the card.
  const align = useCallback(() => {
    const [outer, inner, under] = [text.current, mark.current, layer.current];
    if (!outer || !inner || !under) return;
    const line = parseFloat(getComputedStyle(outer).lineHeight) || 28;
    const top = Math.max(Math.round(inner.offsetTop / line) - 1, 0) * line;
    const near = engine.playing && Math.abs(top - outer.scrollTop) < line * 1.5 && !calm();
    outer.scrollTo({ top, behavior: near ? 'smooth' : 'auto' });
    if (light.current?.of !== under) light.current = { of: under, passage, light: new Light(under) };
    else if (light.current.passage !== passage) light.current.light.putOut();
    light.current.passage = passage;
    light.current.light.show(boxesOf(inner, under));
  }, [engine, passage]);
  useLayoutEffect(align, [align, unit, open, step]);
  // The lines change when the phone turns.
  useEffect(() => {
    if (!text.current) return;
    const observer = new ResizeObserver(align);
    observer.observe(text.current);
    return () => observer.disconnect();
  }, [align, open]);

  const from = engine.units.start[unit] ?? 0;
  const to = engine.units.start[unit + 1] ?? model.words.length;
  const sentence = model.sentence[from] ?? 0;
  const index = model.block[from] ?? 0;
  const block = model.blocks[index];
  if (!block || engine.total === 0) return null;

  const section = engine.sections[engine.section];
  const whole = isWholeBlock(block);
  const [first, last] =
    step === 'sentence'
      ? [model.sentenceStart[sentence]!, model.sentenceStart[sentence + 1]!]
      : [model.blockStart[index]!, model.blockStart[index + 1]!];
  const { before, now, after } = whole
    ? { before: '', now: sentenceText(model, sentence), after: '' }
    : partsAround(model, first, last, from, to);

  return (
    <section className="context" aria-label={t('currentSentence')}>
      <div className="context-head">
        {playing ? (
          <>
            <Lightbulb size={17} aria-hidden="true" />
            <span className="grow">{t('currentSentence')}</span>
          </>
        ) : (
          <StepChoice engine={engine} />
        )}
        <button
          type="button"
          className="icon-button"
          aria-label={t('currentSentence')}
          aria-expanded={open}
          onClick={() => prefs.set({ context: !open })}
        >
          <ChevronDown size={19} className={open ? 'turned' : ''} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div ref={text} dir={model.direction} className="context-text">
          {step === 'section' ? (
            <>
              <strong className="clamp-2">{section ? sectionTitle(section, engine, i18n) : sentenceText(model, sentence)}</strong>
              {section && <small>{t('leftInSection', { time: i18n.minutes(engine.timeBetween(from, section.end)) })}</small>}
            </>
          ) : (
            <>
              <span ref={layer} className="context-light" aria-hidden="true" />
              {before}
              <mark ref={mark}>{now}</mark>
              {after}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** During a pause, the sentences before and after unfold above and below the word. */
export function Around({ engine }: { engine: ReadingEngine }) {
  const { model } = engine;
  const sentence = useEngine(engine, (e) => e.sentence);
  const show = (side: 'before' | 'after', target: number) => {
    const text = target < 0 ? '' : sentenceText(model, target);
    const jump = () => engine.seek(model.sentenceStart[target]!, performance.now());
    return text && <Neighbour side={side} text={text} dir={model.direction} onClick={jump} />;
  };
  return (
    <>
      {show('before', sentence - 1)}
      {show('after', sentence + 1)}
    </>
  );
}

/** Shows as many whole lines as the free space allows, two at most. */
function Neighbour({ side, text, dir, onClick }: { side: 'before' | 'after'; text: string; dir: Direction; onClick: () => void }) {
  const { t } = useI18n();
  const space = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(2);
  useLayoutEffect(() => {
    const [box, label, sentence] = [space.current!, space.current!.querySelector('small')!, space.current!.querySelector('span')!];
    const measure = () => {
      const free = box.clientHeight - label.offsetHeight;
      setLines(Math.min(Math.max(Math.floor(free / parseFloat(getComputedStyle(sentence).lineHeight)), 0), 2));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={space} className={`around ${side}`}>
      <button type="button" onClick={onClick} className={lines === 0 ? 'no-room' : ''}>
        <small>{t(side === 'before' ? 'previousSentence' : 'nextSentence')}</small>
        <span dir={dir} style={{ WebkitLineClamp: Math.max(lines, 1) }}>
          {text}
        </span>
      </button>
    </div>
  );
}

/** Decides what the two arrows of the player do. */
export function StepChoice({ engine }: { engine: ReadingEngine }) {
  const { t } = useI18n();
  const step = stepOf(engine, usePref('step'));
  return (
    <Segments<Step>
      soft
      className="step-choice"
      label={t('moveBy')}
      value={step}
      onChange={(value) => prefs.set({ step: value })}
      options={[
        { value: 'sentence', label: t('sentence') },
        { value: 'paragraph', label: t('paragraph') },
        ...(hasSections(engine) ? [{ value: 'section' as const, label: t('section') }] : []),
      ]}
    />
  );
}

/** The first words that the forward arrow leads to. */
export function StepNext({ engine }: { engine: ReadingEngine }) {
  const { t } = useI18n();
  const step = stepOf(engine, usePref('step'));
  const word = useEngine(engine, (e) => e.word);
  const { model } = engine;
  const [, next] = useMemo(() => (word < 0 ? [0, 0] : engine.passage(step)), [engine, step, word]);
  if (next >= engine.total) return null;
  return (
    <p className="step-next truncate">
      {t(forwardLabel[step])} : <bdi>{sentenceText(model, model.sentence[next]!)}</bdi>
    </p>
  );
}
