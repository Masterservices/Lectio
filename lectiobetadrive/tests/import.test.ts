import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, test } from 'vitest';

import { openArchive } from '@/import/archive';
import { decodeText } from '@/import/encoding';
import { parseEpub } from '@/import/epub';
import { parseFb2 } from '@/import/fb2';
import { parseDocx, parseOdt } from '@/import/office';
import { layoutPdf, type Fragment, type PdfPage } from '@/import/pdfLayout';
import { parseMarkdown, parsePlainText, titleFromFileName } from '@/import/text';
import { ImportError, type ImportContext } from '@/import/types';

const context: ImportContext = {
  progress: () => undefined,
  password: () => Promise.resolve(null),
  signal: new AbortController().signal,
};

/** Text lines as a PDF draws them: 11-point type on a 595 × 842 page. */
function page(number: number, lines: [text: string, x: number, y: number, options?: Partial<Fragment>][]): PdfPage {
  return {
    number,
    width: 595,
    height: 842,
    fragments: lines.map(([text, x, y, options]) => ({
      text, x, y, size: 11, font: 'body', width: text.length * (options?.size ?? 11) * 0.45, ...options,
    })),
  };
}
const full = (start: string) => start.padEnd(88, 'x');
const kinds = (pages: PdfPage[]) => layoutPdf(pages).blocks.map((block) => `${block.kind}: ${block.text.replace(/x{4,}/g, '…')}`);

describe('PDF layout', () => {
  test('joins lines, mends broken words and keeps real hyphens', () => {
    const text = [
      page(1, [
        [`${full('La compré')}hen-`, 80, 100],
        [`sion ${full('vient')} peut-`, 80, 114],
        ['être plus tard.', 80, 128],
        [full('Un autre paragraphe'), 100, 142],
        ['avec la compréhension entière.', 80, 156],
      ]),
    ];
    const [first, second] = layoutPdf(text).blocks;
    expect(first!.text).toMatch(/hension vient/);
    expect(first!.text).toMatch(/peut-être plus tard\.$/);
    expect(second!.text).toMatch(/^Un autre paragraphe/);
  });

  test('reads two columns one after the other, below a wide title', () => {
    const column = (name: string, x: number) =>
      Array.from({ length: 10 }, (_, i): [string, number, number] => [`${name}${i} `.padEnd(45, 'x'), x, 140 + i * 14]);
    const { blocks } = layoutPdf([
      page(1, [['Un titre sur toute la largeur', 120, 80, { size: 22, font: 'title' }], ...column('gauche', 60), ...column('droite', 320)]),
    ]);
    expect(blocks[0]).toMatchObject({ kind: 'heading', level: 1 });
    const text = blocks.map((block) => block.text).join(' ');
    expect(text.indexOf('gauche9')).toBeLessThan(text.indexOf('droite0'));
    expect(text.indexOf('gauche0')).toBeLessThan(text.indexOf('gauche9'));
  });

  test('keeps running headers, page numbers and footnotes out of the flow, not out of the book', () => {
    const pages = Array.from({ length: 5 }, (_, i) =>
      page(i + 1, [
        ['Le titre du livre', 200, 40, { size: 9 }],
        [full(`Une phrase qui commence page ${i + 1} et`), 80, 100],
        [full('continue sans point'), 80, 114],
        [`1 Une note de bas de page.`, 80, 740, { size: 8 }],
        [String(i + 1), 290, 800, { size: 9 }],
      ]),
    );
    const { blocks, report } = layoutPdf(pages);
    expect(blocks.filter((block) => block.kind === 'furniture').length).toBe(report.furniture);
    expect(report.furniture).toBeGreaterThanOrEqual(10);
    const body = blocks.filter((block) => block.kind === 'text');
    expect(body).toHaveLength(1);
    expect(body[0]!.pageBreaks?.map(([, number]) => number)).toEqual([2, 3, 4, 5]);
    expect(body[0]!.text).not.toMatch(/titre du livre|note de bas/);
  });

  test('does not mistake chapter titles for running headers', () => {
    const pages = Array.from({ length: 6 }, (_, i) =>
      page(i + 1, [[`Chapitre ${i * 3 + 1}`, 220, 60, { size: 18, font: 'title' }], [full('Le texte'), 80, 100], ['finit ici.', 80, 114]]),
    );
    const { toc } = layoutPdf(pages);
    expect(toc.map((entry) => entry.title)).toEqual(['Chapitre 1', 'Chapitre 4', 'Chapitre 7', 'Chapitre 10', 'Chapitre 13', 'Chapitre 16']);
  });

  test('recognises tables, code and verse', () => {
    const verse = ['Oui, puisque je retrouve un ami si fidèle,', 'Ma fortune va prendre une face nouvelle ;', 'Et déjà son courroux semble s’être adouci,'];
    const result = kinds([
      page(1, [
        [full('Un paragraphe'), 80, 60], [full('assez long'), 80, 74], ['se termine.', 80, 88],
        ['Année', 80, 130], ['Lecteurs', 220, 130], ['Vitesse', 360, 130],
        ['2024', 80, 144], ['120', 220, 144], ['240', 360, 144],
        ['const a = 1;', 80, 200, { mono: true, font: 'mono' }], ['return a;', 93.2, 214, { mono: true, font: 'mono' }],
        ...verse.map((line, i): [string, number, number] => [line, 80, 260 + i * 14]),
      ]),
    ]);
    expect(result).toContain('table: Année | Lecteurs | Vitesse\n2024 | 120 | 240');
    expect(result).toContain('code: const a = 1;\n  return a;');
    expect(result).toContain(`verse: ${verse.join('\n')}`);
  });

  test('reports pages without text and unknown letters', () => {
    const { report } = layoutPdf([page(1, [['abc\u0000\u0000\u0000', 80, 100]]), page(2, [])]);
    expect(report.emptyPages).toBe(1);
    expect(report.unreadable).toBeCloseTo(0.5);
  });
});

