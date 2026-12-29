import type { Block, BookContent, TextLanguage, TocEntry } from '@/core/types';

import type { Content } from './types';

export type ContentLanguage = Exclude<TextLanguage, 'other'>;

const loaders: Record<ContentLanguage, () => Promise<{ content: Content }>> = {
  fr: () => import('./fr'),
  en: () => import('./en'),
  ar: () => import('./ar'),
  ru: () => import('./ru'),
  de: () => import('./de'),
};

export async function loadContent(language: ContentLanguage): Promise<Content> {
  return (await loaders[language]()).content;
}

/** Characters on an estimated page, for texts that have no pages of their own. */
export const PAGE_LENGTH = 1500;

/** Turns the light notation of the built-in texts into a book. */
export function parseContent(text: string, pageLength = PAGE_LENGTH): BookContent {
  const blocks: Block[] = [];
  const toc: TocEntry[] = [];
  let characters = 0;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const page = 1 + Math.floor(characters / pageLength);
    const heading = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (heading) {
      const level = heading[1]!.length;
      toc.push({ title: heading[2]!, level, block: blocks.length });
      blocks.push({ kind: 'heading', level, text: heading[2]!, page });
    } else {
      blocks.push({ kind: 'text', text: trimmed, page });
    }
    characters += trimmed.length;
  }
  return { blocks, toc };
}
