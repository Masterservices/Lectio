import { sampleLibrary } from '@/dev/samples';
import {
  categoriesOf,
  defaultQuery,
  recentDocuments,
  selectDocuments,
  statusOf,
  type DocumentQuery,
} from '@/features/documents/selectDocuments';
import { greetingKey } from '@/features/home/greeting';
import { fontSizes, stepFontSize } from '@/features/reader/readerPreferences';
import { serifFamily } from '@/theme/fonts';
import { sinePath } from '@/utils/wave';

const { documents } = sampleLibrary;
const ids = (query: Partial<DocumentQuery>) =>
  selectDocuments(documents, { ...defaultQuery, ...query }, 'en').map(({ id }) => id);

test('search ignores case and accents, and covers authors and other scripts', () => {
  expect(ids({ search: 'miserables' })).toEqual(['miserables']);
  expect(ids({ search: ' DARWIN ' })).toEqual(['origin']);
  expect(ids({ search: 'каренина' })).toEqual(['karenina']);
  expect(ids({ search: 'ليلة' })).toEqual(['nights']);
  expect(ids({ search: 'nothing' })).toEqual([]);
});

test('status and category filters combine', () => {
  expect(ids({ status: 'unread' })).toEqual(['faust']);
  expect(ids({ status: 'finished' })).toEqual(['karenina']);
  expect(ids({ category: 'Roman' })).toEqual(['miserables', 'karenina']);
  expect(ids({ category: 'Roman', status: 'reading' })).toEqual(['miserables']);
});

test('sorting', () => {
  expect(ids({ sort: 'recent' })).toEqual([
    'miserables',
    'nights',
    'karenina',
    'origin',
    'faust',
  ]);
  expect(ids({ sort: 'progress' })[0]).toBe('karenina');
  expect(ids({ sort: 'title' }).slice(0, 3)).toEqual(['faust', 'miserables', 'origin']);
});

test('status, recent documents and categories', () => {
  expect(documents.map(statusOf)).toEqual([
    'reading',
    'reading',
    'finished',
    'reading',
    'unread',
  ]);
  expect(recentDocuments(documents).map(({ id }) => id)).not.toContain('faust');
  expect(categoriesOf(documents, 'en').filter((name) => name === 'Roman')).toHaveLength(1);
});

test('greeting follows the time of day', () => {
  expect([4, 5, 11, 12, 17, 18, 23].map((hour) => greetingKey(hour).split('.')[2])).toEqual([
    'evening',
    'morning',
    'morning',
    'afternoon',
    'afternoon',
    'evening',
    'evening',
  ]);
});

test('text size moves one step and stops at the ends', () => {
  expect(stepFontSize(18, 1)).toBe(20);
  expect(stepFontSize(fontSizes[0], -1)).toBe(fontSizes[0]);
  expect(stepFontSize(30, 1)).toBe(30);
});

test('the serif font follows the script of the text', () => {
  expect(serifFamily('Анна Каренина', 'semibold')).toBe('Literata_600SemiBold');
  expect(serifFamily('ألف ليلة', 'semibold')).toBe('NotoNaskhArabic_600SemiBold');
});

test('the wave starts at the middle, peaks at a quarter period and ends at the full width', () => {
  const points = sinePath(41, 10, 5, 40)
    .slice(1)
    .split('L')
    .map((point) => point.split(' ').map(Number));
  expect(points[0]).toEqual([0, 10]);
  expect(points.find(([x]) => x === 10)).toEqual([10, 5]);
  expect(points.at(-1)![0]).toBe(41);
});
