import { describe, expect, test } from 'vitest';

import { loadContent, parseContent } from '@/content';
import { createControls, stepOf } from '@/features/reader/controls';
import { ReadingEngine, type EngineSettings } from '@/core/engine';
import { makeQuiz } from '@/core/quiz';
import { durationOf, wordWeights } from '@/core/tempo';
import { buildModel } from '@/core/tokenize';
import type { BookContent } from '@/core/types';
import { densityProfile, wavePath } from '@/core/wave';

import { modelOf, seeded } from './helpers';

const settings: EngineSettings = { mode: 'rsvp', wpm: 300, adaptive: true, join: false, breaks: false };

async function demo(language: 'fr' | 'ar' | 'de' = 'fr') {
  const content: BookContent = parseContent((await loadContent(language)).demo.text);
  const model = buildModel(content.blocks, language, language === 'ar' ? 'rtl' : 'ltr');
  return { content, model };
}

/** Runs the clock at 60 frames per second. */
function run(engine: ReadingEngine, from: number, ms: number) {
  let now = from;
  for (; now < from + ms && engine.playing; now += 1000 / 60) engine.tick(now);
  return now;
}

describe('tempo', () => {
  test('the chosen speed is the true average', async () => {
    const { model } = await demo();
    for (const adaptive of [true, false]) {
      const weights = wordWeights(model, adaptive);
      const minutes = durationOf(weights, 0, weights.length, 450) / 60000;
      expect(weights.length / minutes).toBeCloseTo(450, 0);
    }
  });

  test('hard words and sentence ends get more time than small words', () => {
    const model = modelOf(["La mer et l'électromagnétisme sont là. Puis la nuit tombe."]);
    const weights = wordWeights(model, true);
    const at = (word: string) => weights[model.words.indexOf(word)]!;
    expect(at("l'électromagnétisme")).toBeGreaterThan(at('et') * 1.5);
    expect(at('là.')).toBeGreaterThan(at('la'));
    expect(Math.max(...weights) / Math.min(...weights)).toBeLessThan(5);
  });
});

describe('clock', () => {
  test('keeps the chosen speed over a whole book', async () => {
    const { model, content } = await demo();
    const engine = new ReadingEngine(model, content.toc, { ...settings, wpm: 600 });
    engine.play(0);
    run(engine, 0, 10 * 60000);
    expect(engine.halt).toBe('end');
    expect(engine.wordsRead).toBe(model.words.length);
    expect(engine.progress).toBe(1);
    // Title cards and the gentle start add a little time.
    expect(engine.realSpeed!).toBeGreaterThan(480);
    expect(engine.realSpeed!).toBeLessThan(601);
  });

  test('a long pause brings back the start of the sentence, a short one does not', () => {
    const model = modelOf(['Un deux trois. Quatre cinq six sept huit neuf dix onze.']);
    const engine = new ReadingEngine(model, [], { ...settings, adaptive: false });
    engine.seek(7, 0);
    engine.play(0);
    engine.pause(100);
    engine.play(1000);
    expect(engine.word).toBe(7);
    engine.pause(1100);
    engine.play(9000);
    expect(engine.word).toBe(3);
  });

  test('real speed counts pauses, but not an absence', () => {
    const model = modelOf([Array.from({ length: 60 }, () => 'mot').join(' ')]);
    const engine = new ReadingEngine(model, [], { ...settings, adaptive: false });
    engine.play(0);
    const stopped = run(engine, 0, 9000);
    engine.pause(stopped);
    engine.play(stopped + 2000);
    expect(engine.elapsedMs - engine.activeMs).toBe(2000);
    engine.pause(stopped + 2010);
    engine.play(stopped + 3_000_000);
    expect(engine.elapsedMs - engine.activeMs).toBe(2000);
    expect(engine.realSpeed!).toBeLessThan(300);
  });

  test('a frozen tab never skips text', () => {
    const model = modelOf(['Un deux trois quatre cinq six.']);
    const engine = new ReadingEngine(model, [], settings);
    engine.play(0);
    engine.tick(60_000);
    expect(engine.unit).toBe(1);
  });

  test('stops on a table, then goes on after it', () => {
    const model = modelOf(['Avant.', { kind: 'table', text: 'A | B' }, 'Après la table.']);
    const engine = new ReadingEngine(model, [], settings);
    engine.play(0);
    const at = run(engine, 0, 5000);
    expect(engine.halt).toBe('whole');
    expect(engine.unitText(engine.unit)).toBe('A | B');
    engine.play(at + 100);
    expect(engine.playing).toBe(true);
    expect(engine.unitText(engine.unit)).toBe('Après');
  });

  test('offers a break at the end of a section, after five minutes of reading', async () => {
    const { model, content } = await demo();
    const engine = new ReadingEngine(model, content.toc, { ...settings, wpm: 100, breaks: true });
    engine.play(0);
    run(engine, 0, 5 * 60000);
    expect(engine.halt).toBe(null);
    run(engine, 5 * 60000, 5 * 60000);
    expect(engine.halt).toBe('break');
    expect(engine.sections.some((section) => section.start === engine.word)).toBe(true);

    engine.play(10 * 60000);
    run(engine, 10 * 60000, 60000);
    expect(engine.playing).toBe(true);
  });

  test('moves by sentence, paragraph and section', async () => {
    const { model, content } = await demo();
    const engine = new ReadingEngine(model, content.toc, { ...settings, mode: 'groups' });
    engine.nextSection(0);
    engine.nextSection(0);
    expect(engine.sections[engine.section]!.title).toBe('1.2 Les neurones');
    engine.nextParagraph(0);
    const start = engine.word;
    engine.nextSentence(0);
    expect(engine.word).toBeGreaterThan(start);
    engine.previousSentence(0);
    expect(engine.word).toBe(start);
    engine.previousSection(0);
    expect(engine.sections[engine.section]!.title).toBe('1.2 Les neurones');
  });

  test('a sentence is in its paragraph, which is in its section', async () => {
    const { model, content } = await demo();
    const engine = new ReadingEngine(model, content.toc, { ...settings, mode: 'groups' }, 400);
    const [sentence, paragraph, section] = [engine.passage('sentence'), engine.passage('paragraph'), engine.passage('section')];
    expect(sentence[0]).toBeLessThanOrEqual(engine.word);
    expect(paragraph[0]).toBeLessThanOrEqual(sentence[0]);
    expect(section[0]).toBeLessThanOrEqual(paragraph[0]);
    expect(section[1]).toBeGreaterThan(paragraph[1]);
    expect(paragraph[1]).toBeGreaterThanOrEqual(sentence[1]);
  });

  test('without titles, the arrows go by paragraph instead of doing nothing', () => {
    const engine = new ReadingEngine(modelOf(['Un. Deux.', 'Trois.']), [], settings);
    expect(stepOf(engine, 'section')).toBe('paragraph');
    createControls(engine).move(1, stepOf(engine, 'section'));
    expect(engine.unitText(engine.unit)).toBe('Trois.');
  });

  test('changing mode keeps the place', async () => {
    const { model, content } = await demo('ar');
    const engine = new ReadingEngine(model, content.toc, settings);
    engine.seek(200, 0);
    for (const mode of ['groups', 'wave', 'classic', 'rsvp'] as const) {
      engine.configure({ ...settings, mode });
      expect(engine.word).toBeLessThanOrEqual(200);
      expect(engine.word).toBeGreaterThan(185);
    }
  });
});

