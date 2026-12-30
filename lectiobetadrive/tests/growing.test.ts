import { describe, expect, test } from 'vitest';

import { addBook, bookOf, library, makeBackup, openBook, opened, readyPages, readyShare, removeBook, replaceContent, restoreBackup, unfinished, updateBook, type BookScan } from '@/app/library';
import { loadContent, parseContent } from '@/content';
import { ReadingEngine, type EngineSettings } from '@/core/engine';
import { isCoded } from '@/core/language';
import { positionOf, relocate, wordAt, type TextModel } from '@/core/tokenize';
import type { Block, BookContent } from '@/core/types';
import { emptyReport } from '@/import/types';

import { modelOf } from './helpers';

/** Sentences that are all different, one block per page. */
const names = ['mer', 'phare', 'vent', 'sable', 'port', 'voile', 'nuit', 'lampe', 'corde', 'vague'];
const sentence = (page: number, i: number) => `Page ${page}, la ${names[(page + i) % 10]} répond à la ${names[(page * 3 + i * 7) % 10]} du ${names[i % 10]} numéro ${page * 100 + i}.`;
const pages = (from: number, to: number, count = 12): Block[] =>
  Array.from({ length: to - from + 1 }, (_, n) => ({
    kind: 'text' as const,
    page: from + n,
    text: Array.from({ length: count }, (_, i) => sentence(from + n, i)).join(' '),
  }));
const at = (model: TextModel, word: string) => model.words.indexOf(word);

describe('a place in a text that changes', () => {
  const before = modelOf(pages(1, 3));

  test('stays on the same word when pages are added', () => {
    const after = modelOf(pages(1, 6));
    for (const word of ['105.', '203.', '311.']) expect(after.words[relocate(before, at(before, word), after)]).toBe(word);
    expect(relocate(before, 0, after)).toBe(0);
  });

  test('stays on the same word when the text before it becomes shorter', () => {
    const [first, ...others] = pages(1, 3);
    const after = modelOf([{ ...first!, text: sentence(1, 0) }, ...others]);
    expect(after.words[relocate(before, at(before, '204.'), after)]).toBe('204.');
  });

  test('stays at the same height of the page when its words are gone', () => {
    const start = { text: 'Le gardien parlait souvent du vent et de la mer.' };
    const first = modelOf([start, ...pages(2, 2)]);
    const after = modelOf([start, { page: 2, text: 'tout autre chose '.repeat(40) }]);
    // The sixth sentence of twelve ends in the middle of the page. « du » and « la » nearby are only chance.
    const place = relocate(first, at(first, '205.'), after);
    expect((place - at(after, 'tout')) / 120).toBeCloseTo(0.5, 1);
    expect(relocate(modelOf([]), 0, after)).toBe(0);
    expect(relocate(before, 40, modelOf([]))).toBe(0);
  });
});

const settings: EngineSettings = { mode: 'rsvp', wpm: 600, adaptive: true, join: false, breaks: false };
function run(engine: ReadingEngine, from: number, ms = 600_000) {
  let now = from;
  for (; now < from + ms && engine.playing; now += 1000 / 60) engine.tick(now);
  return now;
}

describe('reading a scan while its pages arrive', () => {
  test('waits at the last word that is ready, then goes on at the first new one', () => {
    const engine = new ReadingEngine(modelOf(pages(1, 2)), [], settings, 0, 0.4);
    engine.play(0);
    const now = run(engine, 0);
    expect(engine).toMatchObject({ halt: 'wait', finished: true, playing: false });
    expect(engine.progress).toBeLessThan(0.41);
    engine.play(now);
    expect(engine.playing).toBe(false);

    engine.replace(modelOf(pages(1, 5)), [], 1);
    expect(engine).toMatchObject({ halt: null, finished: false });
    expect(engine.unitText(engine.unit)).toBe('Page');
    expect(engine.page).toBe(3);
    engine.play(now + 10_000);
    expect(engine.page).toBe(3);
    run(engine, now + 10_000);
    expect(engine).toMatchObject({ halt: 'end', progress: 1 });
    expect(engine.wordsRead).toBe(engine.total);
  });

  test('keeps the word and the run when the text grows during a pause', () => {
    const first = modelOf(pages(1, 2));
    const engine = new ReadingEngine(first, [], settings, at(first, '107.'), 0.4);
    const { runStart } = engine;
    engine.replace(modelOf(pages(1, 5)), [{ title: 'Trois', level: 1, block: 2 }], 1);
    expect(engine.model.words[engine.word]).toBe('107.');
    expect(engine.runStart).toBe(runStart);
    expect(engine.sections.map(({ title }) => title)).toEqual(['Trois']);
  });

  test('ends when the last pages hold nothing', () => {
    const engine = new ReadingEngine(modelOf(pages(1, 2)), [], settings, 0, 0.9);
    engine.play(0);
    run(engine, 0);
    engine.replace(modelOf(pages(1, 2)), [], 1);
    expect(engine).toMatchObject({ halt: 'end', progress: 1 });
  });

  test('announces the time of the whole book, not of the pages that are ready', () => {
    const half = new ReadingEngine(modelOf(pages(1, 2)), [], settings, 0, 0.5);
    const whole = new ReadingEngine(modelOf(pages(1, 4)), [], settings);
    expect(half.timeLeft / whole.timeLeft).toBeCloseTo(1, 1);
    half.seek(half.total - 1, 0);
    expect(half.progress).toBeCloseTo(0.5, 1);
  });
});

