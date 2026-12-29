import { useEffect, useId, useState } from 'react';

import type { BookMeta } from '@/app/library';
import { wavePath } from '@/core/wave';
import { read } from '@/storage/database';

/** Cover colours of the mobile application, with a lighter step for the sky. */
const tones = [
  { sky: '#5b45a0', ground: '#33235c', text: '#f6f2ff' },
  { sky: '#a8582f', ground: '#6a3016', text: '#fff4ec' },
  { sky: '#2f7a6c', ground: '#1a453e', text: '#ecf8f4' },
  { sky: '#3b66a6', ground: '#213b62', text: '#eff5ff' },
  { sky: '#efe3cb', ground: '#d8c5a0', text: '#3b301d' },
  { sky: '#8a3f7c', ground: '#55234c', text: '#ffeffb' },
];

const covers = new Map<string, Promise<string | null>>();

function coverUrl(id: string): Promise<string | null> {
  let url = covers.get(id);
  if (!url) {
    url = read<Blob>('covers', id).then((blob) => (blob ? URL.createObjectURL(blob) : null), () => null);
    covers.set(id, url);
  }
  return url;
}

export function forgetCover(id: string) {
  void covers.get(id)?.then((url) => url && URL.revokeObjectURL(url));
  covers.delete(id);
}

/**
 * The cover of the file when it has one. Otherwise Lectio draws the book as a landscape: the
 * waves follow the density of its own text, so no two books look the same.
 */
export function Cover({ book, className = '' }: { book: BookMeta; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!book.hasCover) return;
    let current = true;
    void coverUrl(book.id).then((value) => current && setUrl(value));
    return () => {
      current = false;
    };
  }, [book.id, book.hasCover]);

  return (
    <span className={`cover ${className}`} aria-hidden="true">
      {url ? <img src={url} alt="" loading="lazy" onError={() => setUrl(null)} /> : <WaveCover book={book} />}
    </span>
  );
}

function WaveCover({ book }: { book: BookMeta }) {
  const id = useId();
  const tone = tones[book.tone % tones.length]!;
  const wave = (middle: number, amplitude: number, phase: number) =>
    `${wavePath(book.wave, { width: 200, middle, amplitude, period: 92, phase, floor: 0.35 }, 4)}V300H0Z`;
  const lines = wrapTitle(book.title);
  const size = lines.length > 3 ? 19 : lines.some((line) => line.length > 11) ? 22 : 26;
  const rtl = /[\u0590-\u08FF]/.test(book.title);
  const sun = 38 + (book.wave[8] ?? 0.5) * 30;
  return (
    <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tone.sky} />
          <stop offset="1" stopColor={tone.ground} />
        </linearGradient>
      </defs>
      <rect width="200" height="300" fill={`url(#${id})`} />
      <circle cx={rtl ? sun : 200 - sun} cy="178" r="15" fill="#fb8f14" />
      <path d={wave(206, 15, 0)} fill={tone.ground} fillOpacity="0.45" />
      <path d={wave(230, 17, 1.9)} fill={tone.ground} fillOpacity="0.7" />
      <path d={wave(258, 13, 3.7)} fill={tone.ground} />
      <text x={rtl ? 182 : 18} y={34 + size * 0.4} fill={tone.text} fontSize={size} direction={rtl ? 'rtl' : 'ltr'} className="cover-title">
        {lines.map((line, i) => (
          <tspan key={i} x={rtl ? 182 : 18} dy={i === 0 ? 0 : size * 1.24}>
            {line}
          </tspan>
        ))}
      </text>
      {book.author && (
        <text x="100" y="282" fill={tone.text} fillOpacity="0.85" fontSize="11" textAnchor="middle" className="cover-author">
          {book.author.length > 28 ? `${book.author.slice(0, 27)}…` : book.author}
        </text>
      )}
    </svg>
  );
}

function wrapTitle(title: string): string[] {
  const lines: string[] = [];
  for (const word of title.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + word.length < 14) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word.length > 17 ? `${word.slice(0, 16)}…` : word);
  }
  return lines.length > 5 ? [...lines.slice(0, 4), `${lines[4]}…`] : lines;
}
