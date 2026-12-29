import { RotateCcw } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { prefs, usePref } from '@/app/prefs';
import { loadContent } from '@/content';
import { calm } from '@/features/reader/useEngine';
import { useI18n } from '@/i18n';
import { HandWord } from '@/ui/HandWord';

/**
 * The promise of Lectio, read the way Lectio reads: one step at a time, with the sun as the point
 * where the eye rests. Then the whole sentence stays. The buttons below never move.
 */
export function Phrase({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const handwriting = usePref('handwriting');
  const [steps, setSteps] = useState<string[] | null>(null);
  // -1 before the first step; past the last one, the sentence is complete.
  const [step, setStep] = useState(-1);

  useEffect(() => {
    let current = true;
    void loadContent(locale).then(({ hero }) => {
      if (!current) return;
      setSteps(hero);
      setStep(prefs.get().welcomed || calm() ? hero.length : -1);
    });
    return () => {
      current = false;
    };
  }, [locale]);

  useEffect(() => {
    if (!steps || step >= steps.length) {
      if (steps) prefs.set({ welcomed: true });
      return;
    }
    const timer = window.setTimeout(() => setStep(step + 1), step < 0 ? 700 : 430 + steps[step]!.length * 16);
    return () => window.clearTimeout(timer);
  }, [steps, step]);

  const word = steps?.[step];
  const whole = steps !== null && step >= steps.length;
  return (
    <div className="promise">
      <div className="phrase">
        {steps && (
          <h1 className={whole ? 'phrase-whole' : 'visually-hidden'}>
            {/* A step is never cut: no line ends with a lonely small word. */}
            {steps.map((text) => text.replace(/ /g, '\u00A0')).join(' ')}
          </h1>
        )}
        {word !== undefined && <HandWord text={word} handwriting={handwriting === 'off' ? 'light' : handwriting} aligned />}
      </div>
      {children}
      {whole && (
        <button type="button" className="phrase-again" onClick={() => setStep(-1)}>
          <RotateCcw size={17} aria-hidden="true" /> {t('replayPhrase')}
        </button>
      )}
    </div>
  );
}