describe('text of a PDF whose letters have a code of their own', () => {
  const french = pages(1, 3).map((block) => block.text).join(' ');
  const shifted = (text: string) => [...text].map((letter) => (letter === ' ' ? ' ' : String.fromCharCode(Math.max(letter.charCodeAt(0) - 29, 33)))).join('');

  test('is recognised, whatever the code', () => {
    expect(shifted('The road')).toBe('7KH URDG');
    expect(isCoded(shifted(french))).toBe(true);
    const russian = 'Маяк стоял на краю мыса и светил кораблям каждую ночь без отдыха. '.repeat(12);
    expect(isCoded(russian)).toBe(false);
    expect(isCoded([...russian].map((letter) => (letter >= 'А' ? String.fromCharCode(letter.charCodeAt(0) - 0x410 + 0xc0) : letter)).join(''))).toBe(true);
  });

  test('is not confused with a language that Lectio does not know', async () => {
    const others = [
      'Ngọn hải đăng đứng ở cuối mũi đất và soi sáng cho những con tàu suốt đêm. ',
      'Deniz feneri burnun ucunda duruyor ve bütün gece gemilere ışık veriyordu. ',
      'El faro estaba al final del cabo y alumbraba a los barcos toda la noche. ',
      'LE PHARE SE DRESSAIT AU BOUT DU CAP ET VEILLAIT SUR LES NAVIRES. ',
    ];
    for (const text of others) expect(isCoded(text.repeat(12))).toBe(false);
    for (const language of ['fr', 'en', 'ar', 'ru', 'de'] as const) {
      expect(isCoded(parseContent((await loadContent(language)).demo.text).blocks.map((block) => block.text).join(' '))).toBe(false);
    }
    expect(isCoded('7KH URDG')).toBe(false);
  });
});

describe('a scanned book on the shelf', () => {
  const content = (from: number, to: number): BookContent => ({ blocks: pages(from, to), toc: [] });
  const scan: BookScan = { language: 'fr', trust: 1, all: false, total: 6, done: 0, ready: 0 };
  const add = async (name: string) => {
    const parsed = { title: name, format: 'pdf' as const, pages: 6, realPages: true, blocks: [], toc: [], report: emptyReport(), unread: 'scanned' as const };
    return (await addBook(parsed, new Uint8Array(8), name, scan)).book.id;
  };

  test('enters without a text, then grows around the reader', async () => {
    const id = await add('Scan un');
    expect(bookOf(id)).toMatchObject({ words: 0, language: 'fr', direction: 'ltr', hasFile: true });
    expect([readyPages(bookOf(id)!), unfinished(bookOf(id)!)]).toEqual([0, true]);

    await openBook(id);
    await replaceContent(id, content(1, 2), emptyReport(), { ...scan, done: 3, ready: 2 });
    expect(readyShare(bookOf(id)!)).toBeCloseTo(1 / 3);
    const { model } = opened.get().book!;
    const place = positionOf(model, at(model, '206.'));
    updateBook(id, { position: place, bookmarks: [{ position: positionOf(model, at(model, '103.')), page: 1, text: '', at: 0 }] });

    await replaceContent(id, content(1, 6), emptyReport(), { ...scan, done: 6, ready: 6 });
    const { meta, model: whole } = opened.get().book!;
    expect(whole.words[wordAt(whole, meta.position)]).toBe('206.');
    expect(whole.words[wordAt(whole, meta.bookmarks[0]!.position)]).toBe('103.');
    expect([unfinished(meta), readyShare(meta), meta.words]).toEqual([false, 1, whole.words.length]);
    await removeBook(id);
  });

  test('can go back to the text of its file', async () => {
    const id = await add('Scan deux');
    await replaceContent(id, content(1, 6), emptyReport(), { ...scan, all: true, done: 6, ready: 6 });
    await replaceContent(id, content(1, 3), emptyReport());
    expect(bookOf(id)!.scan).toBeUndefined();
    expect(readyShare(bookOf(id)!)).toBe(1);
    await removeBook(id);
  });

  test('a book read with the letters of a neighbour language keeps its own name', async () => {
    const id = await add('Scan trois');
    const spanish = pages(1, 6).map((block) => ({ ...block, text: 'El faro estaba al final del cabo y alumbraba a los barcos toda la noche. '.repeat(8) }));
    await replaceContent(id, { blocks: spanish, toc: [] }, emptyReport(), { ...scan, done: 6, ready: 6 });
    expect(bookOf(id)!.language).toBe('other');
    await removeBook(id);
  });

  test('a backup keeps the pages already recognised, without promising the others', async () => {
    const [waiting, started] = [await add('Scan quatre'), await add('Scan cinq')];
    await replaceContent(started, content(1, 2), emptyReport(), { ...scan, done: 3, ready: 2 });
    const backup = await makeBackup();
    await removeBook(waiting);
    await removeBook(started);
    expect(await restoreBackup(backup)).toBe(1);
    const [book] = library.get().books;
    expect(book).toMatchObject({ title: 'Scan cinq', pages: 2, hasFile: false, scan: undefined });
    expect((await openBook(book!.id))!.model.words).toHaveLength(book!.words);
    await removeBook(book!.id);
  });
});
