export type EventListener<T = unknown> = (payload: T) => void;

export interface CoreEventMap {
  ready: void;
  tick: { dt: number; now: number };
  render: { dt: number; now: number };
  "mod:registered": { id: string };
  "mod:enabled": { id: string };
  "mod:disabled": { id: string };
  "mod:unregistered": { id: string };
  "mod:error": { id: string; hook: string; error: unknown };
  [event: string]: unknown;
}

export class EventBus<T extends Record<string, unknown> = CoreEventMap> {
  private listeners = new Map<keyof T, Set<EventListener<unknown>>>();

  on<K extends keyof T>(event: K, listener: EventListener<T[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const wrapped = listener as EventListener<unknown>;
    set.add(wrapped);
    return () => this.off(event, listener);
  }

  once<K extends keyof T>(event: K, listener: EventListener<T[K]>): () => void {
    const off = this.on(event, (payload) => {
      off();
      listener(payload);
    });
    return off;
  }

  off<K extends keyof T>(event: K, listener: EventListener<T[K]>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(listener as EventListener<unknown>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends keyof T>(event: K, payload: T[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of [...set]) {
      listener(payload);
    }
  }

  listenerCount<K extends keyof T>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  clear(event?: keyof T): void {
    if (event !== undefined) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }
}
