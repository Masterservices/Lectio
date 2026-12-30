import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { originalFile, readyPages, type BookMeta } from '@/app/library';
import type { ReadingEngine } from '@/core/engine';
import { wordOnPage } from '@/core/tokenize';
import { useI18n } from '@/i18n';
import type { PageViewer } from '@/import/pdf';
import { PasswordForm } from '@/ui/PasswordForm';
import { Sheet } from '@/ui/Sheet';

interface Ask {
  wrong: boolean;
  answer: (password: string | null) => void;
}

/** The page as it was printed: figures, tables and layout that the text alone cannot give. */
export function OriginalSheet({ engine, book, onClose }: { engine: ReadingEngine; book: BookMeta; onClose: () => void }) {
  const { t, number } = useI18n();
  const [page, setPage] = useState(engine.page);
  const [viewer, setViewer] = useState<PageViewer | null>(null);
  const [failed, setFailed] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [drawn, setDrawn] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let current = true;
    let opened: PageViewer | null = null;
    const password = (wrong: boolean) =>
      new Promise<string | null>((resolve) => {
        setAsk({
          wrong,
          answer: (value) => {
            setAsk(null);
            resolve(value);
          },
        });
      });
    void (async () => {
      try {
        const bytes = await originalFile(book.id);
        if (!bytes) throw new Error('No file');
        const { openViewer } = await import('@/import/pdf');
        opened = await openViewer(bytes, password);
        if (current) setViewer(opened);
        else opened.close();
      } catch {
        if (current) setFailed(true);
      }
    })();
    return () => {
      current = false;
      opened?.close();
    };
  }, [book.id]);

  useEffect(() => {
    const target = canvas.current;
    if (!viewer || !target) return;
    let current = true;
    const width = Math.round(target.parentElement!.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
    // PDF.js cannot draw twice on the same canvas at the same time: draw aside, then copy.
    const aside = document.createElement('canvas');
    viewer.draw(page, width, aside).then(
      () => {
        if (!current) return;
        target.width = aside.width;
        target.height = aside.height;
        target.getContext('2d')!.drawImage(aside, 0, 0);
        setDrawn(page);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [viewer, page]);

  const label = t('pageOf', { page, total: book.pages });
  return (
    <Sheet
      title={t('originalPage')}
      onClose={onClose}
      wide
      className="original"
      foot={
        viewer && (
          <>
            <div className="pager">
              <button type="button" className="icon-button" aria-label={t('previousPage')} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft size={24} className="flip" />
              </button>
              <span className="numbers" dir="ltr" role="status" aria-label={label}>
                {number(page)} / {number(book.pages)}
              </span>
              <button type="button" className="icon-button" aria-label={t('nextPage')} disabled={page >= book.pages} onClick={() => setPage(page + 1)}>
                <ChevronRight size={24} className="flip" />
              </button>
            </div>
            <button
              type="button"
              className="button primary"
              // The text of the last pages of a scan can still be missing.
              disabled={page > readyPages(book)}
              onClick={() => {
                engine.seek(wordOnPage(engine.model, page), performance.now());
                onClose();
              }}
            >
              {t('readFromHere')}
            </button>
          </>
        )
      }
    >
      {failed ? (
        <p className="empty-note">{t('noOriginal')}</p>
      ) : ask ? (
        <PasswordForm wrong={ask.wrong} onAnswer={ask.answer} />
      ) : (
        <div className="original-page">
          <canvas ref={canvas} role="img" aria-label={label} style={{ opacity: drawn ? 1 : 0 }} />
          {!drawn && <p className="empty-note">{t('opening')}</p>}
        </div>
      )}
    </Sheet>
  );
}
