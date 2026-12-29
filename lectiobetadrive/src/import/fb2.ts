import { all, attributeOf, first, parseXml } from './archive';
import { BookBuilder, normalizeText } from './builder';
import { decodeText } from './encoding';
import { emptyReport, ImportError, type ParsedBook } from './types';

/** FictionBook, the usual format of Russian electronic books. */
export function parseFb2(bytes: Uint8Array, title: string): ParsedBook {
  const start = new TextDecoder('latin1').decode(bytes.slice(0, 200));
  const declared = /encoding=["']([\w-]+)["']/i.exec(start)?.[1];
  const xml = parseXml(decodeText(bytes, declared));
  const bodies = all(xml, 'body');
  if (bodies.length === 0) throw new ImportError('invalid');

  const builder = new BookBuilder();
  const report = emptyReport();

  const text = (element: Element): string => {
    let out = '';
    for (const node of [...element.childNodes]) {
      if (node.nodeType === 3) out += node.textContent ?? '';
      else if (node.nodeType === 1) {
        const child = node as Element;
        if (child.localName === 'a' && child.getAttribute('type') === 'note') report.noteCalls += 1;
        else if (child.localName === 'image') report.figures += 1;
        else out += text(child);
      }
    }
    return out;
  };
  const paragraphs = (element: Element) =>
    all(element, 'p').map((p) => normalizeText(text(p))).filter(Boolean).join(' ');

  const walk = (element: Element, depth: number, kind: 'text' | 'quote') => {
    for (const child of [...element.children]) {
      switch (child.localName) {
        case 'title':
          builder.add('heading', paragraphs(child), depth);
          break;
        case 'subtitle':
          builder.add('heading', text(child), 3);
          break;
        case 'section':
          walk(child, depth + 1, kind);
          break;
        case 'p':
          builder.add(kind, text(child));
          break;
        case 'epigraph':
        case 'cite':
        case 'annotation':
          walk(child, depth, 'quote');
          break;
        case 'text-author':
          builder.add('quote', text(child));
          break;
        case 'poem':
          for (const stanza of all(child, 'stanza')) {
            builder.add('verse', all(stanza, 'v').map((v) => normalizeText(text(v))).join('\n'));
          }
          break;
        case 'table':
          builder.add('table', all(child, 'tr').map((row) => [...row.children].map((c) => normalizeText(text(c))).join(' | ')).join('\n'));
          break;
        case 'image':
          report.figures += 1;
          break;
        default:
          break;
      }
    }
  };
  // The first body is the book; the others hold its notes, kept at the end.
  for (const body of bodies) walk(body, 0, 'text');

  const { pages, ...content } = builder.content();
  if (content.blocks.length === 0) throw new ImportError('empty');
  const info = first(xml, 'title-info');
  const author = info && first(info, 'author');
  const name = author && ['first-name', 'last-name'].map((tag) => normalizeText(first(author, tag)?.textContent ?? '')).filter(Boolean).join(' ');
  return {
    ...content,
    title: normalizeText((info && first(info, 'book-title')?.textContent) ?? '') || title,
    author: name || undefined,
    format: 'fb2',
    pages,
    realPages: false,
    cover: cover(xml),
    report,
  };
}

function cover(xml: Document): Blob | undefined {
  const page = first(xml, 'coverpage');
  const image = page && first(page, 'image');
  const href = attributeOf(image, 'href')?.replace(/^#/, '');
  const binary = href && all(xml, 'binary').find((e) => e.getAttribute('id') === href);
  if (!binary) return undefined;
  try {
    const data = atob((binary.textContent ?? '').replace(/\s+/g, ''));
    return new Blob([Uint8Array.from(data, (c) => c.charCodeAt(0))], {
      type: binary.getAttribute('content-type') ?? 'image/jpeg',
    });
  } catch {
    return undefined;
  }
}
