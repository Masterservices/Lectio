import { describe, expect, test } from 'vitest';

import { loadContent, parseContent, type ContentLanguage } from '@/content';
import { phraseUnits, wordUnits, type Units } from '@/core/groups';
import { detectLanguage } from '@/core/language';
import { passageKind } from '@/core/passage';
import { pivotOf, splitStart } from '@/core/pivot';
import { buildModel, pageOf, positionOf, wordAt, wordOnPage, type TextModel } from '@/core/tokenize';

import { modelOf } from './helpers';

const languages: ContentLanguage[] = ['fr', 'en', 'ar', 'ru', 'de'];

const steps = (model: TextModel, units: Units) =>
  Array.from({ length: units.start.length - 1 }, (_, i) =>
    model.words.slice(units.start[i], units.start[i + 1]).join(' '),
  );
/** Spaces that keep a sign with its word read like any other. */
const plain = (text: string) => text.replace(/\u00A0/g, ' ');
const sentences = (model: TextModel) =>
  Array.from({ length: model.sentenceStart.length - 1 }, (_, i) =>
    model.words.slice(model.sentenceStart[i], model.sentenceStart[i + 1]).join(' '),
  );

describe('words', () => {
  test('punctuation stays with its word, with French spaces', () => {
    const model = modelOf(['Il dit : « Viens ! » puis il partit…']);
    expect(model.words.map(plain)).toEqual(['Il', 'dit :', '« Viens ! »', 'puis', 'il', 'partit…']);
  });

  test('a dialogue dash belongs to the line it opens, an inner dash to the word before', () => {
    expect(modelOf(['— Bonjour, dit-elle.']).words[0]).toBe('— Bonjour,');
    expect(modelOf(['La mer — toujours — montait.']).words).toEqual([
      'La', 'mer —', 'toujours —', 'montait.',
    ]);
    expect(modelOf(['He paused—then left.'], 'en').words).toEqual(['He', 'paused—', 'then', 'left.']);
  });

  test('numbers and compounds stay whole', () => {
    expect(modelOf(['Entre 1914–1918, peut-être 1,4 million.']).words).toEqual([
      'Entre', '1914–1918,', 'peut-être', '1,4', 'million.',
    ]);
  });

  test('every word can be traced back to the original text', async () => {
    for (const language of languages) {
      const { blocks } = parseContent((await loadContent(language)).demo.text);
      const model = buildModel(blocks, language, language === 'ar' ? 'rtl' : 'ltr');
      model.words.forEach((word, i) => {
        const source = blocks[model.block[i]!]!.text;
        expect(plain(source.slice(model.start[i], model.end[i]))).toBe(plain(word));
      });
      const letters = (text: string) => text.replace(/\s+/g, '');
      expect(letters(model.words.join(''))).toBe(letters(blocks.map((b) => b.text).join('')));
    }
  });
});

describe('sentences', () => {
  test('abbreviations and initials do not end a sentence', () => {
    expect(sentences(modelOf(['M. Hugo et J. Verne sont là. Mme Curie aussi, cf. p. 12.']))).toEqual([
      'M. Hugo et J. Verne sont là.',
      'Mme Curie aussi, cf. p. 12.',
    ]);
  });

  test('a reply followed by "dit-il" is one sentence', () => {
    expect(sentences(modelOf(['« Viens ! » dit-il. Elle vint.'])).map(plain)).toEqual([
      '« Viens ! » dit-il.',
      'Elle vint.',
    ]);
  });

  test('Arabic and Russian endings', () => {
    expect(sentences(modelOf(['هل قرأت؟ نعم. انتهى.'], 'ar'))).toHaveLength(3);
    expect(sentences(modelOf(['Это было в 1900 г. в Москве. Потом — нет.'], 'ru'))).toHaveLength(2);
  });
});

describe('language', () => {
  test.each(languages)('recognises %s', async (language) => {
    const { demo, test: reading } = await loadContent(language);
    const direction = language === 'ar' ? 'rtl' : 'ltr';
    expect(detectLanguage(demo.text)).toEqual({ language, direction });
    expect(detectLanguage(reading.text)).toEqual({ language, direction });
  });

  test('does not claim a language it does not know', () => {
    const spanish = 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme, vivía un hidalgo.';
    expect(detectLanguage(spanish).language).toBe('other');
    expect(detectLanguage('این یک متن فارسی است که می‌خوانیم و چگونه پیش می‌رود').language).toBe('other');
    expect(detectLanguage('12 + 7 = 19').language).toBe('other');
  });
});

