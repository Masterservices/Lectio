import { prefs } from '@/app/prefs';
import { createStore, useStore } from '@/app/store';

import type { fr } from './fr';
import type { Locale } from './locales';

export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type MessageKey = keyof typeof fr;
/** French is the reference: every other language must have the same messages. */
export type Messages = { [K in MessageKey]: (typeof fr)[K] extends string ? string : Plural };

type Values = Record<string, string | number>;

const loaders: Record<Locale, () => Promise<{ messages: Messages }>> = {
  fr: () => import('./fr'),
  en: () => import('./en'),
  ar: () => import('./ar'),
  ru: () => import('./ru'),
  de: () => import('./de'),
};

export interface I18n {
  locale: Locale;
  direction: 'ltr' | 'rtl';
  /** A message with its {values}. Plural messages choose their form from `n`. */
  t: (key: MessageKey, values?: Values) => string;
  number: (value: number) => string;
  percent: (share: number) => string;
  /** "2 min 18 s" */
  duration: (ms: number) => string;
  /** "12 min", never less than one. */
  minutes: (ms: number) => string;
  /** "today", "yesterday", then "3 March". */
  day: (time: number) => string;
  date: (time: number, options: Intl.DateTimeFormatOptions) => string;
}

const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;

/** French punctuation never starts a line: its spaces are unbreakable. */
const french = (text: string) => text.replace(/« /g, '«\u00A0').replace(/ ([»:;!?%])/g, '\u00A0$1');

export function createI18n(locale: Locale, messages: Messages): I18n {
  // Same digits as in the books and the page numbers, whatever the region of the device.
  const tag = locale === 'ar' ? 'ar-u-nu-latn' : locale;
  const plural = new Intl.PluralRules(locale);
  const number = new Intl.NumberFormat(tag, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: 0 });
  const unit = (name: string) =>
    new Intl.NumberFormat(tag, { style: 'unit', unit: name, unitDisplay: 'short', maximumFractionDigits: 0 });
  const [hour, minute, second] = [unit('hour'), unit('minute'), unit('second')];
  const relative = new Intl.RelativeTimeFormat(tag, { numeric: 'auto' });

  return {
    locale,
    direction: locale === 'ar' ? 'rtl' : 'ltr',
    t(key, values = {}) {
      const message = messages[key] as string | Plural;
      const text =
        typeof message === 'string'
          ? message
          : (message[plural.select(Number(values.n ?? 0))] ?? message.other);
      return (locale === 'fr' ? french(text) : text).replace(/\{(\w+)\}/g, (match, name: string) => {
        const value = values[name];
        if (value === undefined) return match;
        if (typeof value === 'number') return number.format(value);
        // A title in the other direction must not move the words around it.
        return locale === 'ar' || RIGHT_TO_LEFT.test(value) ? `\u2068${value}\u2069` : value;
      });
    },
    number: (value) => number.format(value),
    percent: (share) => percent.format(share),
    duration(ms) {
      const seconds = Math.round(ms / 1000);
      if (seconds < 60) return second.format(seconds);
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) {
        const rest = seconds % 60;
        return rest ? `${minute.format(minutes)} ${second.format(rest)}` : minute.format(minutes);
      }
      const rest = minutes % 60;
      return rest ? `${hour.format(Math.floor(minutes / 60))} ${minute.format(rest)}` : hour.format(minutes / 60);
    },
    minutes(ms) {
      const minutes = Math.max(Math.round(ms / 60000), 1);
      if (minutes < 60) return minute.format(minutes);
      const rest = minutes % 60;
      return rest ? `${hour.format(Math.floor(minutes / 60))} ${minute.format(rest)}` : hour.format(minutes / 60);
    },
    day(time) {
      const start = (value: number) => new Date(value).setHours(0, 0, 0, 0);
      const days = Math.round((start(time) - start(Date.now())) / 86_400_000);
      if (days > -2) return relative.format(days, 'day');
      const sameYear = new Date(time).getFullYear() === new Date().getFullYear();
      return new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(time);
    },
    date: (time, options) => new Intl.DateTimeFormat(tag, options).format(time),
  };
}

const current = createStore<{ i18n: I18n | null }>({ i18n: null });

/** Loads a language, then switches the whole interface at once. */
export async function setLanguage(locale: Locale): Promise<void> {
  const { messages } = await loaders[locale]();
  const i18n = createI18n(locale, messages);
  document.documentElement.lang = locale;
  document.documentElement.dir = i18n.direction;
  current.set({ i18n });
  prefs.set({ language: locale });
}

/** The interface is only rendered once a language is loaded. */
export function useI18n(): I18n {
  return useStore(current, (state) => state.i18n)!;
}

export const i18n = (): I18n => current.get().i18n!;
