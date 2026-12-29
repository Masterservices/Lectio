import { BookBuilder, normalizeText, plainHeadingLevel } from './builder';
import { emptyReport, ImportError, type BookFormat, type ParsedBook } from './types';

/** Plain text: paragraphs separated by blank lines, by indents, or one per line. */
export function parsePlainText(source: string, title: string, format: BookFormat = 'txt'): ParsedBook {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  if (!source.trim()) throw new ImportError('empty');
  const filled = lines.filter((line) => line.trim());
  const blank = lines.length - filled.length;
  const longest = percentile(filled.map((line) => line.trimEnd().length), 0.9);
  // Lines cut at a fixed width, as in old electronic books, are joined back into paragraphs.
  const wrapped = longest <= 100 && longest >= 40 && filled.length > 8;
  const spaced = blank >= filled.length * 0.06;
  const builder = new BookBuilder();
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length === 0) return;
    const level = paragraph.length <= 2 ? plainHeadingLevel(paragraph.join(' ')) : 0;
    if (level > 0) builder.add('heading', paragraph.join(' '), level);
    else if (isVerse(paragraph, longest)) builder.add('verse', paragraph.map((l) => l.trim()).join('\n'));
    else builder.add('text', joinLines(paragraph));
    paragraph = [];
  };

  for (const line of lines) {
    const text = line.trim();
    if (!text) {
      if (spaced || !wrapped) flush();
      continue;
    }
    if (/^([*·•_=~-]\s*){3,}$/.test(text)) {
      flush();
      continue;
    }
    if (!wrapped) {
      flush();
      paragraph.push(line);
      flush();
      continue;
    }
    const previous = paragraph[paragraph.length - 1];
    const indented = /^(\t| {2,}|\u3000)/.test(line) && previous !== undefined && !/^(\t| {2,})/.test(previous);
    const afterShort =
      previous !== undefined && !spaced && previous.trimEnd().length < longest * 0.75 && /[.!?…»”"]\s*$/.test(previous);
    if (indented || afterShort || /^[—–-]\s/.test(text)) flush();
    paragraph.push(line);
  }
  flush();
  if (builder.blocks.length === 0) throw new ImportError('empty');
  const { pages, ...content } = builder.content();
  return { ...content, title, format, pages, realPages: false, report: emptyReport() };
}

function joinLines(lines: string[]): string {
  return lines.reduce((text, line) => {
    const next = line.trim();
    if (/\p{Ll}[-\u2010\u00AD]$/u.test(text) && /^\p{Ll}/u.test(next)) return text.slice(0, -1) + next;
    return text ? `${text} ${next}` : next;
  }, '');
}

/** Several short lines in a row that end early: a poem or a song. */
function isVerse(lines: string[], longest: number): boolean {
  if (lines.length < 3) return false;
  const short = lines.filter((line) => line.trim().length < longest * 0.72).length;
  return short / lines.length > 0.8;
}

export function percentile(values: number[], share: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(Math.floor(sorted.length * share), sorted.length - 1)]!;
}

/** The parts of Markdown that matter for reading. */
export function parseMarkdown(text: string, title: string): ParsedBook {
  const { source, header } = splitHeader(text.replace(/\r\n?/g, '\n'));
  const builder = new BookBuilder();
  let paragraph: string[] = [];
  let code: string[] | null = null;
  let table: string[] = [];
  const inline = (text: string) =>
    text
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/(\*\*|__)(?=\S)(.+?)\1/g, '$2')
      .replace(/(^|[^\p{L}\p{N}])([*_])(?=\S)(.+?)\2(?![\p{L}\p{N}])/gu, '$1$3');
  const flush = () => {
    if (paragraph.length > 0) builder.add('text', inline(paragraph.join(' ')));
    if (table.length > 0) builder.add('table', table.join('\n'));
    paragraph = [];
    table = [];
  };
  for (const line of source.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      if (code) {
        builder.add('code', code.join('\n'));
        code = null;
      } else {
        flush();
        code = [];
      }
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      builder.add('heading', inline(heading[2]!), heading[1]!.length);
    } else if (/^\s*\|.*\|\s*$/.test(line)) {
      if (paragraph.length > 0) flush();
      if (!/^\s*\|[\s|:-]+\|\s*$/.test(line)) table.push(inline(line.trim().replace(/^\||\|$/g, '').trim()));
    } else if (item) {
      flush();
      builder.add('item', inline(item[1]!));
    } else if (/^\s*>/.test(line)) {
      flush();
      builder.add('quote', inline(line.replace(/^\s*>\s?/, '')));
    } else if (!line.trim() || /^\s*([-*_]\s*){3,}$/.test(line)) {
      flush();
    } else {
      paragraph.push(line.trim());
    }
  }
  if (code) builder.add('code', (code as string[]).join('\n'));
  flush();
  if (builder.blocks.length === 0) throw new ImportError('empty');
  const { pages, ...content } = builder.content();
  const first = content.toc[0];
  return {
    ...content,
    title: header.get('title') ?? (first && first.level === 1 && first.block === 0 ? first.title : title),
    author: header.get('author'),
    format: 'md',
    pages,
    realPages: false,
    report: emptyReport(),
  };
}

/** The lines "title: …" between two "---" describe the file: they are not part of the text. */
function splitHeader(source: string): { source: string; header: Map<string, string> } {
  const header = new Map<string, string>();
  const found = /^\uFEFF?---[ \t]*\n((?:[\w-]+:.*\n|[ \t]+.*\n|- .*\n)+)(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(source);
  if (!found) return { source, header };
  for (const line of found[1]!.split('\n')) {
    const [, name, value] = /^([\w-]+):\s*(.+?)\s*$/.exec(line) ?? [];
    const text = normalizeText((value ?? '').replace(/^(["'])(.*)\1$/, '$2'));
    if (name && text) header.set(name.toLowerCase(), text);
  }
  return { source: source.slice(found[0].length), header };
}

/** "Mon_livre (1).pdf" becomes "Mon livre". */
export function titleFromFileName(name: string): string {
  const base = name.replace(/\.(fb2\.zip|[a-z0-9]{1,5})$/i, '');
  const text = normalizeText(base.replace(/[_+]+/g, ' ').replace(/\s*\(\d+\)$/, ''));
  return text || name;
}
