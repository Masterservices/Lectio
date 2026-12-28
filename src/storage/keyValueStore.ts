import Storage from 'expo-sqlite/kv-store';

/** Synchronous, so preferences are known before the first screen is drawn. */
export const keyValueStore = {
  get: (key: string): string | null => Storage.getItemSync(key),
  set: (key: string, value: string): void => Storage.setItemSync(key, value),
};
