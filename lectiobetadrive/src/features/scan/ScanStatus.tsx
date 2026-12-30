import { Pause, Play, RotateCcw } from 'lucide-react';
import { useState } from 'react';

import type { BookMeta } from '@/app/library';
import { changeLanguage, keepPassword, knowsPassword, startScan, stopScan, useScans } from '@/app/scans';
import { useI18n, type MessageKey } from '@/i18n';
import type { ScanLanguage } from '@/scan/files';
import { PasswordForm } from '@/ui/PasswordForm';
import { WaveProgress } from '@/ui/WaveProgress';

import { LanguageChoice } from './LanguageChoice';

/** Under this, in ms, the time left is not worth saying. */
const SHORT = 45_000;

/** Where the recognition of a book is, and what the reader can do about it. */
export function ScanStatus({ book }: { book: BookMeta }) {
  const i18n = useI18n();
  const { t } = i18n;
  const active = useScans((state) => state.id === book.id);
  const download = useScans((state) => state.download);
  const work = useScans((state) => state.done);
  const pages = useScans((state) => state.total);
  const left = useScans((state) => state.left);
  const scan = book.scan!;
  const total = active ? pages : scan.total;
  const done = active ? work : scan.done;
  const start = () => startScan(book.id);

  if (!active && scan.stopped === 'password') {
    return (
      <PasswordForm
        wrong={knowsPassword(book.id)}
        onAnswer={(password) => {
          if (!password) return;
          keepPassword(book.id, password);
          start();
        }}
      />
    );
  }
  if (!active && (scan.stopped === 'language' || scan.stopped === 'empty')) {
    return (
      <div className="scan-status">
        <p role="alert">{t(scan.stopped === 'language' ? 'scanStopLanguage' : 'scanStopEmpty')}</p>
        <AnotherLanguage book={book} />
      </div>
    );
  }
  const trouble = !active && scan.stopped ? troubles[scan.stopped] : undefined;
  const opening = active && download !== null;
  const queued = !active && !scan.stopped;
  return (
    <div className="scan-status">
      <WaveProgress value={opening ? download : done / Math.max(total, 1)} label={t('scanTitle')} />
      {/* The pages are not said aloud one after the other: the wave gives them to those who ask. */}
      <p className="muted numbers" role={trouble ? 'alert' : opening || queued ? 'status' : undefined}>
        {trouble ? t(trouble) : opening ? t(download > 0 ? 'scanLoading' : 'scanPreparing') : queued ? t('scanQueued') : t('scanPages', { done, total })}
        {active && download === null && left !== null && left > SHORT && <span className="scan-left">{t('scanTime', { time: i18n.minutes(left) })}</span>}
      </p>
      {active ? (
        <button type="button" className="button small" onClick={() => void stopScan(book.id)}>
          <Pause size={18} aria-hidden="true" /> {t('scanPause')}
        </button>
      ) : (
        <button type="button" className="button small" onClick={start}>
          {trouble ? <RotateCcw size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
          {t(trouble ? 'retry' : scan.stopped ? 'carryOn' : 'scanNow')}
        </button>
      )}
    </div>
  );
}

const troubles: Partial<Record<string, MessageKey>> = {
  network: 'scanStopNetwork',
  browser: 'scanStopBrowser',
  failed: 'scanStopFailed',
};

/** Reads the pages again, once the reader has said in which language. */
export function AnotherLanguage({ book, onStart }: { book: BookMeta; onStart?: () => void }) {
  const { t } = useI18n();
  const [language, setLanguage] = useState<ScanLanguage>(book.scan!.language);
  return (
    <>
      <LanguageChoice value={language} onChange={setLanguage} />
      <button
        type="button"
        className="button primary"
        onClick={() => {
          void changeLanguage(book.id, language);
          onStart?.();
        }}
      >
        {t('scanStart')}
      </button>
    </>
  );
}
