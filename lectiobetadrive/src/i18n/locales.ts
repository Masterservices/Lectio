export type Locale = 'fr' | 'en' | 'ar' | 'ru' | 'de';

/** The five languages of Lectio (decision D-011). Only Arabic is written from right to left. */
export const locales: { code: Locale; name: string }[] = [
  { code: 'fr', name: 'Français' },
  { code: 'en', name: 'English' },
  { code: 'ar', name: 'العربية' },
  { code: 'ru', name: 'Русский' },
  { code: 'de', name: 'Deutsch' },
];

export const isLocale = (value: unknown): value is Locale => locales.some(({ code }) => code === value);

/** First language of the browser that Lectio speaks. */
export function preferredLocale(languages: readonly string[] = navigator.languages ?? []): Locale {
  for (const language of languages) {
    const code = language.toLowerCase().split('-')[0];
    if (isLocale(code)) return code;
  }
  return 'fr';
}
