import { useI18n, type MessageKey } from '@/i18n';
import type { ScanLanguage } from '@/scan/files';
import { Segments } from '@/ui/controls';

import './scan.css';

const names: Record<ScanLanguage, MessageKey> = {
  fr: 'languageFr',
  en: 'languageEn',
  ar: 'languageAr',
  ru: 'languageRu',
  de: 'languageDe',
};

/** The languages whose letters Lectio can recognise. */
export function LanguageChoice({ value, onChange }: { value: ScanLanguage | null; onChange: (language: ScanLanguage) => void }) {
  const { t } = useI18n();
  return (
    <div className="scan-language">
      <p aria-hidden="true">{t('scanLanguage')}</p>
      <Segments<ScanLanguage>
        soft
        className="wraps"
        label={t('scanLanguage')}
        value={value}
        onChange={onChange}
        options={(Object.keys(names) as ScanLanguage[]).map((language) => ({ value: language, label: t(names[language]) }))}
      />
    </div>
  );
}
