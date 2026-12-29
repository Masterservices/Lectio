import { ArrowDownWideNarrow, FileUp, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useLibrary, type BookMeta } from '@/app/library';
import { createStore, useStore } from '@/app/store';
import { chooseFile, openDemo } from '@/features/importer/importer';
import { useI18n, type MessageKey } from '@/i18n';
import { ProgressWave } from '@/ui/ProgressWave';

import { fold } from '../reader/search';
import { BookCard } from './BookCard';

type Shelf = 'all' | 'reading' | 'books' | 'pdf' | 'study' | 'finished';
type Order = 'recent' | 'title' | 'progress';

const shelves: { value: Shelf; label: MessageKey | null; keep: (book: BookMeta) => boolean }[] = [
  { value: 'all', label: 'shelfAll', keep: () => true },
  { value: 'reading', label: 'shelfReading', keep: (book) => book.progress > 0 && book.progress < 1 },
  { value: 'books', label: 'shelfBooks', keep: (book) => ['epub', 'fb2'].includes(book.format) || book.words > 20_000 },
  { value: 'pdf', label: null, keep: (book) => book.format === 'pdf' },
  { value: 'study', label: 'shelfStudy', keep: (book) => book.study },
  { value: 'finished', label: 'shelfFinished', keep: (book) => book.finishedAt !== null },
];

/** The view is kept while Lectio is open: coming back from a book finds the same shelf. */
const view = createStore<{ shelf: Shelf; order: Order; query: string }>({ shelf: 'all', order: 'recent', query: '' });

export function Library() {
  const { t, locale } = useI18n();
  const books = useLibrary((state) => state.books);
  const lasting = useLibrary((state) => state.lasting);
  const { shelf, order, query } = useStore(view, (state) => state);
  const [focused, setFocused] = useState(false);

  const shown = useMemo(() => {
    const wanted = fold(query.trim()).text;
    const { keep } = shelves.find((entry) => entry.value === shelf)!;
    const list = books.filter((book) => keep(book) && fold(`${book.title} ${book.author ?? ''}`).text.includes(wanted));
    const last = (book: BookMeta) => Math.max(book.openedAt ?? 0, book.addedAt);
    if (order === 'title') return list.sort((a, b) => a.title.localeCompare(b.title, locale, { numeric: true }));
    if (order === 'progress') return list.sort((a, b) => b.progress - a.progress);
    return list.sort((a, b) => last(b) - last(a));
  }, [books, shelf, order, query, locale]);

  const reading = books.filter((book) => book.progress > 0 && book.progress < 1).length;

  if (books.length === 0) {
    return (
      <div className="page empty-page">
        <EmptyShelf />
        <h1 className="page-title">{t('noBooks')}</h1>
        <p className="muted">{t('noBooksDetail')}</p>
        <div className="halt-actions">
          <button type="button" className="button primary" onClick={chooseFile}>
            <FileUp size={20} /> {t('chooseFile')}
          </button>
          <button type="button" className="button" onClick={() => void openDemo()}>
            {t('tryDemo')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page library">
      <div className="row between">
        <h1 className="page-title">{t('library')}</h1>
        <button type="button" className="button primary small" onClick={chooseFile}>
          <FileUp size={19} /> {t('importShort')}
        </button>
      </div>
      {!lasting && <p className="notice">{t('notKept')}</p>}
      <div className={`search-field ${focused ? 'focused' : ''}`}>
        <Search size={20} aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder={t('searchBooks')}
          aria-label={t('searchBooks')}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => view.set({ query: event.target.value })}
        />
        {query && (
          <button type="button" className="icon-button" aria-label={t('clearSearch')} onClick={() => view.set({ query: '' })}>
            <X size={20} />
          </button>
        )}
      </div>
      <div className="shelves" role="group" aria-label={t('shelves')}>
        {shelves.map(({ value, label, keep }) => {
          const count = books.filter(keep).length;
          if (count === 0 && value !== shelf) return null;
          return (
            <button key={value} type="button" aria-pressed={shelf === value} onClick={() => view.set({ shelf: value })}>
              {label ? t(label) : 'PDF'} <span className="numbers">{count}</span>
            </button>
          );
        })}
        <label className="order">
          <ArrowDownWideNarrow size={18} aria-hidden="true" />
          <span className="visually-hidden">{t('sortBy')}</span>
          <select value={order} onChange={(event) => view.set({ order: event.target.value as Order })}>
            <option value="recent">{t('sortRecent')}</option>
            <option value="title">{t('sortTitle')}</option>
            <option value="progress">{t('sortProgress')}</option>
          </select>
        </label>
      </div>
      {shown.length === 0 ? (
        <div className="empty-note">
          <p>{t('noMatch')}</p>
          <button type="button" className="link" onClick={() => view.set({ query: '', shelf: 'all' })}>
            {t('showAll')}
          </button>
        </div>
      ) : (
        <ul className="book-grid">
          {shown.map((book) => (
            <li key={book.id}>
              <BookCard book={book} />
            </li>
          ))}
        </ul>
      )}
      {reading > 0 && <p className="library-foot muted">{t('readingNow', { n: reading })}</p>}
    </div>
  );
}

/** Three books that wait, and the wave they will become. */
export function EmptyShelf() {
  return (
    <div className="empty-shelf" aria-hidden="true">
      <span />
      <span />
      <span />
      <ProgressWave profile={[0.2, 0.7, 0.4, 0.9, 0.5, 0.8, 0.3]} value={0} />
    </div>
  );
}

