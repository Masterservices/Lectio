import { createContext, use, type ReactNode } from 'react';

import type { LibraryDocument, ReaderContent } from '@/types/document';

export interface DocumentsValue {
  documents: readonly LibraryDocument[];
  contentOf: (id: string) => ReaderContent | null;
}

/** Until PDF import arrives in L2, Lectio has no documents. */
export const noDocuments: DocumentsValue = { documents: [], contentOf: () => null };

const DocumentsContext = createContext<DocumentsValue>(noDocuments);

export function DocumentsProvider({
  value,
  children,
}: {
  value: DocumentsValue;
  children: ReactNode;
}) {
  return <DocumentsContext value={value}>{children}</DocumentsContext>;
}

export function useDocuments(): DocumentsValue {
  return use(DocumentsContext);
}
