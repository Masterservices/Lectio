import { openArchive } from './archive';
import { decodeText } from './encoding';
import { parseMarkdown, parsePlainText, titleFromFileName } from './text';
import { ImportError, type ImportContext, type ParsedBook } from './types';

/** Largest file that can be opened without exhausting the memory of a phone. */
const LARGEST = 250_000_000;

const startsWith = (bytes: Uint8Array, text: string, offset = 0) =>
  [...text].every((letter, i) => bytes[offset + i] === letter.charCodeAt(0));

/** Recognises a file by its content first: names and types are often wrong on phones. */
export async function parseFile(name: string, bytes: Uint8Array, context: ImportContext): Promise<ParsedBook> {
  if (bytes.length === 0) throw new ImportError('empty');
  if (bytes.length > LARGEST) throw new ImportError('too-large');
  const title = titleFromFileName(name);
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 1024));

  if (head.includes('%PDF-')) return (await import('./pdf')).parsePdf(bytes, title, context);
  if (startsWith(bytes, 'PK\u0003\u0004')) return parseZip(bytes, title, context);
  if (/<FictionBook/i.test(head) || extension === 'fb2') return (await import('./fb2')).parseFb2(bytes, title);
  if (startsWith(bytes, 'BOOKMOBI', 60) || /^(mobi|azw3?|kfx|prc)$/.test(extension)) throw new ImportError('kindle');
  if (/^\{\\rtf|^\u00D0\u00CF\u0011\u00E0/.test(head) || /^(pdf|epub|docx?|odt|rtf|djvu|jpe?g|png|webp|gif|heic|zip|rar|7z|xlsx?|pptx?)$/.test(extension)) {
    throw new ImportError(/^(pdf|epub|docx|odt)$/.test(extension) ? 'invalid' : 'unsupported');
  }

  const text = decodeText(bytes, /charset=["']?([\w-]+)/i.exec(head)?.[1]);
  if (text.slice(0, 4000).includes('\u0000')) throw new ImportError('unsupported');
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<(!doctype html|html)/i.test(text) || /^x?html?$/.test(extension)) {
    return parseWebPage(text, title);
  }
  return /^(md|markdown)$/.test(extension) ? parseMarkdown(text, title) : parsePlainText(text, title);
}

async function parseZip(bytes: Uint8Array, title: string, context: ImportContext): Promise<ParsedBook> {
  const names: string[] = [];
  await openArchive(bytes, (name) => {
    names.push(name);
    return false;
  });
  const has = (pattern: RegExp) => names.find((name) => pattern.test(name));
  if (has(/^META-INF\/container\.xml$/i)) return (await import('./epub')).parseEpub(bytes, title, context);
  if (has(/^word\/document\.xml$/i) || has(/^content\.xml$/i)) {
    const archive = await openArchive(bytes, (name) => /\.xml$/i.test(name));
    const office = await import('./office');
    return has(/^word\/document\.xml$/i) ? office.parseDocx(archive, title) : office.parseOdt(archive, title);
  }
  const inner = has(/\.(fb2|txt|html?|md)$/i);
  if (!inner || names.length > 30) throw new ImportError('unsupported');
  const archive = await openArchive(bytes, (name) => name === inner);
  return parseFile(inner.split('/').pop()!, archive.bytes(inner)!, context);
}

async function parseWebPage(text: string, title: string): Promise<ParsedBook> {
  const [{ BookBuilder, normalizeText }, { readHtml }, { emptyReport }] = await Promise.all([
    import('./builder'),
    import('./dom'),
    import('./types'),
  ]);
  const page = new DOMParser().parseFromString(text, 'text/html');
  const builder = new BookBuilder();
  const report = emptyReport();
  readHtml(page.querySelector('article, main') ?? page.body, builder, report);
  const { pages, ...content } = builder.content();
  if (content.blocks.length === 0) throw new ImportError('empty');
  return { ...content, title: normalizeText(page.title) || title, format: 'html', pages, realPages: false, report };
}

/** Pasted text: its first line is used as a title when it looks like one. */
export function parsePasted(text: string, untitled: string): ParsedBook {
  const [first = ''] = text.trim().split('\n');
  const looksLikeTitle = first.length > 2 && first.length < 80 && !/[.!?…:;,]$/.test(first.trim());
  const start = first.trim().split(/\s+/).slice(0, 6).join(' ');
  return parsePlainText(text, looksLikeTitle ? first.trim() : start ? `${start}…` : untitled, 'paste');
}
