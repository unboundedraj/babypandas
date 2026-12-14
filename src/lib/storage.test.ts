import { describe, expect, it, vi } from "vitest";
import { createLocalStore, type StorageLike } from "./storage";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const numberStore = (storage: () => StorageLike | null) =>
  createLocalStore<number>({
    key: "n",
    defaultValue: 0,
    parse: (v) => (typeof v === "number" ? v : undefined),
    storage,
  });

describe("createLocalStore", () => {
  it("returns the default when nothing is stored", () => {
    expect(numberStore(() => memoryStorage()).get()).toBe(0);
  });

  it("writes JSON and reads it back", () => {
    const s = memoryStorage();
    const store = numberStore(() => s);
    store.set(5);
    expect(s.data.get("n")).toBe("5");
    expect(store.get()).toBe(5);
    store.set((prev) => prev + 1);
    expect(store.get()).toBe(6);
  });

  it("falls back to the default for corrupt or invalid data", () => {
    expect(numberStore(() => memoryStorage({ n: "{not json" })).get()).toBe(0);
    expect(numberStore(() => memoryStorage({ n: '"text"' })).get()).toBe(0);
  });

  it("returns a stable reference while the stored value is unchanged", () => {
    const s = memoryStorage({ list: '["a"]' });
    const store = createLocalStore<string[]>({ key: "list", defaultValue: [], parse: (v) => v as string[], storage: () => s });
    expect(store.get()).toBe(store.get());
  });

  it("notifies subscribers on set and reset, and stops after unsubscribe", () => {
    const store = numberStore(() => memoryStorage());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.set(1);
    store.reset();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.get()).toBe(0);
    unsubscribe();
    store.set(2);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("keeps working in memory when storage is missing or throws", () => {
    const none = numberStore(() => null);
    none.set(3);
    expect(none.get()).toBe(3);

    const broken: StorageLike = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("full"); },
      removeItem: () => { throw new Error("blocked"); },
    };
    const store = numberStore(() => broken);
    store.set(4);
    expect(store.get()).toBe(4);
  });

  it("uses the default as the server snapshot", () => {
    const store = numberStore(() => memoryStorage({ n: "9" }));
    expect(store.getServerSnapshot()).toBe(0);
  });
});
