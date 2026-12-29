import { Search } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';

import type { ReadingEngine } from '@/core/engine';
import { pageOf } from '@/core/tokenize';
import { useI18n } from '@/i18n';
import { Sheet } from '@/ui/Sheet';

import { searchBook } from './search';

const LIMIT = 60;

export function SearchSheet({ engine, onClose }: { engine: ReadingEngine; onClose: () => void }) {
  const { t, number } = useI18n();
  const [query, setQuery] = useState('');
  const asked = useDeferredValue(query);
  const hits = useMemo(() => searchBook(engine.model, asked, LIMIT), [engine, asked]);
  return (
    <Sheet title={t('search')} onClose={onClose} className="tall">
      <label className="search-field">
        <Search size={20} aria-hidden="true" />
        <input
          type="search"
          data-focus
          value={query}
          placeholder={t('searchBook')}
          aria-label={t('searchBook')}
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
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
