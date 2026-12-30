import { FASTEST, prefs, SLOWEST, type Step } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import type { MessageKey } from '@/i18n';

/** Everything the reader can ask for, whether by a button, a key or a finger. */
export interface Controls {
  play: () => void;
  pause: () => void;
  toggle: () => void;
  move: (direction: 1 | -1, step?: Step) => void;
  changeSpeed: (difference: number) => void;
}

/** Many PDFs have no titles that Lectio can find: there, a jump by section would do nothing. */
export const hasSections = (engine: ReadingEngine) => engine.sections.length > 1;
export const stepOf = (engine: ReadingEngine, step: Step): Step => (step === 'section' && !hasSections(engine) ? 'paragraph' : step);

export const clampSpeed = (wpm: number) => Math.min(Math.max(Math.round(wpm / 5) * 5, SLOWEST), FASTEST);

export function createControls(engine: ReadingEngine): Controls {
  return {
    play: () => engine.play(performance.now()),
    pause: () => engine.pause(performance.now()),
    toggle: () => engine.toggle(performance.now()),
    move(direction, step = stepOf(engine, prefs.get().step)) {
      const now = performance.now();
      const forward = direction === 1;
      if (step === 'sentence') return forward ? engine.nextSentence(now) : engine.previousSentence(now);
      if (step === 'paragraph') return forward ? engine.nextParagraph(now) : engine.previousParagraph(now);
      return forward ? engine.nextSection(now) : engine.previousSection(now);
    },
    changeSpeed: (difference) => prefs.set(({ wpm }) => ({ wpm: clampSpeed(wpm + difference) })),
  };
}

export const backLabel: Record<Step, MessageKey> = {
  sentence: 'previousSentence',
  paragraph: 'previousParagraph',
  section: 'previousSection',
};

export const forwardLabel: Record<Step, MessageKey> = {
  sentence: 'nextSentence',
  paragraph: 'nextParagraph',
  section: 'nextSection',
};
