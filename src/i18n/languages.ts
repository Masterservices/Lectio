import { ar } from './ar';
import { de } from './de';
import { en, type Messages } from './en';
import { fr } from './fr';
import { ru } from './ru';

/**
 * The single list of supported languages, in the order shown in Settings.
 * `supportedLocales` in app.json must match it; a test checks this.
 */
export const catalogs = { fr, en, ar, ru, de } satisfies Record<string, Messages>;

export type Language = keyof typeof catalogs;
export type LanguagePreference = 'system' | Language;
export type Direction = 'ltr' | 'rtl';

/** Each language is shown in its own name so it can be found from any interface. */
export const languageNames: Record<Language, string> = {
  fr: 'Français',
  en: 'English',
  ar: 'العربية',
  ru: 'Русский',
  de: 'Deutsch',
};

export const languages = Object.keys(catalogs) as Language[];

export const languagePreferences: LanguagePreference[] = ['system', ...languages];

export function directionOf(language: Language): Direction {
  return language === 'ar' ? 'rtl' : 'ltr';
}

/** Picks the first supported device language, in the user's order; English otherwise. */
export function resolveLanguage(
  preference: LanguagePreference,
  deviceLanguages: readonly (string | null)[],
): Language {
  if (preference !== 'system') return preference;
  const match = deviceLanguages.find((code) => languages.some((l) => l === code));
  return (match as Language | undefined) ?? 'en';
}
