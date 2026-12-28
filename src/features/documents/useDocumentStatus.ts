import { useI18n } from '@/i18n/I18nProvider';
import type { LibraryDocument } from '@/types/document';

import { statusOf } from './selectDocuments';

/** Describes progress in words, so it never depends on color or a bar alone. */
export function useDocumentStatus(): (document: LibraryDocument) => string {
  const { t, formatPercent } = useI18n();
  return (document) => {
    switch (statusOf(document)) {
      case 'unread':
        return t('document.unread');
      case 'finished':
        return t('document.finished');
      case 'reading':
        return t('document.progress', { percent: formatPercent(document.progress) });
    }
  };
}
