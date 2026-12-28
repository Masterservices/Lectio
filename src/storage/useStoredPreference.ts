import { useCallback, useState } from 'react';

import { keyValueStore } from './keyValueStore';

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const stored = keyValueStore.get(key);
    // A stored value may come from an app version that supported other options.
    return allowed.find((option) => option === stored) ?? fallback;
  } catch (error) {
    console.warn(`Could not read the "${key}" preference`, error);
    return fallback;
  }
}

/** If storage fails, the choice still applies until the app closes. */
export function useStoredPreference<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): [T, (value: T) => void] {
  const [value, setValue] = useState(() => read(key, allowed, fallback));
  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        keyValueStore.set(key, next);
      } catch (error) {
        console.warn(`Could not save the "${key}" preference`, error);
      }
    },
    [key],
  );
  return [value, update];
}