describe('text files', () => {
  test('guesses old encodings', () => {
    const russian = Uint8Array.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2, 0x2c, 0x20, 0xec, 0xe8, 0xf0, 0x21, 0x20, 0xdd, 0xf2, 0xee, 0x20, 0xea, 0xed, 0xe8, 0xe3, 0xe0, 0x2e]);
    expect(decodeText(russian)).toBe('Привет, мир! Это книга.');
    expect(decodeText(Uint8Array.from([0x64, 0xe9, 0x6a, 0xe0, 0x20, 0x6c, 0x75, 0x20, 0x65, 0x74, 0x20, 0x72, 0x65, 0x6c, 0x75]))).toBe('déjà lu et relu');
    expect(decodeText(strToU8('déjà en UTF-8'))).toBe('déjà en UTF-8');
  });

  test('joins lines cut at a fixed width and finds chapters', () => {
    const lines = Array.from({ length: 12 }, (_, i) => `ligne ${i} qui remplit la largeur habituelle de soixante-dix signes ou`);
    const book = parsePlainText(['CHAPITRE PREMIER', '', ...lines, 'presque.', '', 'Un second paragraphe.'].join('\n'), 'Livre');
    expect(book.toc).toEqual([{ title: 'CHAPITRE PREMIER', level: 1, block: 0 }]);
    expect(book.blocks).toHaveLength(3);
    expect(book.blocks[1]!.text).toMatch(/ou ligne 1 .* presque\.$/);
  });

  test('keeps one paragraph per line when lines are long', () => {
    const book = parsePlainText(`${'Un premier paragraphe. '.repeat(12)}\n${'Un second. '.repeat(20)}`, 'Livre');
    expect(book.blocks.map((block) => block.kind)).toEqual(['text', 'text']);
  });

  test('reads Markdown structure without its signs', () => {
    const book = parseMarkdown('# Titre\n\nDu **gras** et un [lien](https://exemple.fr).\n\n- un\n- deux\n\n```\nx = 1\n```\n', 'fichier');
    expect(book.title).toBe('Titre');
    expect(book.blocks.map((block) => [block.kind, block.text])).toEqual([
      ['heading', 'Titre'], ['text', 'Du gras et un lien.'], ['item', 'un'], ['item', 'deux'], ['code', 'x = 1'],
    ]);
  });

  test('Markdown: the header of the file gives the title, not the text', () => {
    const book = parseMarkdown('---\ntitle: "Le Carnet bleu"\nauthor: Anne Exemple\ntags:\n  - mer\n---\n\n# Un\n\nDu texte.\n', 'fichier');
    expect(book).toMatchObject({ title: 'Le Carnet bleu', author: 'Anne Exemple' });
    expect(book.blocks.map((block) => block.text)).toEqual(['Un', 'Du texte.']);
    // A rule between two paragraphs is not a header.
    expect(parseMarkdown('---\n\nTexte : un.\n\n---\n\nDeux.', 'x').blocks.map((block) => block.text)).toEqual(['Texte : un.', 'Deux.']);
  });

  test('refuses an empty file and names books after their file', () => {
    expect(() => parsePlainText('  \n ', 'x')).toThrow(ImportError);
    expect(titleFromFileName('Mon_livre_préféré (1).pdf')).toBe('Mon livre préféré');
    expect(titleFromFileName('voina.fb2.zip')).toBe('voina');
  });
});

