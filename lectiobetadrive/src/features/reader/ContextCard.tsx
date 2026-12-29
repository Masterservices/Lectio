import { ChevronDown, Lightbulb } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';

import { prefs, usePref, type Step } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { isWholeBlock, type TextModel } from '@/core/tokenize';
import { useI18n } from '@/i18n';
import { Segments } from '@/ui/controls';

import { sectionTitle } from './Contents';
import { useEngine } from './useEngine';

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
  const chosen = usePref('step');
  const step = playing ? 'sentence' : chosen;
  const text = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLElement>(null);

  // Long passages scroll by whole lines, to keep the current one in the second line of the card.
  useLayoutEffect(() => {
    const [outer, inner] = [text.current, mark.current];
    if (!outer || !inner) return;
    const line = parseFloat(getComputedStyle(outer).lineHeight) || 28;
    outer.scrollTop = Math.max(Math.round(inner.offsetTop / line) - 1, 0) * line;
  }, [unit, open, step]);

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
          <StepChoice />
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
  const { t } = useI18n();
  const { model } = engine;
  const sentence = useEngine(engine, (e) => e.sentence);
  const previous = sentence > 0 ? sentenceText(model, sentence - 1) : '';
  const next = sentenceText(model, sentence + 1);
  const jump = (target: number) => engine.seek(model.sentenceStart[target]!, performance.now());
  return (
    <>
      {previous && (
        <button type="button" className="around before" onClick={() => jump(sentence - 1)}>
          <small>{t('previousSentence')}</small>
          <span dir={model.direction}>{previous}</span>
        </button>
      )}
      {next && (
        <button type="button" className="around after" onClick={() => jump(sentence + 1)}>
          <small>{t('nextSentence')}</small>
          <span dir={model.direction}>{next}</span>
        </button>
      )}
    </>
  );
}

/** Decides what the two arrows of the player do. */
export function StepChoice() {
  const { t } = useI18n();
  const step = usePref('step');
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
        { value: 'section', label: t('section') },
      ]}
    />
  );
}
