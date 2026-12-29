/** Decodes a text file whose encoding is not declared: old Russian or Arabic books are common. */
export function decodeText(bytes: Uint8Array, declared?: string): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (declared) {
    try {
      return new TextDecoder(declared).decode(bytes);
    } catch {
      // Unknown name: guess below.
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Not UTF-8.
  }
  const guesses = ['windows-1252', 'windows-1251', 'windows-1256', 'koi8-r'].map((encoding) => {
    const text = new TextDecoder(encoding).decode(bytes);
    return { text, score: plausibility(text.slice(0, 20000), encoding) };
  });
  return guesses.sort((a, b) => b.score - a.score)[0]!.text;
}

function plausibility(text: string, encoding: string): number {
  const count = (pattern: RegExp) => text.match(pattern)?.length ?? 0;
  const total = Math.max(text.length, 1);
  if (encoding === 'windows-1251' || encoding === 'koi8-r') {
    // Words in normal case, made of common Russian letters.
    return (count(/[а-яё]/g) + count(/[оеаинтсрвл]/g) - count(/[а-яё][А-ЯЁ]/g) * 4) / total;
  }
  if (encoding === 'windows-1256') {
    return (count(/[\u0621-\u064A]/g) + count(/ال/g) * 4 - count(/[a-zàâéèêëîïôûùç][\u0621-\u064A]/gi) * 4) / total;
  }
  return (count(/[a-z]/gi) * 0.9 + count(/[a-z][àâäéèêëîïôöûüùçœßñ]/gi) * 4 - count(/[À-ÿ]{3,}/g) * 6) / total;
}
