import type { BookBuilder } from './builder';
import { normalizeText } from './builder';
import type { ImportReport } from './types';

const blockTags = new Set(
  `address article aside blockquote body center dd details div dl dt fieldset figcaption figure footer form
   h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section summary table td th tr ul`.split(/\s+/),
);
const ignoredTags = new Set(['script', 'style', 'template', 'head', 'noscript', 'iframe', 'object', 'audio', 'video', 'button', 'input', 'select', 'form']);

/**
 * Walks an HTML document and keeps its text and structure. Only text is read: scripts, styles and
 * markup of the file never reach the page.
 *
 * Returns the block that holds each element id, so that a table of contents can point to it.
 */
export function readHtml(
  root: Element,
  builder: BookBuilder,
  report: ImportReport,
  anchors = new Map<string, number>(),
): Map<string, number> {
  let inline = '';
  let pendingIds: string[] = [];

  const mark = (block: number) => {
    if (block < 0) return;
    for (const id of pendingIds) anchors.set(id, block);
    pendingIds = [];
  };
  const flush = (kind: 'text' | 'item' | 'quote' = 'text') => {
    if (normalizeText(inline)) {
      const lines = inline.split('\n').map(normalizeText).filter(Boolean);
      // Line breaks written by the author mean verse; one or two are only layout.
      if (lines.length >= 3 && lines.every((line) => line.length < 90)) mark(builder.add('verse', lines.join('\n')));
      else mark(builder.add(kind, lines.join(' ')));
    }
    inline = '';
  };

  const visit = (node: Node, kind: 'text' | 'item' | 'quote') => {
    if (node.nodeType === 3) {
      inline += (node.textContent ?? '').replace(/\s+/g, (space) => (/[\u00A0\u202F]/.test(space) ? space.trim() || '\u00A0' : ' '));
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const tag = element.localName.toLowerCase();
    if (ignoredTags.has(tag) || element.hasAttribute('hidden')) return;
    if (tag === 'br') {
      inline += '\n';
      return;
    }
    if (isNoteCall(element, tag)) {
      report.noteCalls += 1;
      return;
    }
    const isBlock = blockTags.has(tag);
    if (isBlock) flush(kind);
    const id = element.getAttribute('id');
    if (id) pendingIds.push(id);

    const level = /^h([1-6])$/.exec(tag)?.[1];
    if (level) {
      const lines = textOf(element);
      if (lines) mark(builder.add('heading', lines, Number(level)));
      return;
    }
    if (tag === 'table') {
      const rows = [...element.querySelectorAll('tr')].map((row) =>
        [...row.children].map((cell) => normalizeText(cell.textContent ?? '')).filter(Boolean).join(' | '),
      );
      const text = rows.filter(Boolean);
      // A table with one cell per row is only layout.
      if (text.some((row) => row.includes(' | '))) mark(builder.add('table', text.join('\n')));
      else for (const row of text) mark(builder.add('text', row));
      return;
    }
    if (tag === 'pre') {
      mark(builder.add('code', element.textContent ?? ''));
      return;
    }
    if (tag === 'math') {
      inline += normalizeText(element.getAttribute('alttext') ?? element.textContent ?? '');
      return;
    }
    if (tag === 'img' || tag === 'svg' || tag === 'image') {
      report.figures += 1;
      const label = element.getAttribute('alt') ?? '';
      if (label.length > 3 && !inline.trim() && !/^(cover|couverture|image|img|\S+\.(png|jpe?g|gif))$/i.test(label.trim())) {
        flush(kind);
        mark(builder.add('figure', label));
      }
      return;
    }
    const inside = tag === 'li' ? 'item' : tag === 'blockquote' ? 'quote' : kind;
    for (const child of [...element.childNodes]) visit(child, inside);
    if (isBlock) flush(inside);
  };
  visit(root, 'text');
  flush();
  mark(builder.blocks.length - 1);
  return anchors;
}

function textOf(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  for (const br of [...copy.querySelectorAll('br')]) br.replaceWith(' ');
  for (const note of [...copy.querySelectorAll('sup, a')]) {
    if (isNoteCall(note, note.localName.toLowerCase())) note.remove();
  }
  return normalizeText(copy.textContent ?? '');
}

/** "mot¹²" must not be read "mot douze". */
function isNoteCall(element: Element, tag: string): boolean {
  if (tag !== 'a' && tag !== 'sup') return false;
  const type = element.getAttribute('epub:type') ?? element.getAttribute('role') ?? '';
  if (/noteref/.test(type)) return true;
  const text = (element.textContent ?? '').trim();
  if (!/^[[(]?(\d{1,3}|[*†‡]{1,3})[\])]?$/.test(text)) return false;
  return tag === 'sup' || element.querySelector('sup') !== null || /^#|#(fn|note|_ftn)/i.test(element.getAttribute('href') ?? '');
}
