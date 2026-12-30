import { ScanText, Undo2 } from 'lucide-react';
import { useState } from 'react';

import { readyShare, unfinished, updateBook, type BookMeta } from '@/app/library';
import type { TextLanguage } from '@/core/types';
import { canScan, restoreText, scanBook } from '@/features/importer/importer';
import { AnotherLanguage, ScanStatus } from '@/features/scan/ScanStatus';
import type { BookFormat } from '@/import/types';
import { useI18n, type MessageKey } from '@/i18n';
import { SwitchRow } from '@/ui/controls';
import { Sheet } from '@/ui/Sheet';

export const formatNames: Record<BookFormat, string> = {
  pdf: 'PDF',
  epub: 'EPUB',
  fb2: 'FB2',
  docx: 'Word',
  odt: 'ODT',
  txt: 'TXT',
  md: 'Markdown',
  html: 'HTML',
  paste: 'TXT',
  demo: 'Lectio',
};

export const languageNames: Record<TextLanguage, MessageKey> = {
  fr: 'languageFr',
  en: 'languageEn',
  ar: 'languageAr',
  ru: 'languageRu',
  de: 'languageDe',
  other: 'languageOther',
};

/** What the import did to the file. Nothing is left out without a word. */
export function DetailsSheet({ book, onClose }: { book: BookMeta; onClose: () => void }) {
  const { t, percent } = useI18n();
  const { report, scan } = book;
  const [again, setAgain] = useState(false);
  const leaveFor = (task: (book: BookMeta) => Promise<void>) => () => {
    onClose();
    void task(book);
  };
  const notes = [
    // Until the end, a book that had a text of its own keeps it.
    scan && book.words > 0 && (!unfinished(book) || readyShare(book) < 1) && t('scanReport'),
    report.furniture > 0 && t('reportFurniture', { n: report.furniture }),
    report.emptyPages > 0 && (scan ? !unfinished(book) && t('scanEmpty', { n: report.emptyPages }) : t('reportEmpty', { n: report.emptyPages })),
    report.noteCalls > 0 && t('reportNotes', { n: report.noteCalls }),
    report.figures > 0 && t('reportFigures', { n: report.figures }),
    report.unreadable > 0.005 && t('reportUnreadable', { share: percent(Math.max(report.unreadable, 0.01)) }),
  ].filter((note): note is string => Boolean(note));
  return (
    <Sheet title={t('details')} onClose={onClose}>
      <p className="serif details-title" dir="auto">
        {book.title}
      </p>
      <dl className="details">
        <div>
          <dt>{t('reportFormat')}</dt>
          <dd>{formatNames[book.format]}</dd>
        </div>
        <div>
          <dt>{t('reportLanguage')}</dt>
          <dd>{t(languageNames[book.language])}</dd>
        </div>
        <div>
          <dt>{t('reportLength')}</dt>
          <dd>
            {t(book.realPages ? 'pages' : 'aboutPages', { n: book.pages })}, {t('words', { n: book.words })}
          </dd>
        </div>
      </dl>
      {scan && (unfinished(book) || scan.stopped) && (
        <div className="details-scan">
          <ScanStatus book={book} />
        </div>
      )}
      <ul className="plain-list">
        {notes.length === 0 ? <li>{t('reportClean')}</li> : notes.map((note) => <li key={note}>{note}</li>)}
        {!book.realPages && <li>{t('estimatedPages')}</li>}
      </ul>
      {report.furniture > 0 && (
        <SwitchRow
          label={t('readFurniture')}
          detail={t('readFurnitureDetail')}
          checked={book.furniture}
          onChange={(furniture) => updateBook(book.id, { furniture })}
        />
      )}
      {canScan(book) && (
        <button type="button" className="link" onClick={leaveFor(scanBook)}>
          <ScanText size={18} aria-hidden="true" /> {t('scanStart')}
        </button>
      )}
      {book.hasFile && scan && !unfinished(book) && !scan.stopped && (
        <>
          {again ? (
            <div className="scan-again">
              <AnotherLanguage book={book} onStart={() => setAgain(false)} />
            </div>
          ) : (
            <button type="button" className="link" onClick={() => setAgain(true)}>
              <ScanText size={18} aria-hidden="true" /> {t('scanAgain')}
            </button>
          )}
          {scan.all && (
            <button type="button" className="link" onClick={leaveFor(restoreText)}>
              <Undo2 size={18} aria-hidden="true" className="flip" /> {t('scanUndo')}
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}
