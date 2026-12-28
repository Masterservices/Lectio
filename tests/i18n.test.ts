import appConfig from '../app.json';

import { catalogs, directionOf, languageNames, languages, resolveLanguage } from '@/i18n/languages';

test('the supported languages are French, English, Arabic, Russian and German', () => {
  expect(languages).toEqual(['fr', 'en', 'ar', 'ru', 'de']);
  expect(Object.keys(languageNames)).toEqual(languages);
});

test('the native apps declare the same languages', () => {
  const plugin = appConfig.expo.plugins.find((entry) => entry[0] === 'expo-localization');
  expect(plugin?.[1]).toMatchObject({ supportsRTL: true, supportedLocales: languages });
});

test.each(languages)('%s has every message, with no blanks', (language) => {
  expect(Object.keys(catalogs[language]).sort()).toEqual(Object.keys(catalogs.en).sort());
  for (const message of Object.values(catalogs[language])) {
    expect(message.trim()).not.toBe('');
  }
});

/** International abbreviations, written the same in every language. */
const acronyms = ['reader.mode.rsvp', 'reader.mode.orp'];

const placeholders = (message: string) => (message.match(/\{\w+\}/g) ?? []).sort();

test.each(languages)('%s keeps the same placeholders as English', (language) => {
  for (const key of Object.keys(catalogs.en) as (keyof typeof catalogs.en)[]) {
    expect([key, placeholders(catalogs[language][key])]).toEqual([
      key,
      placeholders(catalogs.en[key]),
    ]);
  }
});

test.each([
  ['ar', /\p{Script=Arabic}/u],
  ['ru', /\p{Script=Cyrillic}/u],
] as const)('%s messages use the right script', (language, script) => {
  for (const [key, message] of Object.entries(catalogs[language])) {
    if (acronyms.includes(key)) continue;
    expect([key, message]).toEqual([key, expect.stringMatching(script)]);
  }
});

test.each([
  // Words that are genuinely the same in both languages.
  ['fr', []],
  ['de', ['reader.tone.sepia']],
] as const)('%s messages are translated from English', (language, sameWords) => {
  const same = Object.entries(catalogs[language])
    .filter(([key, message]) => message === catalogs.en[key as keyof typeof catalogs.en])
    .filter(([key]) => !acronyms.includes(key))
    .map(([key]) => key);
  expect(same).toEqual(sameWords);
});

test('only Arabic is right-to-left', () => {
  expect(languages.filter((l) => directionOf(l) === 'rtl')).toEqual(['ar']);
});

test('language resolution', () => {
  expect(resolveLanguage('ar', ['fr'])).toBe('ar');
  expect(resolveLanguage('system', ['fr', 'en'])).toBe('fr');
  expect(resolveLanguage('system', ['es', 'ar', 'en'])).toBe('ar');
  expect(resolveLanguage('system', ['es', null])).toBe('en');
  expect(resolveLanguage('system', [])).toBe('en');
});

test('the trademarked name "Bionic Reading" is not used', () => {
  expect(JSON.stringify(catalogs)).not.toMatch(/bionic/i);
});

test.each(languages)('%s is used when it is the device language', (language) => {
  expect(resolveLanguage('system', [language, 'en'])).toBe(language);
});
