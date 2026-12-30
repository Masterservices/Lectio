import { ArrowLeft } from 'lucide-react';

import type { BookMeta } from '@/app/library';
import { goBack } from '@/app/navigation';
import { useScans } from '@/app/scans';
import { useWakeLock } from '@/features/reader/device';
import { useI18n } from '@/i18n';
import { Cover } from '@/ui/Cover';

import { ScanStatus } from './ScanStatus';

/** A scan whose first pages are being recognised: it opens by itself as soon as they are. */
export function ScanWait({ book }: { book: BookMeta }) {
  const { t } = useI18n();
  const active = useScans((state) => state.id === book.id);
  const glimpse = useScans((state) => (state.id === book.id ? state.glimpse : ''));
  useWakeLock(active);
  return (
    <main className="reader-message scan-wait">
      <button type="button" className="icon-button" aria-label={t('back')} onClick={() => goBack('library')}>
        <ArrowLeft size={23} className="flip" />
      </button>
      <span className="scan-page" data-active={active || undefined}>
        <Cover book={book} />
      </span>
      <h1 className="serif clamp-2" dir="auto">
        {book.title}
      </h1>
      <ScanStatus book={book} />
      {glimpse ? (
        <p key={glimpse} className="scan-glimpse serif" dir={book.direction}>
          {glimpse}
        </p>
      ) : (
        !book.scan!.stopped && <p className="muted scan-opens">{t('scanOpens')}</p>
      )}
    </main>
  );
}
