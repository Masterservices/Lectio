import { all, attributeOf, first, type Archive } from './archive';
import { BookBuilder, normalizeText } from './builder';
import { emptyReport, ImportError, type ImportReport, type ParsedBook } from './types';

/** Word documents. */
export function parseDocx(archive: Archive, title: string): ParsedBook {
  const xml = archive.xml('word/document.xml');
  const body = xml && first(xml, 'body');
  if (!body) throw new ImportError('invalid');
  const levels = headingStyles(archive);
  const builder = new BookBuilder();
  const report = emptyReport();

  const textOf = (paragraph: Element) => {
    let text = '';
    for (const node of [...paragraph.getElementsByTagName('*')]) {
      if (node.localName === 't') text += node.textContent ?? '';
      else if (node.localName === 'tab') text += ' ';
      else if (node.localName === 'br' || node.localName === 'cr') text += '\n';
      else if (node.localName === 'noBreakHyphen') text += '-';
      else if (/^(foot|end)noteReference$/.test(node.localName)) report.noteCalls += 1;
      else if (node.localName === 'drawing') report.figures += 1;
    }
    return text;
  };
  const walk = (parent: Element) => {
    for (const child of [...parent.children]) {
      if (child.localName === 'p') {
        const properties = first(child, 'pPr');
        const style = attributeOf(properties && first(properties, 'pStyle'), 'val') ?? '';
        const outline = attributeOf(properties && first(properties, 'outlineLvl'), 'val');
        const level = levels.get(style) ?? (outline !== undefined && Number(outline) < 6 ? Number(outline) + 1 : 0);
        const text = textOf(child);
        if (level > 0) builder.add('heading', text, level);
        else if (properties && first(properties, 'numPr')) builder.add('item', text);
        else if (/quote|citation/i.test(style)) builder.add('quote', text);
        else addLines(builder, text);
      } else if (child.localName === 'tbl') {
        addTable(builder, all(child, 'tr').map((row) => all(row, 'tc').map((cell) => normalizeText(textOf(cell)))));
      } else if (child.localName === 'sdt' || child.localName === 'sdtContent') {
        walk(child);
      }
    }
  };
  walk(body);
  return finish(archive.xml('docProps/core.xml'), builder, report, title, 'docx');
}

/** Style identifiers change with the language of Word; their internal names do not. */
function headingStyles(archive: Archive): Map<string, number> {
  const levels = new Map<string, number>([['Title', 1]]);
  const styles = archive.xml('word/styles.xml');
  for (const style of styles ? all(styles, 'style') : []) {
    const id = attributeOf(style, 'styleId');
    const name = attributeOf(first(style, 'name'), 'val');
    const level = /^heading (\d)$/i.exec(name ?? '')?.[1];
    if (id && level) levels.set(id, Number(level));
    else if (id && name?.toLowerCase() === 'title') levels.set(id, 1);
  }
  return levels;
}

/** OpenDocument texts, from LibreOffice. */
export function parseOdt(archive: Archive, title: string): ParsedBook {
  const xml = archive.xml('content.xml');
  const root = xml && all(xml, 'text').find((element) => element.parentElement?.localName === 'body');
  if (!root) throw new ImportError('invalid');
  const builder = new BookBuilder();
  const report = emptyReport();
  const textOf = (element: Element): string => {
    let out = '';
    for (const node of [...element.childNodes]) {
      if (node.nodeType === 3) out += node.textContent ?? '';
      else if (node.nodeType === 1) {
        const child = node as Element;
        if (child.localName === 'note') report.noteCalls += 1;
        else if (child.localName === 'line-break') out += '\n';
        else if (child.localName === 's' || child.localName === 'tab') out += ' ';
        else if (child.localName === 'frame') report.figures += 1;
        else out += textOf(child);
      }
    }
    return out;
  };
  const walk = (parent: Element, item: boolean) => {
    for (const child of [...parent.children]) {
      if (child.localName === 'h') {
        builder.add('heading', textOf(child), Number(attributeOf(child, 'outline-level') ?? 1));
      } else if (child.localName === 'p') {
        if (item) builder.add('item', textOf(child));
        else addLines(builder, textOf(child));
      } else if (child.localName === 'list' || child.localName === 'list-item') walk(child, true);
      else if (child.localName === 'section') walk(child, item);
      else if (child.localName === 'table') {
        addTable(builder, all(child, 'table-row').map((row) => all(row, 'table-cell').map((cell) => normalizeText(textOf(cell)))));
      }
    }
  };
  walk(root, false);
  return finish(archive.xml('meta.xml'), builder, report, title, 'odt');
}

function addLines(builder: BookBuilder, text: string) {
  const lines = text.split('\n').map(normalizeText).filter(Boolean);
  if (lines.length >= 3 && lines.every((line) => line.length < 90)) builder.add('verse', lines.join('\n'));
  else for (const line of lines) builder.add('text', line);
}

function addTable(builder: BookBuilder, rows: string[][]) {
  const lines = rows.map((cells) => cells.filter(Boolean).join(' | ')).filter(Boolean);
  if (lines.some((line) => line.includes(' | '))) builder.add('table', lines.join('\n'));
  else for (const line of lines) builder.add('text', line);
}

function finish(
  meta: Document | undefined,
  builder: BookBuilder,
  report: ImportReport,
  title: string,
  format: 'docx' | 'odt',
): ParsedBook {
  const { pages, ...content } = builder.content();
  if (content.blocks.length === 0) throw new ImportError('empty');
  return {
    ...content,
    title: normalizeText((meta && first(meta, 'title')?.textContent) ?? '') || title,
    author: normalizeText((meta && first(meta, 'creator')?.textContent) ?? '') || undefined,
    format,
    pages,
    realPages: false,
    report,
  };
}
