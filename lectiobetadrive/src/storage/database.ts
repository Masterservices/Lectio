/**
 * Everything Lectio keeps stays in this browser. When the browser refuses to keep anything
 * (private window, embedded page), the same calls work in memory until the page is closed.
 */
export type StoreName = 'books' | 'contents' | 'files' | 'covers' | 'sessions';
export const storeNames: StoreName[] = ['books', 'contents', 'files', 'covers', 'sessions'];

const memory = new Map<StoreName, Map<string, unknown>>(storeNames.map((name) => [name, new Map()]));

let opening: Promise<IDBDatabase | null> | undefined;

function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open('lectiobetadrive', 1);
      request.onupgradeneeded = () => {
        for (const name of storeNames) request.result.createObjectStore(name);
      };
      request.onsuccess = () => {
        // Lets another tab with a newer version upgrade the database.
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

async function run<T>(
  name: StoreName,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await open();
  if (!database) throw new Error('No database');
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(name, mode);
    const request = work(transaction.objectStore(name));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error ?? new Error('Aborted'));
    transaction.onerror = () => reject(transaction.error ?? new Error('Failed'));
  });
}

/** True when books will still be there at the next visit. */
export async function isLasting(): Promise<boolean> {
  return (await open()) !== null;
}

/** Asks the browser not to clear the books by itself when the device runs short of space. */
export async function askToKeep(): Promise<void> {
  if (!('storage' in navigator) || !('persist' in navigator.storage)) return;
  try {
    await navigator.storage.persist();
  } catch {
    // Refused: the books stay as long as the browser can keep them.
  }
}

export async function read<T>(name: StoreName, key: string): Promise<T | undefined> {
  const kept = memory.get(name)!.get(key);
  if (kept !== undefined) return kept as T;
  if (!(await open())) return undefined;
  return run(name, 'readonly', (store) => store.get(key) as IDBRequest<T | undefined>);
}

/** Every key that starts with `prefix`. */
const under = (prefix: string) => IDBKeyRange.bound(prefix, `${prefix}\uffff`);

/** Values whose key starts with `prefix`. */
export async function readUnder<T>(name: StoreName, prefix: string): Promise<T[]> {
  const kept = [...memory.get(name)!].flatMap(([key, value]) => (key.startsWith(prefix) ? [value as T] : []));
  if (!(await open())) return kept;
  return [...(await run(name, 'readonly', (store) => store.getAll(under(prefix)) as IDBRequest<T[]>)), ...kept];
}

export async function removeUnder(name: StoreName, prefix: string): Promise<void> {
  const kept = memory.get(name)!;
  for (const key of [...kept.keys()]) if (key.startsWith(prefix)) kept.delete(key);
  if (await open()) await run(name, 'readwrite', (store) => store.delete(under(prefix)));
}

export async function readAll<T>(name: StoreName): Promise<T[]> {
  const kept = [...memory.get(name)!.values()] as T[];
  if (!(await open())) return kept;
  return [...(await run(name, 'readonly', (store) => store.getAll() as IDBRequest<T[]>)), ...kept];
}

/** Saves a value. Returns false when it could only be kept in memory, for example on a full disk. */
export async function write(name: StoreName, key: string, value: unknown): Promise<boolean> {
  if (await open()) {
    try {
      await run(name, 'readwrite', (store) => store.put(value, key));
      memory.get(name)!.delete(key);
      return true;
    } catch {
      // Full or refused: keep it for this visit at least.
    }
  }
  memory.get(name)!.set(key, value);
  return false;
}

export async function remove(name: StoreName, key: string): Promise<void> {
  memory.get(name)!.delete(key);
  if (await open()) await run(name, 'readwrite', (store) => store.delete(key));
}

export async function clearAll(): Promise<void> {
  for (const name of storeNames) {
    memory.get(name)!.clear();
    if (await open()) await run(name, 'readwrite', (store) => store.clear());
  }
}
