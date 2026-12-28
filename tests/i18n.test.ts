import { catalogs, directionOf, languages, resolveLanguage } from '@/i18n/languages';

test.each(languages)('%s has every message, with no blanks', (language) => {
  expect(Object.keys(catalogs[language]).sort()).toEqual(Object.keys(catalogs.en).sort());
  for (const message of Object.values(catalogs[language])) {
    expect(message.trim()).not.toBe('');
  }
});

test('Arabic messages are written in Arabic', () => {
  for (const [key, message] of Object.entries(catalogs.ar)) {
    if (key !== 'home.title') expect(message).toMatch(/\p{Script=Arabic}/u);
  }
});

test('only Arabic is right-to-left', () => {
  expect(languages.filter((l) => directionOf(l) === 'rtl')).toEqual(['ar']);
});

test('language resolution', () => {
  expect(resolveLanguage('ar', ['fr'])).toBe('ar');
  expect(resolveLanguage('system', ['fr', 'en'])).toBe('fr');
  expect(resolveLanguage('system', ['de', 'ar', 'en'])).toBe('ar');
  expect(resolveLanguage('system', ['de', null])).toBe('en');
  expect(resolveLanguage('system', [])).toBe('en');
});
