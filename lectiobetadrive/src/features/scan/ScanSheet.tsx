import { ScanText } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { Unread } from '@/import/types';
import { useI18n } from '@/i18n';
import { downloadSize, type ScanLanguage } from '@/scan/files';
import { SwitchRow } from '@/ui/controls';
import { Sheet } from '@/ui/Sheet';

import { LanguageChoice } from './LanguageChoice';

export interface ScanOrder {
  language: ScanLanguage;
  /** The reader has picked the language. */
  chosen: boolean;
  /** Every page is read as a picture, whatever text the file has. */
  all: boolean;
}

/** `without`: the reader prefers the text of the file. */
export type ScanChoice = ScanOrder | 'without' | null;

export interface ScanQuestion {
  title: string;
  /** Pictures without text, letters that cannot be read, some pages only, or the reader is not happy with the text. */
  why: Unread | 'some' | 'poor';
  /** Pages that are pictures, when there are only some of them. */
  pages: number;
  /** Language proposed first. */
  guess: ScanLanguage;
  /** The file has enough text of its own to be read as it is. */
  readable: boolean;
  answer: (choice: ScanChoice) => void;
}

const leads = { scanned: 'scanLead', garbled: 'scanGarbled', some: 'scanSome', poor: 'scanAll' } as const;

/** A PDF made of pictures: says what can be done, in how much time, and asks for the language. */
export function ScanSheet({ title, why, pages, guess, readable, answer }: ScanQuestion) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<ScanLanguage | null>(null);
  const language = chosen ?? guess;
  const [every, setEvery] = useState(false);
  const [size, setSize] = useState(0);
  useEffect(() => {
    let current = true;
    void downloadSize(language).then((value) => current && setSize(value));
    return () => {
      current = false;
    };
  }, [language]);
  const start = () => answer({ language, chosen: chosen !== null, all: every || why === 'garbled' || why === 'poor' });

  return (
    <Sheet
      title={t('scanTitle')}
      icon={<ScanText size={24} aria-hidden="true" />}
      onClose={() => answer(null)}
      foot={
        <>
          {readable && (
            <button type="button" className="button" onClick={() => answer('without')}>
              {t(why === 'garbled' ? 'scanKeep' : 'scanWithout')}
            </button>
          )}
          <button type="button" className="button primary" onClick={start}>
            {t('scanStart')}
          </button>
        </>
      }
    >
      <p className="truncate muted" dir="auto">
        {title}
      </p>
      <div className="scan-lead">
        <p>{t(leads[why], { n: pages })}</p>
        <p>{t(why === 'some' || why === 'poor' ? 'scanHowLater' : 'scanHow')}</p>
      </div>
      <LanguageChoice value={language} onChange={setChosen} />
      {why === 'some' && <SwitchRow label={t('scanEvery')} detail={t('scanEveryDetail')} checked={every} onChange={setEvery} />}
      <p className="scan-note muted" role="status">
        {language === 'ar' && <span>{t('scanArabic')}</span>}
        {size > 0 && <span>{t('scanDownload', { size })}</span>}
      </p>
    </Sheet>
  );
}
