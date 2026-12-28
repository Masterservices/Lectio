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

test.each([
  ['ar', /\p{Script=Arabic}/u],
  ['ru', /\p{Script=Cyrillic}/u],
] as const)('%s messages use the right script', (language, script) => {
  for (const [key, message] of Object.entries(catalogs[language])) {
    if (key !== 'home.title') expect(message).toMatch(script);
  }
});

test.each(['fr', 'de'] as const)('%s messages are translated from English', (language) => {
  const same = Object.entries(catalogs[language])
    .filter(([key, message]) => message === catalogs.en[key as keyof typeof catalogs.en])
    .map(([key]) => key);
  expect(same).toEqual(['home.title']);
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

test.each(languages)('%s is used when it is the device language', (language) => {
  expect(resolveLanguage('system', [language, 'en'])).toBe(language);
});
