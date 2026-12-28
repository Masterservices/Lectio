import { useLocales } from 'expo-localization';
import { createContext, use, useMemo, type ReactNode } from 'react';

import { DirectionView } from '@/components/DirectionView';
import { useStoredPreference } from '@/storage/useStoredPreference';

import type { MessageKey } from './en';
import {
  catalogs,
  directionOf,
  languagePreferences,
  resolveLanguage,
  type Direction,
  type Language,
  type LanguagePreference,
} from './languages';

interface I18nValue {
  language: Language;
  direction: Direction;
  isRTL: boolean;
  preference: LanguagePreference;
  setPreference: (preference: LanguagePreference) => void;
  t: (key: MessageKey, values?: Record<string, string>) => string;
  formatNumber: (value: number) => string;
  /** Takes a fraction: 0.5 becomes "50%" in the current language. */
  formatPercent: (fraction: number) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * Sets layout direction on the root view rather than through I18nManager, so changing
 * language takes effect at once. I18nManager.forceRTL needs an app restart.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const locales = useLocales();
  const [preference, setPreference] = useStoredPreference(
    'language',
    languagePreferences,
    'system',
  );
  const language = resolveLanguage(
    preference,
    locales.map((locale) => locale.languageCode),
  );
  const direction = directionOf(language);

  const value = useMemo<I18nValue>(
    () => ({
      language,
      direction,
      isRTL: direction === 'rtl',
      preference,
      setPreference,
      t: (key, values = {}) =>
        catalogs[language][key].replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match),
      formatNumber: (number) => new Intl.NumberFormat(language).format(number),
      formatPercent: (fraction) =>
        new Intl.NumberFormat(language, { style: 'percent' }).format(fraction),
    }),
    [language, direction, preference, setPreference],
  );

  return (
    <I18nContext value={value}>
      <DirectionView testID="direction-root" direction={direction} style={{ flex: 1 }}>
        {children}
      </DirectionView>
    </I18nContext>
  );
}

export function useI18n(): I18nValue {
  const value = use(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}
