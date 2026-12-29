import { BookmarkPlus, Trash2 } from 'lucide-react';

import { updateBook, type BookMeta } from '@/app/library';
import type { ReadingEngine } from '@/core/engine';
import { pageOf, positionOf, wordAt } from '@/core/tokenize';
import { i18n, useI18n } from '@/i18n';
import { Sheet } from '@/ui/Sheet';
import { toast } from '@/ui/toast';

/** The first words of a passage. */
function opening(text: string, length: number): string {
  return text.length <= length ? text : `${text.slice(0, text.lastIndexOf(' ', length))}…`;
}

/** Marks the start of the current sentence. */
export function addBookmark(engine: ReadingEngine, book: BookMeta) {
  const { model } = engine;
  const start = model.sentenceStart[engine.sentence] ?? 0;
  const position = positionOf(model, start);
  const known = book.bookmarks.some((mark) => mark.position.block === position.block && mark.position.offset === position.offset);
  if (!known) {
    const text = opening(model.blocks[position.block]!.text.slice(position.offset).replace(/\s+/g, ' '), 110);
    updateBook(book.id, {
      bookmarks: [...book.bookmarks, { position, page: pageOf(model, start), text, at: Date.now() }].sort(
        (a, b) => a.position.block - b.position.block || a.position.offset - b.position.offset,
      ),
    });
  }
  toast(i18n().t('bookmarkAdded'));
}

interface Props {
  engine: ReadingEngine;
  book: BookMeta;
  onClose: () => void;
}

export function BookmarksSheet({ engine, book, onClose }: Props) {
  const { t } = useI18n();
  return (
    <Sheet
      title={t('bookmarks')}
      onClose={onClose}
      foot={
        <button type="button" className="button" onClick={() => addBookmark(engine, book)}>
          <BookmarkPlus size={20} /> {t('addBookmark')}
        </button>
      }
    >
      {book.bookmarks.length === 0 ? (
        <p className="empty-note">{t('noBookmarks')}</p>
      ) : (
        <ul className="hits">
          {book.bookmarks.map((mark) => (
            <li key={`${mark.position.block}-${mark.position.offset}`} className="row">
              <button
                type="button"
                className="grow"
                onClick={() => {
                  engine.seek(wordAt(engine.model, mark.position), performance.now());
                  onClose();
                }}
              >
                <span className="grow">
                  <span className="serif clamp-2" dir="auto">
                    {mark.text}
                  </span>
                  <small className="muted">{t('pageOf', { page: mark.page, total: book.pages })}</small>
                </span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={t('removeBookmark')}
                onClick={() => {
                  updateBook(book.id, { bookmarks: book.bookmarks.filter((other) => other !== mark) });
                  toast(t('removeBookmark'), { label: t('undo'), run: () => updateBook(book.id, { bookmarks: book.bookmarks }) });
                }}
              >
                <Trash2 size={20} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
