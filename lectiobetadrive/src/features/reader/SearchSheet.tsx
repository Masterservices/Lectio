import { useDeferredValue, useMemo, useState } from 'react';

import { readyShare, type BookMeta } from '@/app/library';
import type { ReadingEngine } from '@/core/engine';
import { pageOf } from '@/core/tokenize';
import { useI18n } from '@/i18n';
import { SearchField } from '@/ui/SearchField';
import { Sheet } from '@/ui/Sheet';

import { searchBook } from './search';

const LIMIT = 60;

export function SearchSheet({ engine, book, onClose }: { engine: ReadingEngine; book: BookMeta; onClose: () => void }) {
  const { t, number } = useI18n();
  const [query, setQuery] = useState('');
  const asked = useDeferredValue(query);
  const hits = useMemo(() => searchBook(engine.model, asked, LIMIT), [engine.model, asked]);
  return (
    <Sheet title={t('search')} onClose={onClose} className="tall">
      <SearchField value={query} label={t('searchBook')} onChange={setQuery} focus />
      {readyShare(book) < 1 && <p className="muted search-count">{t('searchReady', { last: book.scan!.ready })}</p>}
      <p className="muted search-count" role="status">
        {asked.trim().length < 2
          ? ''
          : hits.length === 0
            ? t('noResult')
            : hits.length === LIMIT
              ? t('manyResults', { n: LIMIT })
              : t('results', { n: hits.length })}
      </p>
      <ul className="hits">
        {hits.map((hit, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => {
                engine.seek(hit.word, performance.now());
                onClose();
              }}
            >
              <span className="grow serif" dir={engine.model.direction}>
                {hit.before}
                <mark>{hit.match}</mark>
                {hit.after}
              </span>
              <span className="numbers muted">{number(pageOf(engine.model, hit.word))}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
