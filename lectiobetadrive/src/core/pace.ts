/** A silence longer than this is a pause, not slow reading. */
const PAUSE = 2500;
/** The pace is the one of the last seconds. */
const WINDOW = 9000;

/** Speed of a finger, measured on the last lines. Null until there is enough to measure. */
export class Pace {
  private seen: { at: number; words: number }[] = [];

  add(at: number, words: number): number | null {
    const { seen } = this;
    const last = seen[seen.length - 1];
    if (last && at - last.at > PAUSE) seen.length = 0;
    seen.push({ at, words });
    while (at - seen[0]!.at > WINDOW) seen.shift();
    const time = at - seen[0]!.at;
    const read = words - seen[0]!.words;
    return time < 2500 || read < 10 ? null : (read * 60000) / time;
  }
}
