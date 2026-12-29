import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { useLibrary } from '@/app/library';
import { go, goBack } from '@/app/navigation';
import { FASTEST, prefs, SLOWEST } from '@/app/prefs';
import { loadContent } from '@/content';
import type { Content } from '@/content/types';
import { GOOD_SCORE } from '@/core/stats';
import { splitWords } from '@/core/tokenize';
import { openDemo } from '@/features/importer/importer';
import { useI18n } from '@/i18n';
import { Ring } from '@/ui/Ring';

import './speedtest.css';

/** Nobody reads every word of an unknown text faster than this: the reader skipped lines. */
const IMPOSSIBLE = 800;

type Step = { name: 'intro' } | { name: 'reading'; since: number } | { name: 'questions'; wpm: number } | { name: 'result'; wpm: number; score: number };

const shuffled = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
};

/** Natural reading first, then questions: a speed only means something with its comprehension. */
export function SpeedTest() {
  const { t, locale } = useI18n();
  const [content, setContent] = useState<Content['test'] | null>(null);
  const [step, setStep] = useState<Step>({ name: 'intro' });

  useEffect(() => {
    let current = true;
    void loadContent(locale).then(({ test }) => {
      if (!current) return;
      setContent(test);
      setStep({ name: 'intro' });
    });
    return () => {
      current = false;
    };
  }, [locale]);

  const words = useMemo(() => (content ? splitWords(content.text).length : 0), [content]);
  const begin = () => {
    window.scrollTo(0, 0);
    setStep({ name: 'reading', since: performance.now() });
  };

  return (
    <div className="speed-test">
      <header className="reader-bar">
        <button type="button" className="icon-button" aria-label={t('back')} onClick={() => goBack()}>
          <ArrowLeft size={23} className="flip" />
        </button>
        <h1 className="grow truncate">{t('testTitle')}</h1>
      </header>
      {content && step.name === 'intro' && (
        <main className="test-panel">
          <p className="test-lead serif">{t('testIntro')}</p>
          <button type="button" className="button primary" onClick={begin}>
            {t('testStart')} <ArrowRight size={20} className="flip" />
          </button>
        </main>
      )}
      {content && step.name === 'reading' && (
        <main className="test-text serif">
          <h2>{content.title}</h2>
          {content.text
            .trim()
            .split('\n')
            .map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          <button
            type="button"
            className="button primary"
            onClick={() => {
              window.scrollTo(0, 0);
              const wpm = (words * 60000) / Math.max(performance.now() - step.since, 1);
              setStep(wpm > IMPOSSIBLE ? { name: 'result', wpm, score: 0 } : { name: 'questions', wpm });
            }}
          >
            {t('testFinished')}
          </button>
        </main>
      )}
      {content && step.name === 'questions' && (
        <Questions
          questions={content.questions}
          onDone={(correct) => {
            const score = correct / content.questions.length;
            prefs.set({ speedTest: { at: Date.now(), wpm: Math.round(step.wpm), score } });
            setStep({ name: 'result', wpm: step.wpm, score });
          }}
        />
      )}
      {step.name === 'result' && <Result wpm={step.wpm} score={step.score} onRetry={() => setStep({ name: 'intro' })} />}
    </div>
  );
}

function Questions({ questions, onDone }: { questions: Content['test']['questions']; onDone: (correct: number) => void }) {
  const { t } = useI18n();
  const [at, setAt] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [orders] = useState(() => questions.map((question) => shuffled([question.right, ...question.wrong])));
  const question = questions[at]!;
  return (
    <main className="test-panel">
      <p className="muted numbers">
        {t('testQuestions')} {t('question', { n: at + 1, total: questions.length })}
      </p>
      <h2 className="serif">{question.ask}</h2>
      <div className="choices">
        {orders[at]!.map((choice) => (
          <button
            key={choice}
            type="button"
            className="choice"
            onClick={() => {
              const total = correct + (choice === question.right ? 1 : 0);
              if (at + 1 === questions.length) return onDone(total);
              setCorrect(total);
              setAt(at + 1);
            }}
          >
            {choice}
          </button>
        ))}
      </div>
    </main>
  );
}

function Result({ wpm, score, onRetry }: { wpm: number; score: number; onRetry: () => void }) {
  const { t, percent } = useI18n();
  const current = useLibrary((state) => state.books.find((book) => book.openedAt !== null && book.progress < 1));
  if (wpm > IMPOSSIBLE) {
    return (
      <main className="test-panel">
        <p className="test-lead serif">{t('testTooFast')}</p>
        <button type="button" className="button primary" onClick={onRetry}>
          {t('testRetry')}
        </button>
      </main>
    );
  }
  const followed = score >= GOOD_SCORE;
  const start = Math.min(Math.max(Math.round((wpm * (followed ? 1.15 : 1)) / 25) * 25, SLOWEST), FASTEST);
  return (
    <main className="test-panel">
      <div className="test-result">
        <div>
          <p className="muted">{t('testResult')}</p>
          <p className="test-speed serif numbers">{t('wpm', { n: Math.round(wpm) })}</p>
        </div>
        <Ring share={score} size={142}>
          <strong className="numbers">{percent(score)}</strong>
          <small>{t('comprehension')}</small>
        </Ring>
      </div>
      <p>{t(followed ? 'testGood' : 'testLow')}</p>
      <div className="test-advice">
        <span>{t('testAdvice')}</span>
        <strong className="numbers">{t('wpm', { n: start })}</strong>
      </div>
      <div className="halt-actions">
        <button
          type="button"
          className="button primary"
          onClick={() => {
            prefs.set({ wpm: start });
            if (current) go('read', current.id);
            else void openDemo();
          }}
        >
          {t('testApply', { wpm: t('wpm', { n: start }) })} <ArrowRight size={20} className="flip" />
        </button>
        <button type="button" className="button" onClick={onRetry}>
          {t('testRetry')}
        </button>
      </div>
    </main>
  );
}
