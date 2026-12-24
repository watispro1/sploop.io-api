import type { ModContext, ModDefinition } from "./mods.js";
import type { KeybindConfig } from "../macros/keybinds.js";
import type { MacroBuilder, MacroOptions } from "../macros/macro-engine.js";
import type { HudWidgetId } from "../ui/hud.js";
import type { MenuControl } from "../ui/menu.js";
import type { CommandDefinition } from "../bot/commands.js";

export interface ModBuilderHost {
  mods: { register<S extends Record<string, unknown>>(def: ModDefinition<S>): void; unregister(id: string): void };
  keybinds: { register(cfg: KeybindConfig): void; unregister(id: string): void };
  macros: { define(name: string, fn: (b: MacroBuilder) => void, opts?: MacroOptions): void; undefine(name: string): void };
  hud: { enableWidget(id: HudWidgetId): void; disableWidget(id: HudWidgetId): void };
  menu: { addSection(sec: { id: string; title: string; controls: MenuControl[] }): void };
  commands: { register(def: CommandDefinition): void; unregister(name: string): void };
}

/**
 * Fluent builder that lets beginners and AI assistants wire settings, keybinds,
 * macros, HUD widgets, chat commands, and lifecycle hooks into a single clean mod.
 *
 * @example
 * ```ts
 * api.createMod("quick-pack", "Quick Pack", "1.0.0")
 *   .description("Quick spike + FPS HUD")
 *   .withHud("fps", "ping")
 *   .withMacro("spike", (b) => b.place(14).delay(40).selectItem(3))
 *   .withKeybind("spike-key", "KeyV", () => void api.macros.run("spike"))
 *   .register();
 * ```
 */
export class ModBuilder<S extends Record<string, unknown> = Record<string, unknown>> {
  private readonly host: ModBuilderHost;
  private readonly id: string;
  private readonly name: string;
  private readonly version: string;
  private desc?: string;
  private enabledByDefault = true;
  private readonly defaultSettings: Record<string, unknown> = {};
  private readonly menuControls: MenuControl[] = [];
  private readonly keybinds: KeybindConfig[] = [];
  private readonly macros: Array<{ name: string; fn: (b: MacroBuilder) => void; options?: MacroOptions }> = [];
  private readonly hudWidgets: HudWidgetId[] = [];
  private readonly commands: CommandDefinition[] = [];
  private initCb?: (ctx: ModContext<S>) => void;
  private enableCb?: (ctx: ModContext<S>) => void;
  private disableCb?: (ctx: ModContext<S>) => void;
  private tickCb?: (dt: number, ctx: ModContext<S>) => void;
  private renderCb?: (dt: number, ctx: ModContext<S>) => void;
  private destroyCb?: (ctx: ModContext<S>) => void;

  constructor(host: ModBuilderHost, id: string, name: string, version = "1.0.0") {
    this.host = host;
    this.id = id;
    this.name = name;
    this.version = version;
  }

  description(text: string): this {
    this.desc = text;
    return this;
  }

  startDisabled(): this {
    this.enabledByDefault = false;
    return this;
  }

  withSetting<K extends string, V>(key: K, defaultValue: V, menuControl?: MenuControl): this {
    this.defaultSettings[key] = defaultValue;
    if (menuControl) {
      this.menuControls.push(menuControl);
    }
    return this;
  }

  withKeybind(
    id: string,
    combo: string,
    onTrigger: (active?: boolean) => void,
    options: Partial<Omit<KeybindConfig, "id" | "combo" | "onTrigger">> = {},
  ): this {
    this.keybinds.push({ id: `${this.id}:${id}`, combo, onTrigger, ...options });
    return this;
  }

  withMacro(name: string, buildFn: (builder: MacroBuilder) => void, options?: MacroOptions): this {
    this.macros.push({ name, fn: buildFn, options });
    return this;
  }

  withHud(...widgets: HudWidgetId[]): this {
    this.hudWidgets.push(...widgets);
    return this;
  }

  withCommand(def: CommandDefinition): this {
    this.commands.push(def);
    return this;
  }

  onInit(cb: (ctx: ModContext<S>) => void): this {
    this.initCb = cb;
    return this;
  }

  onEnable(cb: (ctx: ModContext<S>) => void): this {
    this.enableCb = cb;
    return this;
  }

  onDisable(cb: (ctx: ModContext<S>) => void): this {
    this.disableCb = cb;
    return this;
  }

  onTick(cb: (dt: number, ctx: ModContext<S>) => void): this {
    this.tickCb = cb;
    return this;
  }

  onRender(cb: (dt: number, ctx: ModContext<S>) => void): this {
    this.renderCb = cb;
    return this;
  }

  onDestroy(cb: (ctx: ModContext<S>) => void): this {
    this.destroyCb = cb;
    return this;
  }

  register(): { id: string; unregister: () => void } {
    if (this.menuControls.length > 0) {
      this.host.menu.addSection({
        id: this.id,
        title: this.name,
        controls: [...this.menuControls],
      });
    }

    const definition: ModDefinition<S> = {
      id: this.id,
      name: this.name,
      version: this.version,
      description: this.desc,
      enabledByDefault: this.enabledByDefault,
      defaultSettings: { ...this.defaultSettings } as S,
      onInit: (ctx) => {
        for (const m of this.macros) {
          this.host.macros.define(m.name, m.fn, m.options);
        }
        this.initCb?.(ctx);
      },
      onEnable: (ctx) => {
        for (const kb of this.keybinds) {
          this.host.keybinds.register(kb);
        }
        for (const w of this.hudWidgets) {
          this.host.hud.enableWidget(w);
        }
        for (const cmd of this.commands) {
          this.host.commands.register(cmd);
        }
        this.enableCb?.(ctx);
      },
      onDisable: (ctx) => {
        for (const kb of this.keybinds) {
          this.host.keybinds.unregister(kb.id);
        }
        for (const w of this.hudWidgets) {
          this.host.hud.disableWidget(w);
        }
        for (const cmd of this.commands) {
          this.host.commands.unregister(cmd.name);
        }
        this.disableCb?.(ctx);
      },
      onTick: this.tickCb,
      onRender: this.renderCb,
      onDestroy: (ctx) => {
        for (const m of this.macros) {
          this.host.macros.undefine(m.name);
        }
        this.destroyCb?.(ctx);
      },
    };

    this.host.mods.register(definition);
    return {
      id: this.id,
      unregister: () => this.host.mods.unregister(this.id),
    };
  }
}
