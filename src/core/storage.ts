export type StorageChangeListener<T = unknown> = (value: T, key: string) => void;

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

class MemoryStorageBackend implements StorageBackend {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
}

function resolveDefaultBackend(): StorageBackend {
  try {
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
      const probe = "__sploop_api_probe__";
      globalThis.localStorage.setItem(probe, "1");
      globalThis.localStorage.removeItem(probe);
      return globalThis.localStorage;
    }
  } catch {
    // Fallback to memory storage in private mode / restricted environments.
  }
  return new MemoryStorageBackend();
}

export class StorageManager {
  private readonly prefix: string;
  private readonly backend: StorageBackend;
  private readonly listeners = new Map<string, Set<StorageChangeListener<unknown>>>();

  constructor(namespace = "sploop-api", backend?: StorageBackend) {
    this.prefix = `${namespace}:`;
    this.backend = backend ?? resolveDefaultBackend();
  }

  private fullKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  get<T>(key: string, fallback: T): T {
    const raw = this.backend.getItem(this.fullKey(key));
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  set<T>(key: string, value: T): void {
    this.backend.setItem(this.fullKey(key), JSON.stringify(value));
    const set = this.listeners.get(key);
    if (set) {
      for (const cb of [...set]) {
        cb(value, key);
      }
    }
  }

  remove(key: string): void {
    this.backend.removeItem(this.fullKey(key));
  }

  keys(): string[] {
    const result: string[] = [];
    for (let i = 0; i < this.backend.length; i++) {
      const k = this.backend.key(i);
      if (k && k.startsWith(this.prefix)) {
        result.push(k.slice(this.prefix.length));
      }
    }
    return result;
  }

  reset(): void {
    for (const k of this.keys()) {
      this.backend.removeItem(this.fullKey(k));
    }
  }

  onChange<T>(key: string, listener: StorageChangeListener<T>): () => void {
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    const wrapped = listener as StorageChangeListener<unknown>;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
      if (set && set.size === 0) {
        this.listeners.delete(key);
      }
    };
  }

  exportJSON(): string {
    const data: Record<string, unknown> = {};
    for (const k of this.keys()) {
      const raw = this.backend.getItem(this.fullKey(k));
      if (raw !== null) {
        try {
          data[k] = JSON.parse(raw);
        } catch {
          data[k] = raw;
        }
      }
    }
    return JSON.stringify(data, null, 2);
  }

  importJSON(json: string): void {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid storage JSON snapshot");
    }
    for (const [k, v] of Object.entries(parsed)) {
      this.set(k, v);
    }
  }
}
