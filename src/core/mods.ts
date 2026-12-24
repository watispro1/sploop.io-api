import type { EventBus } from "./events.js";
import type { StorageManager } from "./storage.js";

export interface ModSettingsAccessor<S extends Record<string, unknown> = Record<string, unknown>> {
  get<K extends keyof S>(key: K): S[K];
  set<K extends keyof S>(key: K, value: S[K]): void;
  getAll(): S;
  reset(): void;
}

export interface ModContext<S extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  events: EventBus<Record<string, unknown>>;
  settings: ModSettingsAccessor<S>;
}

export interface ModDefinition<S extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  name: string;
  version: string;
  description?: string;
  enabledByDefault?: boolean;
  defaultSettings?: S;
  onInit?(ctx: ModContext<S>): void;
  onEnable?(ctx: ModContext<S>): void;
  onDisable?(ctx: ModContext<S>): void;
  onTick?(dt: number, ctx: ModContext<S>): void;
  onRender?(dt: number, ctx: ModContext<S>): void;
  onDestroy?(ctx: ModContext<S>): void;
}

interface RegisteredMod {
  definition: ModDefinition<Record<string, unknown>>;
  context: ModContext<Record<string, unknown>>;
  enabled: boolean;
}

export interface ModManagerOptions {
  events: EventBus<Record<string, unknown>>;
  storage: StorageManager;
}

export class ModManager {
  private readonly events: EventBus<Record<string, unknown>>;
  private readonly storage: StorageManager;
  private readonly mods = new Map<string, RegisteredMod>();

  constructor(options: ModManagerOptions) {
    this.events = options.events;
    this.storage = options.storage;
  }

  register<S extends Record<string, unknown> = Record<string, unknown>>(
    definition: ModDefinition<S>,
  ): void {
    if (this.mods.has(definition.id)) {
      throw new Error(`Mod "${definition.id}" is already registered`);
    }

    const defaults = (definition.defaultSettings ?? {}) as S;
    const prefix = `mod:${definition.id}:`;
    const settings: ModSettingsAccessor<S> = {
      get: <K extends keyof S>(key: K): S[K] =>
        this.storage.get<S[K]>(`${prefix}${String(key)}`, defaults[key]),
      set: <K extends keyof S>(key: K, value: S[K]): void => {
        this.storage.set(`${prefix}${String(key)}`, value);
      },
      getAll: (): S => {
        const result = { ...defaults };
        for (const key of Object.keys(defaults) as Array<keyof S>) {
          result[key] = this.storage.get<S[typeof key]>(`${prefix}${String(key)}`, defaults[key]);
        }
        return result;
      },
      reset: (): void => {
        for (const key of Object.keys(defaults)) {
          this.storage.remove(`${prefix}${key}`);
        }
      },
    };

    const context: ModContext<S> = {
      id: definition.id,
      events: this.events,
      settings,
    };

    const entry: RegisteredMod = {
      definition: definition as unknown as ModDefinition<Record<string, unknown>>,
      context: context as unknown as ModContext<Record<string, unknown>>,
      enabled: false,
    };

    this.mods.set(definition.id, entry);
    this.safeCall(entry, "onInit", () => entry.definition.onInit?.(entry.context));
    this.events.emit("mod:registered", { id: definition.id });

    if (definition.enabledByDefault !== false) {
      this.enable(definition.id);
    }
  }

  unregister(id: string): void {
    const entry = this.mods.get(id);
    if (!entry) return;
    if (entry.enabled) {
      this.disable(id);
    }
    this.safeCall(entry, "onDestroy", () => entry.definition.onDestroy?.(entry.context));
    this.mods.delete(id);
    this.events.emit("mod:unregistered", { id });
  }

  enable(id: string): void {
    const entry = this.mods.get(id);
    if (!entry || entry.enabled) return;
    entry.enabled = true;
    this.safeCall(entry, "onEnable", () => entry.definition.onEnable?.(entry.context));
    this.events.emit("mod:enabled", { id });
  }

  disable(id: string): void {
    const entry = this.mods.get(id);
    if (!entry || !entry.enabled) return;
    entry.enabled = false;
    this.safeCall(entry, "onDisable", () => entry.definition.onDisable?.(entry.context));
    this.events.emit("mod:disabled", { id });
  }

  isEnabled(id: string): boolean {
    return this.mods.get(id)?.enabled ?? false;
  }

  getMod(id: string): ModDefinition<Record<string, unknown>> | undefined {
    return this.mods.get(id)?.definition;
  }

  listMods(): Array<{ id: string; name: string; version: string; description?: string; enabled: boolean }> {
    return Array.from(this.mods.values()).map(({ definition, enabled }) => ({
      id: definition.id,
      name: definition.name,
      version: definition.version,
      description: definition.description,
      enabled,
    }));
  }

  tick(dt: number): void {
    for (const entry of this.mods.values()) {
      if (!entry.enabled || !entry.definition.onTick) continue;
      this.safeCall(entry, "onTick", () => entry.definition.onTick?.(dt, entry.context));
    }
  }

  render(dt: number): void {
    for (const entry of this.mods.values()) {
      if (!entry.enabled || !entry.definition.onRender) continue;
      this.safeCall(entry, "onRender", () => entry.definition.onRender?.(dt, entry.context));
    }
  }

  destroyAll(): void {
    for (const id of [...this.mods.keys()]) {
      this.unregister(id);
    }
  }

  private safeCall(entry: RegisteredMod, hook: string, fn: () => void): void {
    try {
      fn();
    } catch (error) {
      this.events.emit("mod:error", { id: entry.definition.id, hook, error });
    }
  }
}
