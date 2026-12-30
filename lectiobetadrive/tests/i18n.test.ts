import { describe, expect, it } from 'vitest';

import { messages as ar } from '@/i18n/ar';
import { messages as de } from '@/i18n/de';
import { messages as en } from '@/i18n/en';
import { messages as fr } from '@/i18n/fr';
import { createI18n, type Messages, type Plural } from '@/i18n';
import { preferredLocale } from '@/i18n/locales';
import { messages as ru } from '@/i18n/ru';

const reference = fr as unknown as Record<string, string | Plural>;
const others: [string, Messages][] = [
  ['en', en],
  ['ar', ar],
  ['ru', ru],
  ['de', de],
];

/** Forms that each language needs for whole numbers. */
const forms: Record<string, string[]> = {
  fr: ['one', 'other'],
  en: ['one', 'other'],
  de: ['one', 'other'],
  ru: ['one', 'few', 'many', 'other'],
  ar: ['zero', 'one', 'two', 'few', 'many', 'other'],
};

const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(' ');

describe('the five languages', () => {
  it.each(others)('%s has every message, with the same values', (_, catalogue) => {
    expect(Object.keys(catalogue)).toEqual(Object.keys(reference));
    for (const [key, source] of Object.entries(reference)) {
      const message = (catalogue as Record<string, string | Plural>)[key]!;
      expect(typeof message, key).toBe(typeof source);
      const wanted = holes(typeof source === 'string' ? source : source.other);
      expect(holes(typeof message === 'string' ? message : message.other), key).toBe(wanted);
    }
  });

  it.each([['fr', fr as unknown as Messages], ...others] as [string, Messages][])(
    '%s has the plural forms of its grammar',
    (locale, catalogue) => {
      for (const [key, message] of Object.entries(catalogue)) {
        if (typeof message === 'string') {
          expect(message.trim(), key).not.toBe('');
          continue;
        }
        expect(Object.keys(message), key).toEqual(forms[locale]);
        // "كتابان" already says two: only these forms may leave the number out.
        for (const [form, text] of Object.entries(message)) {
          if (!['zero', 'one', 'two'].includes(form) || locale === 'ru') expect(holes(text as string), `${key} ${form}`).toContain('{n}');
        }
      }
    },
  );

  it('never leaves a message in French in another language', () => {
    // Words that are the same in both languages, or names.
    const shared = new Set([
      'RSVP', 'Auto', 'Pause', 'Section', 'Format', 'Page', 'Dialogue', 'Minutes',
      'Liste', 'Standard', 'Papier', 'Profil', 'Pages', 'Zoom',
    ]);
    for (const [locale, catalogue] of others) {
      const same = Object.entries(catalogue).filter(
        ([key, text]) => typeof text === 'string' && text === reference[key] && !shared.has(text) && /\p{L}{4}/u.test(text.replace(/\{\w+\}/g, '')),
      );
      expect(same.map(([key]) => key), locale).toEqual([]);
    }
  });

  it('chooses the form from the number', () => {
    expect(createI18n('ru', ru).t('pages', { n: 1 })).toBe('1 страница');
    expect(createI18n('ru', ru).t('pages', { n: 3 })).toBe('3 страницы');
    expect(createI18n('ru', ru).t('pages', { n: 11 })).toBe('11 страниц');
    expect(createI18n('ar', ar).t('pages', { n: 2 })).toBe('صفحتان');
    expect(createI18n('ar', ar).t('pages', { n: 12 })).toBe('12 صفحة');
    expect(createI18n('fr', fr as unknown as Messages).t('pages', { n: 0 })).toBe('0 page');
  });

  it('keeps French punctuation with its word, and a title in its own direction', () => {
    const text = createI18n('fr', fr as unknown as Messages);
    expect(text.t('openBook', { title: 'Emma' })).toBe('Ouvrir «\u00a0Emma\u00a0»');
    expect(text.t('openBook', { title: 'كتاب' })).toBe('Ouvrir «\u00a0\u2068كتاب\u2069\u00a0»');
  });

  it('writes durations and pages in the digits of the books', () => {
    const arabic = createI18n('ar', ar);
    expect(arabic.number(1234)).toMatch(/1.?234/);
    expect(arabic.duration(138_000)).toMatch(/2.*18/);
    expect(createI18n('fr', fr as unknown as Messages).duration(138_000)).toMatch(/2\s?min 18\s?s/);
  });

  it('follows the browser, and falls back to French', () => {
    expect(preferredLocale(['pt-BR', 'de-AT', 'fr'])).toBe('de');
    expect(preferredLocale(['ja', 'zh'])).toBe('fr');
  });
});