describe('electronic books', () => {
  const epub = (extra: Record<string, string> = {}) =>
    zipSync({
      'META-INF/container.xml': strToU8('<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>'),
      'OEBPS/book.opf': strToU8(`<package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Le livre</dc:title><dc:creator>Anne Exemple</dc:creator></metadata>
        <manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/><item id="a" href="text/un.xhtml" media-type="application/xhtml+xml"/><item id="b" href="text/deux%20bis.xhtml" media-type="application/xhtml+xml"/></manifest>
        <spine><itemref idref="a"/><itemref idref="b"/></spine></package>`),
      'OEBPS/nav.xhtml': strToU8('<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="text/un.xhtml">Premier</a></li><li><a href="text/deux%20bis.xhtml">Second</a><ol><li><a href="text/deux%20bis.xhtml#s">Section</a></li></ol></li></ol></nav></body></html>'),
      'OEBPS/text/un.xhtml': strToU8('<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title><style>p{color:red}</style></head><body><h1>Chapitre 1</h1><p>Un mot<sup><a href="#n1">1</a></sup> suivi d’un&#160;autre.</p><script>alert(1)</script></body></html>'),
      'OEBPS/text/deux bis.xhtml': strToU8('<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>Chapitre 2</h1><p>Début.</p><h2 id="s">Une section</h2><blockquote><p>Une citation.</p></blockquote><ul><li>un point</li></ul><table><tr><td>a</td><td>b</td></tr></table></body></html>'),
      ...Object.fromEntries(Object.entries(extra).map(([name, text]) => [name, strToU8(text)])),
    });

  test('EPUB: order, contents, notes and no script', async () => {
    const book = await parseEpub(epub(), 'fichier', context);
    expect(book).toMatchObject({ title: 'Le livre', author: 'Anne Exemple', format: 'epub' });
    expect(book.blocks.map((block) => [block.kind, block.text])).toEqual([
      ['heading', 'Chapitre 1'], ['text', 'Un mot suivi d’un\u00A0autre.'], ['heading', 'Chapitre 2'], ['text', 'Début.'],
      ['heading', 'Une section'], ['quote', 'Une citation.'], ['item', 'un point'], ['table', 'a | b'],
    ]);
    expect(book.toc).toEqual([
      { title: 'Premier', level: 1, block: 0 }, { title: 'Second', level: 1, block: 2 }, { title: 'Section', level: 2, block: 4 },
    ]);
    expect(book.report.noteCalls).toBe(1);
  });

  test('EPUB: the page of contents fills the contents panel, it is not read as a chapter', async () => {
    const files = unzipSync(epub());
    const opf = strFromU8(files['OEBPS/book.opf']!).replace('<spine>', '<spine><itemref idref="nav"/>');
    const book = await parseEpub(epub({ 'OEBPS/book.opf': opf }), 'x', context);
    expect(book.blocks[0]!.text).toBe('Chapitre 1');
    expect(book.toc.map((entry) => entry.title)).toEqual(['Premier', 'Second', 'Section']);
  });

  test('EPUB: says when a shop has locked the book', async () => {
    const locked = epub({ 'META-INF/rights.xml': '<rights/>' });
    await expect(parseEpub(locked, 'x', context)).rejects.toMatchObject({ code: 'protected' });
  });

  test('FB2: nested sections, poems and notes', () => {
    const book = parseFb2(
      strToU8(`<?xml version="1.0" encoding="utf-8"?><FictionBook xmlns:l="http://www.w3.org/1999/xlink"><description><title-info><author><first-name>Анна</first-name><last-name>Пример</last-name></author><book-title>Книга</book-title></title-info></description>
        <body><section><title><p>Глава</p><p>первая</p></title><p>Текст<a l:href="#n" type="note">[1]</a> главы.</p><poem><stanza><v>Строка один</v><v>Строка два</v></stanza></poem></section></body></FictionBook>`),
      'файл',
    );
    expect(book).toMatchObject({ title: 'Книга', author: 'Анна Пример' });
    expect(book.blocks.map((block) => [block.kind, block.text])).toEqual([
      ['heading', 'Глава первая'], ['text', 'Текст главы.'], ['verse', 'Строка один\nСтрока два'],
    ]);
  });

  test('Word and LibreOffice: titles, lists and tables', async () => {
    const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const docx = await openArchive(zipSync({
      'word/styles.xml': strToU8(`<w:styles ${w}><w:style w:styleId="Titre1"><w:name w:val="heading 1"/></w:style></w:styles>`),
      'word/document.xml': strToU8(`<w:document ${w}><w:body><w:p><w:pPr><w:pStyle w:val="Titre1"/></w:pPr><w:r><w:t>Chapitre</w:t></w:r></w:p>
        <w:p><w:r><w:t xml:space="preserve">Du </w:t></w:r><w:r><w:t>texte.</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>a</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>b</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`),
    }));
    expect(parseDocx(docx, 'x').blocks.map((block) => [block.kind, block.text])).toEqual([['heading', 'Chapitre'], ['text', 'Du texte.'], ['table', 'a | b']]);

    const odt = await openArchive(zipSync({
      'content.xml': strToU8('<o:document-content xmlns:o="o" xmlns:t="t"><o:body><o:text><t:h t:outline-level="2">Titre</t:h><t:p>Du texte<t:note>caché</t:note>.</t:p></o:text></o:body></o:document-content>'),
    }));
    expect(parseOdt(odt, 'x').blocks.map((block) => [block.kind, block.text])).toEqual([['heading', 'Titre'], ['text', 'Du texte.']]);
  });
});
