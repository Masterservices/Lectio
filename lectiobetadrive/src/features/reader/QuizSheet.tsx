import { Check as CheckIcon, X } from 'lucide-react';
import { useState } from 'react';

import { FASTEST, prefs, SLOWEST, usePref } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { makeQuiz } from '@/core/quiz';
import { GOOD_SCORE, suggestedSpeed, type Check } from '@/core/stats';
import { useI18n } from '@/i18n';
import { Ring } from '@/ui/Ring';
import { Sheet } from '@/ui/Sheet';

/** The check covers what was just read, and at most this many words. */
const REACH = 1200;

interface Props {
  engine: ReadingEngine;
  onDone: (check: Check) => void;
  onClose: () => void;
}

export function QuizSheet({ engine, onDone, onClose }: Props) {
  const { t, percent } = useI18n();
  const wpm = usePref('wpm');
  const [passage] = useState(() => {
    const to = engine.halt === 'end' ? engine.total : engine.word;
    return { from: Math.max(engine.runStart, to - REACH), to };
  });
  const [questions] = useState(() => makeQuiz(engine.model, passage.from, passage.to, 3));
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);

  if (questions.length === 0) {
    return (
      <Sheet title={t('comprehension')} onClose={onClose}>
        <p>{t('checkTooSoon')}</p>
      </Sheet>
    );
  }

  const question = questions[at];
  if (!question) {
    const share = correct / questions.length;
    const next = suggestedSpeed(wpm, share, SLOWEST, FASTEST);
    return (
      <Sheet
        title={t('comprehension')}
        onClose={onClose}
        foot={
          <>
            {share < GOOD_SCORE ? (
              <button
                type="button"
                className="button"
                onClick={() => {
                  engine.seek(passage.from, performance.now());
                  onClose();
                }}
              >
                {t('reread')}
              </button>
            ) : (
              <button type="button" className="button" onClick={onClose}>
                {t('keepSpeed', { wpm: t('wpm', { n: wpm }) })}
              </button>
            )}
            {next !== wpm && (
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  prefs.set({ wpm: next });
                  onClose();
                }}
              >
                {t('useSpeed', { wpm: t('wpm', { n: next }) })}
              </button>
            )}
          </>
        }
      >
        <div className="quiz-result">
          <Ring share={share}>
            <strong className="numbers">{percent(share)}</strong>
          </Ring>
          <h3>{t('checkScore', { correct, asked: questions.length })}</h3>
          <p>{t(share >= 0.99 ? 'checkGreat' : share >= GOOD_SCORE ? 'checkGood' : 'checkLow')}</p>
        </div>
      </Sheet>
    );
  }

  const last = at === questions.length - 1;
  const forward = () => {
    if (last) onDone({ at: Date.now(), wpm: engine.settings.wpm, correct, asked: questions.length });
    setAt(at + 1);
    setAnswer(null);
  };
  return (
    <Sheet
      title={t('missingWord')}
      onClose={onClose}
      foot={
        answer !== null && (
          <button type="button" className="button primary" onClick={forward} autoFocus>
            {t(last ? 'seeResult' : 'next')}
          </button>
        )
      }
    >
      <p className="muted numbers">{t('question', { n: at + 1, total: questions.length })}</p>
      <p className="quiz-sentence" dir={engine.model.direction}>
        {question.before}
        <span className={`gap ${answer === null ? '' : 'filled'}`}>{answer === null ? '\u2003\u2003\u2003' : question.answer}</span>
        {question.after}
      </p>
      <div className="choices" dir={engine.model.direction}>
        {question.choices.map((choice) => {
          const state = answer === null ? '' : choice === question.answer ? 'right' : choice === answer ? 'wrong' : 'other';
          return (
            <button
              key={choice}
              type="button"
              className={`choice ${state}`}
              disabled={answer !== null}
              onClick={() => {
                setAnswer(choice);
                if (choice === question.answer) setCorrect(correct + 1);
              }}
            >
              <span className="grow">{choice}</span>
              {state === 'right' && <CheckIcon size={20} aria-hidden="true" />}
              {state === 'wrong' && <X size={20} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <p className="quiz-answer" role="status">
        {answer !== null && (answer === question.answer ? t('right') : t('wrong', { answer: question.answer }))}
      </p>
    </Sheet>
  );
}
