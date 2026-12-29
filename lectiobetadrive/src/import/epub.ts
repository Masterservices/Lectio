import type { TocEntry } from '@/core/types';

import { all, first, openArchive, parseXml, type Archive } from './archive';
import { BookBuilder, normalizeText } from './builder';
import { readHtml } from './dom';
import { emptyReport, ImportError, nextFrame, type ImportContext, type ParsedBook } from './types';

const isText = (name: string) => /\.(opf|ncx|xml|x?html?|xht|svg)$/i.test(name) || !/\.[a-z0-9]+$/i.test(name);

export async function parseEpub(
  bytes: Uint8Array,
  title: string,
  context: ImportContext,
): Promise<ParsedBook> {
  const archive = await openArchive(bytes, isText);
  if (isLocked(archive)) throw new ImportError('protected');
  const opfPath = first(archive.xml('META-INF/container.xml') ?? parseXml('<a/>'), 'rootfile')?.getAttribute('full-path');
  const opf = opfPath ? archive.xml(opfPath) : undefined;
  if (!opfPath || !opf) throw new ImportError('invalid');

  const manifest = new Map(
    all(opf, 'item').map((item) => [
      item.getAttribute('id') ?? '',
      {
        path: resolvePath(opfPath, item.getAttribute('href') ?? ''),
        type: item.getAttribute('media-type') ?? '',
        properties: item.getAttribute('properties') ?? '',
      },
    ]),
  );
  const chapters = all(opf, 'itemref')
    .filter((ref) => ref.getAttribute('linear') !== 'no')
    .map((ref) => manifest.get(ref.getAttribute('idref') ?? ''))
    .filter((item) => item !== undefined);
  if (chapters.length === 0) throw new ImportError('invalid');

  const builder = new BookBuilder();
  const report = emptyReport();
  const anchors = new Map<string, number>();
  const contents = tableOfContents(archive, manifest, opf);
  for (const [index, chapter] of chapters.entries()) {
    if (context.signal.aborted) throw new ImportError('cancelled');
    // The page of contents of the file is the contents panel of Lectio: no need to read it aloud.
    const isContents = contents.length > 1 && /\bnav\b/.test(chapter.properties);
    const source = archive.text(chapter.path);
    if (source !== undefined && !isContents) {
      const start = builder.blocks.length;
      const body = first(parseHtml(source), 'body');
      if (body) {
        for (const [id, block] of readHtml(body, builder, report)) anchors.set(`${chapter.path}#${id}`, block);
      }
      if (builder.blocks.length > start) anchors.set(chapter.path, start);
    }
    context.progress((index + 1) / chapters.length);
    if (index % 6 === 0) await nextFrame();
  }

  const { pages, blocks, toc } = builder.content();
  if (blocks.length === 0) throw new ImportError(report.figures > 0 ? 'scanned' : 'empty');
  const listed = contents.flatMap(({ href, ...entry }): TocEntry[] => {
    const block = anchors.get(href) ?? anchors.get(href.split('#')[0]!);
    return block === undefined ? [] : [{ ...entry, block }];
  });

  return {
    blocks,
    toc: listed.length > 1 ? unique(listed) : toc,
    title: normalizeText(first(opf, 'title')?.textContent ?? '') || title,
    author: all(opf, 'creator').map((e) => normalizeText(e.textContent ?? '')).filter(Boolean).slice(0, 3).join(', ') || undefined,
    format: 'epub',
    pages,
    realPages: false,
    cover: await findCover(bytes, manifest, opf),
    report,
  };
}

/** Books protected by a shop cannot be opened; encrypted fonts alone are harmless. */
function isLocked(archive: Archive): boolean {
  if (archive.bytes('META-INF/rights.xml') || archive.bytes('META-INF/license.lcpl')) return true;
  const encryption = archive.xml('META-INF/encryption.xml');
  if (!encryption) return false;
  return all(encryption, 'CipherReference').some((e) => /\.x?html?$/i.test(e.getAttribute('URI') ?? ''));
}

export function parseHtml(source: string): Document {
  const strict = parseXml(source);
  if (!first(strict, 'parsererror') && first(strict, 'body')) return strict;
  return new DOMParser().parseFromString(source, 'text/html');
}

/** Resolves "../Text/a%20b.xhtml#x" against the file that mentions it. */
export function resolvePath(from: string, href: string): string {
  let target = href;
  try {
    target = decodeURIComponent(href);
  } catch {
    // Keep the address as written.
  }
  const parts = from.split('/').slice(0, -1);
  for (const part of target.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.' && part !== '') parts.push(part);
  }
  return target.startsWith('#') ? from + target : parts.join('/');
}

interface Link {
  title: string;
  level: number;
  href: string;
}

type Manifest = Map<string, { path: string; type: string; properties: string }>;

function tableOfContents(archive: Archive, manifest: Manifest, opf: Document): Link[] {
  const items = [...manifest.values()];
  const nav = items.find((item) => /\bnav\b/.test(item.properties));
  const source = nav && archive.text(nav.path);
  if (nav && source) {
    const navs = all(parseHtml(source), 'nav');
    const list = navs.find((e) => (e.getAttribute('epub:type') ?? '').includes('toc')) ?? navs[0];
    const links = list ? all(list, 'a').map((link): Link => {
      let level = 0;
      for (let e: Element | null = link; e && e !== list; e = e.parentElement) if (e.localName === 'ol') level += 1;
      return {
        title: normalizeText(link.textContent ?? ''),
        level: Math.min(Math.max(level, 1), 3),
        href: resolvePath(nav.path, link.getAttribute('href') ?? ''),
      };
    }) : [];
    if (links.length > 1) return links.filter((link) => link.title);
  }

  const ncxId = first(opf, 'spine')?.getAttribute('toc') ?? '';
  const ncx = manifest.get(ncxId) ?? items.find((item) => item.type === 'application/x-dtbncx+xml');
  const document = ncx && archive.xml(ncx.path);
  if (!ncx || !document) return [];
  return all(document, 'navPoint').map((point) => {
    let level = 0;
    for (let e: Element | null = point; e; e = e.parentElement) if (e.localName === 'navPoint') level += 1;
    return {
      title: normalizeText(first(point, 'text')?.textContent ?? ''),
      level: Math.min(level, 3),
      href: resolvePath(ncx.path, first(point, 'content')?.getAttribute('src') ?? ''),
    };
  }).filter((link) => link.title);
}

function unique(entries: TocEntry[]): TocEntry[] {
  return entries
    .sort((a, b) => a.block - b.block)
    .filter((entry, i, list) => i === 0 || entry.block !== list[i - 1]!.block || entry.level > list[i - 1]!.level);
}

async function findCover(bytes: Uint8Array, manifest: Manifest, opf: Document): Promise<Blob | undefined> {
  const named = all(opf, 'meta').find((e) => e.getAttribute('name') === 'cover')?.getAttribute('content');
  const item =
    [...manifest.values()].find((entry) => /cover-image/.test(entry.properties)) ??
    (named ? manifest.get(named) : undefined) ??
    [...manifest].find(([id, entry]) => /cover/i.test(id) && entry.type.startsWith('image/'))?.[1];
  if (!item?.type.startsWith('image/')) return undefined;
  const archive = await openArchive(bytes, (name) => name.toLowerCase() === item.path.toLowerCase());
  const data = archive.bytes(item.path);
  return data && new Blob([data as BlobPart], { type: item.type });
}
