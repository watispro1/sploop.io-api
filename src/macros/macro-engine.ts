import type { EventBus } from "../core/events.js";
import type { GameActions } from "../ws/actions.js";

export type MacroConcurrency = "ignore" | "restart" | "queue";

export interface MacroOptions {
  cooldownMs?: number;
  concurrency?: MacroConcurrency;
}

export interface MacroRunContext {
  signal: AbortSignal;
  actions: GameActions;
  data?: unknown;
}

type MacroStep = (ctx: MacroRunContext) => Promise<void> | void;

function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export class MacroBuilder {
  private readonly steps: MacroStep[] = [];

  action(fn: (ctx: MacroRunContext) => Promise<void> | void): this {
    this.steps.push(fn);
    return this;
  }

  delay(ms: number): this {
    this.steps.push((ctx) => abortableDelay(ms, ctx.signal));
    return this;
  }

  repeat(count: number, fn: (builder: MacroBuilder, index: number) => void): this {
    for (let i = 0; i < count; i++) {
      const sub = new MacroBuilder();
      fn(sub, i);
      this.steps.push(...sub.build());
    }
    return this;
  }

  waitUntil(predicate: () => boolean, timeoutMs = 5000, pollMs = 15): this {
    this.steps.push(async (ctx) => {
      const deadline = Date.now() + timeoutMs;
      while (!ctx.signal.aborted && !predicate() && Date.now() < deadline) {
        await abortableDelay(pollMs, ctx.signal);
      }
    });
    return this;
  }

  selectItem(itemId: number): this {
    return this.action((ctx) => {
      ctx.actions.selectItem(itemId);
    });
  }

  equipHat(hatId: number): this {
    return this.action((ctx) => {
      ctx.actions.equipHat(hatId);
    });
  }

  attack(angle?: number): this {
    return this.action((ctx) => {
      ctx.actions.attack(angle);
    });
  }

  stopAttack(): this {
    return this.action((ctx) => {
      ctx.actions.stopAttack();
    });
  }

  place(itemId: number, angle?: number): this {
    return this.action((ctx) => {
      ctx.actions.placeItem(itemId, angle);
    });
  }

  aim(angle: number): this {
    return this.action((ctx) => {
      ctx.actions.aim(angle);
    });
  }

  chat(message: string): this {
    return this.action((ctx) => {
      ctx.actions.sendChat(message);
    });
  }

  build(): MacroStep[] {
    return [...this.steps];
  }
}

interface MacroEntry {
  name: string;
  steps: MacroStep[];
  cooldownMs: number;
  concurrency: MacroConcurrency;
  lastRunAt: number;
  controller: AbortController | null;
  queue: Promise<void>;
  generation: number;
}

export interface MacroEngineOptions {
  events: EventBus<Record<string, unknown>>;
  actions: GameActions;
}

export class MacroEngine {
  private readonly events: EventBus<Record<string, unknown>>;
  private readonly actions: GameActions;
  private readonly macros = new Map<string, MacroEntry>();

  constructor(options: MacroEngineOptions) {
    this.events = options.events;
    this.actions = options.actions;
  }

  define(name: string, buildFn: (builder: MacroBuilder) => void, options: MacroOptions = {}): void {
    const builder = new MacroBuilder();
    buildFn(builder);
    this.macros.set(name, {
      name,
      steps: builder.build(),
      cooldownMs: options.cooldownMs ?? 0,
      concurrency: options.concurrency ?? "ignore",
      lastRunAt: 0,
      controller: null,
      queue: Promise.resolve(),
      generation: 0,
    });
  }

  undefine(name: string): void {
    this.cancel(name);
    this.macros.delete(name);
  }

  async run(name: string, data?: unknown): Promise<void> {
    const entry = this.macros.get(name);
    if (!entry) throw new Error(`Macro "${name}" is not defined`);

    const now = Date.now();
    if (entry.cooldownMs > 0 && now - entry.lastRunAt < entry.cooldownMs) {
      return;
    }

    if (entry.concurrency === "queue") {
      const gen = entry.generation;
      const chained = entry.queue.then(() => {
        if (entry.generation !== gen) return;
        return this.execute(entry, data);
      });
      entry.queue = chained.catch(() => {});
      return chained;
    }

    if (entry.controller) {
      if (entry.concurrency === "ignore") return;
      if (entry.concurrency === "restart") {
        entry.controller.abort();
        entry.controller = null;
      }
    }

    return this.execute(entry, data);
  }

  cancel(name: string): void {
    const entry = this.macros.get(name);
    if (!entry) return;
    entry.generation++;
    if (!entry.controller) return;
    entry.controller.abort();
    entry.controller = null;
    this.events.emit("macro:cancel", { name });
  }

  cancelAll(): void {
    for (const name of this.macros.keys()) {
      this.cancel(name);
    }
  }

  isRunning(name: string): boolean {
    return Boolean(this.macros.get(name)?.controller);
  }

  listMacros(): string[] {
    return Array.from(this.macros.keys());
  }

  private async execute(entry: MacroEntry, data?: unknown): Promise<void> {
    const controller = new AbortController();
    entry.controller = controller;
    entry.lastRunAt = Date.now();
    this.events.emit("macro:start", { name: entry.name });

    const ctx: MacroRunContext = {
      signal: controller.signal,
      actions: this.actions,
      data,
    };

    try {
      for (const step of entry.steps) {
        if (controller.signal.aborted) break;
        await step(ctx);
      }
    } finally {
      if (entry.controller === controller) {
        entry.controller = null;
      }
      this.events.emit("macro:end", { name: entry.name, aborted: controller.signal.aborted });
    }
  }
}
