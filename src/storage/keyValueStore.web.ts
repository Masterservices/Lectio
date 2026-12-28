/** The web target is for interface checks only; it avoids shipping SQLite as WebAssembly. */
export const keyValueStore = {
  get: (key: string): string | null => localStorage.getItem(key),
  set: (key: string, value: string): void => localStorage.setItem(key, value),
};
