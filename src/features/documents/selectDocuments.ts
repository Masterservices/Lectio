import type { LibraryDocument } from '@/types/document';

export type ReadingStatus = 'unread' | 'reading' | 'finished';
export type StatusFilter = 'all' | ReadingStatus;
export type SortOrder = 'recent' | 'title' | 'progress';

export interface DocumentQuery {
  search: string;
  status: StatusFilter;
  /** Null shows every category. */
  category: string | null;
  sort: SortOrder;
}

export const defaultQuery: DocumentQuery = {
  search: '',
  status: 'all',
  category: null,
  sort: 'recent',
};

export function statusOf({ progress }: LibraryDocument): ReadingStatus {
  if (progress >= 1) return 'finished';
  return progress > 0 ? 'reading' : 'unread';
}

/** Ignores case and accents, so "miserables" finds "Misérables". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

const activity = (document: LibraryDocument) => document.lastOpenedAt ?? document.addedAt;

export function selectDocuments(
  documents: readonly LibraryDocument[],
  query: DocumentQuery,
  locale: string,
): LibraryDocument[] {
  const search = normalize(query.search.trim());
  const comparators: Record<SortOrder, (a: LibraryDocument, b: LibraryDocument) => number> = {
    recent: (a, b) => activity(b) - activity(a),
    title: (a, b) => a.title.localeCompare(b.title, locale),
    progress: (a, b) => b.progress - a.progress,
  };
  return documents
    .filter(
      (document) =>
        (query.status === 'all' || statusOf(document) === query.status) &&
        (query.category === null || document.category === query.category) &&
        normalize(`${document.title} ${document.author ?? ''}`).includes(search),
    )
    .sort(comparators[query.sort]);
}

/** Opened documents, most recent first. */
export function recentDocuments(documents: readonly LibraryDocument[]): LibraryDocument[] {
  return documents
    .filter((document) => document.lastOpenedAt !== null)
    .sort((a, b) => activity(b) - activity(a));
}

export function categoriesOf(documents: readonly LibraryDocument[], locale: string): string[] {
  const names = documents.flatMap(({ category }) => (category ? [category] : []));
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, locale));
}