describe('groups', () => {
  test('cut where a phrase begins', () => {
    const model = modelOf(["Les cellules produisent de l'énergie grâce aux mitochondries."]);
    expect(steps(model, phraseUnits(model))).toEqual([
      'Les cellules produisent',
      "de l'énergie",
      'grâce aux mitochondries.',
    ]);
  });

  test('keep a number with what it counts', () => {
    const model = modelOf(['Il contient environ 86 milliards de neurones très actifs.']);
    expect(steps(model, phraseUnits(model)).some((s) => s.includes('86 milliards de neurones'))).toBe(true);
  });

  test.each(languages)('are short, complete and inside one sentence in %s', async (language) => {
    const { blocks } = parseContent((await loadContent(language)).demo.text);
    const model = buildModel(blocks, language, 'ltr');
    const units = phraseUnits(model);
    expect(steps(model, units).join(' ')).toBe(model.words.join(' '));
    for (let u = 0; u < units.start.length - 1; u += 1) {
      const from = units.start[u]!;
      const to = units.start[u + 1]!;
      expect(to).toBeGreaterThan(from);
      expect(model.sentence[to - 1]).toBe(model.sentence[from]);
      if (blocks[model.block[from]!]!.kind !== 'heading') {
        expect(model.words.slice(from, to).join(' ').length).toBeLessThanOrEqual(36);
      }
    }
  });

  test('one-word mode carries small words along and shows a heading whole', () => {
    const model = modelOf([{ kind: 'heading', text: '1.2 Les neurones' }, 'Le bord de la mer.']);
    expect(steps(model, wordUnits(model, true))).toEqual(['1.2 Les neurones', 'Le bord', 'de la mer.']);
    expect(steps(model, wordUnits(model, false))).toEqual([
      '1.2 Les neurones', 'Le', 'bord', 'de', 'la', 'mer.',
    ]);
  });

  test('one-word mode keeps set phrases whole', () => {
    const model = modelOf(['À peu près le poids, un peu de sel.']);
    expect(steps(model, wordUnits(model, true))).toEqual(['À peu près', 'le poids,', 'un peu', 'de sel.']);
    const russian = modelOf(['Он молчал, потому что думал.'], 'ru');
    expect(steps(russian, wordUnits(russian, true))).toEqual(['Он молчал,', 'потому что', 'думал.']);
  });

  test('a table is never cut into words', () => {
    const table = 'Nom | Âge\nAnna | 31';
    const model = modelOf(['Avant.', { kind: 'table', text: table }, 'Après.']);
    expect(steps(model, wordUnits(model, true))).toEqual(['Avant.', table, 'Après.']);
  });
});

describe('spaces', () => {
  test('a line never starts with ";" or cuts a number, and places do not move', () => {
    const text = 'Il dit : « Oui ; 14 832 fois, soit 36,6 % » en 1987. Et 312 autres ?';
    const model = modelOf([text]);
    const shown = model.blocks[0]!.text;
    expect(shown).toBe('Il dit\u00A0: «\u00A0Oui\u00A0; 14\u00A0832 fois, soit 36,6\u00A0%\u00A0» en 1987. Et 312 autres\u00A0?');
    expect(shown).toHaveLength(text.length);
    expect(model.words).toContain('14\u00A0832');
    expect(model.words).toContain('312');
  });

  test('German quotes keep their free spaces', () => {
    expect(modelOf(['Er sagte »ja« und ging.'], 'de').blocks[0]!.text).toBe('Er sagte »ja« und ging.');
  });

  test('a compound is read part by part, a hyphenated word whole', () => {
    expect(modelOf(['une pause—puis rien, peut-être']).words).toEqual(['une', 'pause—', 'puis', 'rien,', 'peut-être']);
  });
});

describe('pivot', () => {
  test('sits just before the middle, whatever surrounds the word', () => {
    expect(pivotOf('mer')).toEqual({ index: 0, length: 1 });
    expect(pivotOf('« mer »')).toEqual({ index: 2, length: 1 });
    expect('électromagnétisme'[pivotOf('électromagnétisme').index]).toBe('o');
    const word = 'السَّلام';
    const { index, length } = pivotOf(word);
    expect(word.slice(index, index + length)).toMatch(/^\p{L}\p{M}*$/u);
  });

  test('word starts keep accents, case and quotes', () => {
    expect(splitStart('« Électrique »', 0.5)).toEqual(['« ', 'Élec', 'trique »']);
    expect(splitStart('mer', 0)).toEqual(['', '', 'mer']);
    expect(splitStart('…', 1)).toEqual(['', '', '…']);
  });
});

describe('places', () => {
  const model = modelOf([
    { text: 'Un deux trois', page: 1 },
    { kind: 'furniture', text: 'Page 2', page: 2 },
    { text: 'quatre cinq six', page: 2, pageBreaks: [[12, 3]] },
  ]);

  test('a position survives as text offsets', () => {
    expect(positionOf(model, 4)).toEqual({ block: 2, offset: 7 });
    for (let word = 0; word < model.words.length; word += 1) {
      expect(wordAt(model, positionOf(model, word))).toBe(word);
    }
    expect(wordAt(model, { block: 1, offset: 0 })).toBe(3);
    expect(wordAt(model, { block: 99, offset: 0 })).toBe(3);
  });

  test('pages follow the text, even inside a paragraph', () => {
    expect([0, 3, 5].map((word) => pageOf(model, word))).toEqual([1, 2, 3]);
    expect([1, 2, 3].map((page) => wordOnPage(model, page))).toEqual([0, 3, 5]);
  });

  test('running headers stay out of the reading but not out of the book', () => {
    expect(model.words).not.toContain('Page');
    expect(buildModel(model.blocks, 'fr', 'ltr', { furniture: true }).words).toContain('Page');
  });
});

describe('passages', () => {
  test('names what it sees', () => {
    const model = modelOf([
      '— Tu viens ? demanda-t-il.',
      { kind: 'item', text: 'Une pomme' },
      'En 1914, 12 villes, 340 routes et 28 ponts furent détruits en 3 mois.',
      'Il marchait vers la mer sans se retourner.',
    ]);
    expect([0, 1, 2, 3].map((block) => passageKind(model, block))).toEqual([
      'dialogue', 'list', 'figures', 'prose',
    ]);
  });
});
