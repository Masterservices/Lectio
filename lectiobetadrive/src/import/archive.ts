import { strFromU8, unzip, type Unzipped } from 'fflate';

import { ImportError } from './types';

/**
 * Opens a zip file: EPUB, Word and compressed FB2 books are all archives. `keep` limits what is
 * unpacked, so that the pictures of a book do not fill the memory.
 */
export function openArchive(
  bytes: Uint8Array,
  keep: (name: string) => boolean = () => true,
): Promise<Archive> {
  return new Promise((resolve, reject) => {
    let total = 0;
    unzip(
      bytes,
      {
        // Refuses archives that would fill the memory once open.
        filter: (file) => {
          if (!keep(file.name)) return false;
          total += file.originalSize;
          return total < 400_000_000;
        },
      },
      (error, files) => (error ? reject(new ImportError('invalid', error)) : resolve(new Archive(files))),
    );
  });
}

export class Archive {
  readonly files: Unzipped;
  private readonly lower: Map<string, string>;

  constructor(files: Unzipped) {
    this.files = files;
    this.lower = new Map(Object.keys(files).map((name) => [name.toLowerCase(), name]));
  }

  bytes(path: string): Uint8Array | undefined {
    return this.files[path] ?? this.files[this.lower.get(path.toLowerCase()) ?? ''];
  }

  text(path: string): string | undefined {
    const bytes = this.bytes(path);
    return bytes && strFromU8(bytes);
  }

  xml(path: string): Document | undefined {
    const text = this.text(path);
    return text === undefined ? undefined : parseXml(text);
  }
}

export function parseXml(text: string): Document {
  return new DOMParser().parseFromString(text.replace(/^\uFEFF/, ''), 'application/xml');
}

/** Elements by local name, whatever their namespace prefix. */
export function all(root: Document | Element, name: string): Element[] {
  return [...root.getElementsByTagName('*')].filter((element) => element.localName === name);
}

export function first(root: Document | Element, name: string): Element | undefined {
  return all(root, name)[0];
}

/** The value of an attribute by local name, whatever its namespace prefix. */
export function attributeOf(element: Element | undefined, name: string): string | undefined {
  return element && [...element.attributes].find((a) => a.name.split(':').pop() === name)?.value;
}
