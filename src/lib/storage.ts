/**
 * Small typed wrapper around localStorage that works with React's
 * useSyncExternalStore. Values are JSON, validated on read, and fall back to
 * an in-memory copy when storage is unavailable (private mode, quota, SSR).
 */

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LocalStore<T> {
  readonly key: string;
  /** Current value. Returns the same reference until the stored value changes. */
  get(): T;
  set(next: T | ((prev: T) => T)): void;
  reset(): void;
  subscribe(listener: () => void): () => void;
  /** Value used during server rendering and hydration. */
  getServerSnapshot(): T;
}

export interface LocalStoreOptions<T> {
  key: string;
  defaultValue: T;
  /** Turn parsed JSON into a valid value, or return undefined to use the default. */
  parse: (raw: unknown) => T | undefined;
  /** Storage to use; defaults to window.localStorage when it exists. */
  storage?: () => StorageLike | null;
}

export const STORAGE_PREFIX = "babypandas:";

function browserStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function createLocalStore<T>({
  key,
  defaultValue,
  parse,
  storage = browserStorage,
}: LocalStoreOptions<T>): LocalStore<T> {
  const listeners = new Set<() => void>();
  let memoryRaw: string | null = null;
  let cachedRaw: string | null | undefined;
  let cachedValue: T = defaultValue;

  function readRaw(): string | null {
    const s = storage();
    if (!s) return memoryRaw;
    try {
      return s.getItem(key);
    } catch {
      return memoryRaw;
    }
  }

  function writeRaw(raw: string | null) {
    memoryRaw = raw;
    const s = storage();
    if (!s) return;
    try {
      if (raw === null) s.removeItem(key);
      else s.setItem(key, raw);
    } catch {
      // Storage full or blocked: the in-memory copy keeps the app working.
    }
  }

  function decode(raw: string | null): T {
    if (raw === null) return defaultValue;
    try {
      const value = parse(JSON.parse(raw));
      return value === undefined ? defaultValue : value;
    } catch {
      return defaultValue;
    }
  }

  function get(): T {
    const raw = readRaw();
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedValue = decode(raw);
    }
    return cachedValue;
  }

  function emit() {
    for (const listener of listeners) listener();
  }

  function onStorage(event: StorageEvent) {
    if (event.key === key || event.key === null) emit();
  }

  return {
    key,
    get,
    getServerSnapshot: () => defaultValue,
    set(next) {
      const value = typeof next === "function" ? (next as (prev: T) => T)(get()) : next;
      writeRaw(JSON.stringify(value));
      emit();
    },
    reset() {
      writeRaw(null);
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1 && typeof window !== "undefined") {
        window.addEventListener("storage", onStorage);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== "undefined") {
          window.removeEventListener("storage", onStorage);
        }
      };
    },
  };
}