describe('comprehension check', () => {
  test.each(['fr', 'de', 'ar'] as const)('asks about what was read, in %s', async (language) => {
    const { model } = await demo(language);
    const questions = makeQuiz(model, 0, 300, 4, seeded(7));
    expect(questions).toHaveLength(4);
    const read = model.words.slice(0, 300).join(' ');
    for (const question of questions) {
      expect(question.choices).toHaveLength(4);
      expect(new Set(question.choices).size).toBe(4);
      expect(question.choices).toContain(question.answer);
      expect(read).toContain(question.answer);
      expect(`${question.before}${question.answer}${question.after}`.length).toBeGreaterThan(20);
      for (const choice of question.choices) {
        if (choice !== question.answer) {
          expect(`${question.before} ${question.after}`).not.toContain(` ${choice} `);
        }
      }
    }
  });

  test('a noun is hidden among nouns', () => {
    const model = modelOf([
      'Elle monta sans faire de bruit pendant toute la soirée. Il tendit la lampe vers le grenier sombre et sa poussière. ' +
        'Elle savait que la maison cachait une malle sous la lucarne. Il disait que le marin aimait la lumière du phare. ' +
        'On entendait le moteur du bateau et le murmure de la marée près du rivage.',
    ]);
    const verbs = ['tendit', 'savait', 'disait', 'monta', 'entendait'];
    for (let seed = 1; seed < 30; seed += 1) {
      for (const { answer, before, choices } of makeQuiz(model, 0, model.words.length, 4, seeded(seed))) {
        if (!/ (la|le|une|du|de|sa) $/.test(before)) continue;
        expect(choices.filter((choice) => verbs.includes(choice)), answer).toEqual([]);
      }
    }
  });

  test.each(['de', 'ar'] as const)('never offers two forms of one word, in %s', async (language) => {
    const { model } = await demo(language);
    const small = /^[وف]?[بكل]?(?:ال)?(?=.{3})/u;
    for (let seed = 1; seed < 25; seed += 1) {
      for (const { choices } of makeQuiz(model, 0, 400, 4, seeded(seed))) {
        const roots = choices.map((choice) => choice.toLowerCase().replace(small, ''));
        expect(new Set(roots).size, choices.join(' ')).toBe(4);
        expect(choices.includes('ändert') && choices.includes('verändert')).toBe(false);
      }
    }
  });

  test('stays silent when too little was read', async () => {
    const { model } = await demo();
    expect(makeQuiz(model, 0, 20, 4, seeded())).toEqual([]);
  });
});

describe('wave', () => {
  test('is higher where the text is denser', () => {
    const model = modelOf([
      Array.from({ length: 300 }, () => 'Il va là.').join(' '),
      Array.from({ length: 300 }, () => 'constitutionnellement incompréhensible').join(' '),
    ]);
    const profile = densityProfile(model, 40);
    expect(profile[4]!).toBeLessThan(0.2);
    expect(profile[36]!).toBeGreaterThan(0.8);
    expect(wavePath(profile, { width: 90, middle: 10, amplitude: 8, period: 20 })).toMatch(/^M0\.0 10\.00L/);
  });
});
