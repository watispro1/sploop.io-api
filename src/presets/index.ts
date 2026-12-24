import type { EventBus } from "../core/events.js";
import type { GameData } from "../data/catalog.js";
import type { WorldState } from "../ws/world-state.js";
import type { GameActions } from "../ws/actions.js";
import type { KeybindManager } from "../macros/keybinds.js";
import type { MacroEngine } from "../macros/macro-engine.js";
import type { CanvasHook } from "../ui/canvas-hook.js";
import type { HudManager, HudTheme, HudWidgetId } from "../ui/hud.js";
import type { MenuBuilder } from "../ui/menu.js";
import type { SoundManager } from "../ui/sound.js";
import type { TargetSelector } from "../bot/target-selector.js";
import type { CommandRouter } from "../bot/commands.js";
import { StateMachine } from "../bot/state-machine.js";
import { Vec2 } from "../bot/math.js";

export interface PresetHandle {
  enable(): void;
  disable(): void;
  isEnabled(): boolean;
  destroy(): void;
}

export interface AutoHealOptions {
  /** Health threshold below which healing triggers (default: 75). */
  threshold?: number;
  /** Food item name from GameData (default: "Apple"). */
  itemName?: string;
  /** Minimum delay between heals in ms (default: 120). */
  cooldownMs?: number;
  /** Play a low-health alert sound when healing (default: false). */
  soundAlert?: boolean;
}

export interface QuickPlaceOptions {
  /** Keybind combo, e.g. "KeyV" or "Shift+KeyF". */
  key: string;
  /** Placeable item name from GameData, e.g. "Spike", "Trap", "Boost Pad". */
  itemName: string;
  /** Optional weapon name to switch back to after placing, e.g. "Katana". */
  switchBackTo?: string;
  /** Delay between placing and switching back in ms (default: 45). */
  delayMs?: number;
  /** Cooldown between uses in ms (default: 120). */
  cooldownMs?: number;
}

export interface HatSwapperOptions {
  /** Map of keybind combo -> hat name, e.g. `{ KeyB: "Berserker", KeyC: "Crystal Gear" }`. */
  binds: Record<string, string>;
  /** Show a toast notification on hat equip (default: false). */
  toast?: boolean;
}

export interface EspOverlayOptions {
  tracers?: boolean;
  hitboxes?: boolean;
  healthBars?: boolean;
  showNames?: boolean;
  rangeRing?: number;
  enemyColor?: string;
  allyColor?: string;
  zoom?: number;
}

export interface AutoRespawnOptions {
  /** Player nickname to spawn with. */
  name: string;
  /** Optional skin ID (default: 0). */
  skin?: number;
  /** Delay after death before respawning in ms (default: 350). */
  delayMs?: number;
}

export interface CombatBotOptions {
  /** Chat command name to toggle bot on/off (default: "bot"). */
  triggerCommand?: string;
  /** Max engagement distance (default: 420). */
  attackRange?: number;
  /** Health threshold to switch to heal state (default: 55). */
  healThreshold?: number;
  /** Food item name used in heal state (default: "Apple"). */
  foodItem?: string;
  /** Start enabled immediately without waiting for command (default: false). */
  startEnabled?: boolean;
}

export interface LegitHudPresetOptions {
  theme?: HudTheme;
  widgets?: HudWidgetId[];
  toastMessage?: string;
}

export interface PresetsHost {
  events: EventBus<Record<string, unknown>>;
  data: GameData;
  world: WorldState;
  actions: GameActions;
  keybinds: KeybindManager;
  macros: MacroEngine;
  canvas: CanvasHook;
  hud: HudManager;
  menu: MenuBuilder;
  sound: SoundManager;
  targets: TargetSelector;
  commands: CommandRouter;
}

/**
 * High-level, plug-and-play mod presets so beginners and AI coding assistants
 * can build complete Sploop.io mods in just a few lines of code.
 */
export class Presets {
  private readonly host: PresetsHost;
  private counter = 0;

  constructor(host: PresetsHost) {
    this.host = host;
  }

  /**
   * Enables a complete legit HUD with sensible default widgets and theme.
   *
   * @example
   * ```ts
   * api.presets.legitHud({ theme: "glass", widgets: ["fps", "ping", "cps", "stats"] });
   * ```
   */
  legitHud(options: LegitHudPresetOptions = {}): PresetHandle {
    const widgets: HudWidgetId[] = options.widgets ?? [
      "fps",
      "ping",
      "cps",
      "keystrokes",
      "resources",
      "stats",
    ];
    let enabled = true;
    if (options.theme) this.host.hud.setTheme(options.theme);
    for (const w of widgets) this.host.hud.enableWidget(w);
    if (options.toastMessage) this.host.hud.toast(options.toastMessage);

    return {
      enable: () => {
        enabled = true;
        for (const w of widgets) this.host.hud.enableWidget(w);
      },
      disable: () => {
        enabled = false;
        for (const w of widgets) this.host.hud.disableWidget(w);
      },
      isEnabled: () => enabled,
      destroy: () => {
        enabled = false;
        for (const w of widgets) this.host.hud.disableWidget(w);
      },
    };
  }

  /**
   * Automatically uses food whenever local player health drops below `threshold`.
   *
   * @example
   * ```ts
   * const heal = api.presets.autoHeal({ threshold: 70, itemName: "Cookie" });
   * ```
   */
  autoHeal(options: AutoHealOptions = {}): PresetHandle {
    const threshold = options.threshold ?? 75;
    const itemName = options.itemName ?? "Apple";
    const cooldownMs = options.cooldownMs ?? 120;
    const item = this.host.data.getItemByName(itemName);
    if (!item) throw new Error(`Unknown food item "${itemName}"`);

    let enabled = true;
    let lastHeal = 0;

    const tryHeal = () => {
      if (!enabled) return;
      const player = this.host.world.getLocalPlayer();
      if (!player.alive || player.health >= threshold) return;
      const now = Date.now();
      if (cooldownMs > 0 && now - lastHeal < cooldownMs) return;
      lastHeal = now;
      this.host.actions.placeItem(item.id);
      if (options.soundAlert) this.host.sound.play("lowHealth");
    };

    const offDamage = this.host.events.on("player:damage", tryHeal);
    const offTick = this.host.events.on("tick", tryHeal);

    return {
      enable: () => {
        enabled = true;
      },
      disable: () => {
        enabled = false;
      },
      isEnabled: () => enabled,
      destroy: () => {
        enabled = false;
        offDamage();
        offTick();
      },
    };
  }

  /**
   * Binds a single key to place an item (Spike, Trap, Boost Pad, etc.) and
   * optionally switch back to your main weapon after a short delay.
   *
   * @example
   * ```ts
   * api.presets.quickPlace({ key: "KeyV", itemName: "Spike", switchBackTo: "Katana" });
   * ```
   */
  quickPlace(options: QuickPlaceOptions): PresetHandle {
    const item = this.host.data.getItemByName(options.itemName);
    if (!item) throw new Error(`Unknown item "${options.itemName}"`);
    const backWeapon = options.switchBackTo ? this.host.data.getItemByName(options.switchBackTo) : undefined;
    const delayMs = options.delayMs ?? 45;
    const cooldownMs = options.cooldownMs ?? 120;
    const id = `preset:quickplace:${++this.counter}`;

    this.host.macros.define(
      id,
      (b) => {
        b.place(item.id);
        if (backWeapon) {
          b.delay(delayMs).selectItem(backWeapon.id);
        }
      },
      { cooldownMs, concurrency: "ignore" },
    );

    let enabled = true;
    this.host.keybinds.register({
      id,
      combo: options.key,
      mode: "press",
      description: `Quick place ${item.name}`,
      onTrigger: () => {
        if (enabled) void this.host.macros.run(id);
      },
    });

    return {
      enable: () => {
        enabled = true;
        this.host.keybinds.setEnabled(id, true);
      },
      disable: () => {
        enabled = false;
        this.host.keybinds.setEnabled(id, false);
      },
      isEnabled: () => enabled,
      destroy: () => {
        enabled = false;
        this.host.keybinds.unregister(id);
        this.host.macros.undefine(id);
      },
    };
  }

  /**
   * Registers hotkeys to swap between hats instantaneously.
   *
   * @example
   * ```ts
   * api.presets.hatSwapper({ binds: { KeyB: "Berserker", KeyC: "Crystal Gear" }, toast: true });
   * ```
   */
  hatSwapper(options: HatSwapperOptions): PresetHandle {
    const bindIds: string[] = [];
    let enabled = true;

    for (const [combo, hatName] of Object.entries(options.binds)) {
      const hat = this.host.data.getHatByName(hatName);
      if (!hat) throw new Error(`Unknown hat "${hatName}"`);
      const id = `preset:hat:${++this.counter}`;
      bindIds.push(id);
      this.host.keybinds.register({
        id,
        combo,
        mode: "press",
        description: `Equip ${hat.name}`,
        onTrigger: () => {
          if (!enabled) return;
          this.host.actions.equipHat(hat.id);
          if (options.toast) this.host.hud.toast(`Equipped ${hat.name}`);
        },
      });
    }

    return {
      enable: () => {
        enabled = true;
        for (const id of bindIds) this.host.keybinds.setEnabled(id, true);
      },
      disable: () => {
        enabled = false;
        for (const id of bindIds) this.host.keybinds.setEnabled(id, false);
      },
      isEnabled: () => enabled,
      destroy: () => {
        enabled = false;
        for (const id of bindIds) this.host.keybinds.unregister(id);
      },
    };
  }

  /**
   * Draws tracers, hitboxes, health bars, names, and an optional weapon range
   * ring on the transparent overlay canvas every frame.
   */
  espOverlay(options: EspOverlayOptions = {}): PresetHandle {
    const tracers = options.tracers ?? true;
    const hitboxes = options.hitboxes ?? true;
    const healthBars = options.healthBars ?? true;
    const showNames = options.showNames ?? true;
    const enemyColor = options.enemyColor ?? "#ff4d6d";
    const allyColor = options.allyColor ?? "#52c47d";
    const zoom = options.zoom ?? 1;

    let enabled = true;
    const offRender = this.host.events.on("render", () => {
      if (!enabled) return;
      const renderer = this.host.canvas.getRenderer();
      if (!renderer) return;
      const me = this.host.world.getLocalPlayer();
      const cam = { x: me.x, y: me.y, zoom };
      const center = renderer.worldToScreen(me.x, me.y, cam);

      if (options.rangeRing) {
        renderer.drawRangeRing(center.x, center.y, options.rangeRing * zoom);
      }

      for (const entity of this.host.world.getPlayers()) {
        if (entity.id === me.id) continue;
        const isAlly = Boolean(me.clanId && entity.clanId === me.clanId);
        const color = isAlly ? allyColor : enemyColor;
        const pos = renderer.worldToScreen(entity.x, entity.y, cam);

        if (tracers) renderer.drawTracer(center.x, center.y, pos.x, pos.y, color);
        if (hitboxes) renderer.drawHitbox(pos.x, pos.y, (entity.radius ?? 28) * zoom, color);
        if (healthBars && entity.health !== undefined && entity.maxHealth) {
          renderer.drawHealthBar(pos.x, pos.y - 42, 56, 6, entity.health, entity.maxHealth, color);
        }
        if (showNames && entity.name) {
          renderer.drawLabel(pos.x, pos.y - 48, entity.name, { color });
        }
      }
    });

    return {
      enable: () => {
        enabled = true;
      },
      disable: () => {
        enabled = false;
      },
      isEnabled: () => enabled,
      destroy: () => {
        enabled = false;
        offRender();
      },
    };
  }

  /**
   * Automatically respawns with the configured nickname after death.
   */
  autoRespawn(options: AutoRespawnOptions): PresetHandle {
    const delayMs = options.delayMs ?? 350;
    const skin = options.skin ?? 0;
    let enabled = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const offDeath = this.host.events.on("player:death", () => {
      if (!enabled) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (enabled) this.host.actions.spawn(options.name, skin);
      }, delayMs);
    });

    return {
      enable: () => {
        enabled = true;
      },
      disable: () => {
        enabled = false;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      isEnabled: () => enabled,
      destroy: () => {
        enabled = false;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        offDeath();
      },
    };
  }

  /**
   * Sets up a finite-state-machine combat & healing assistant toggled via chat command.
   */
  combatBot(options: CombatBotOptions = {}): PresetHandle {
    const cmdName = options.triggerCommand ?? "bot";
    const attackRange = options.attackRange ?? 420;
    const healThreshold = options.healThreshold ?? 55;
    const food = this.host.data.getItemByName(options.foodItem ?? "Apple");
    let enabled = options.startEnabled ?? false;

    const fsm = new StateMachine<PresetsHost>()
      .addState({
        name: "idle",
        onTick(_dt, ctx) {
          const target = ctx.targets.select({ types: ["player"], excludeClan: true, maxRange: attackRange });
          if (target) return "engage";
        },
      })
      .addState({
        name: "engage",
        onTick(_dt, ctx) {
          const me = ctx.world.getLocalPlayer();
          if (food && me.health < healThreshold) return "heal";
          const target = ctx.targets.select({ types: ["player"], excludeClan: true, maxRange: attackRange });
          if (!target) return "idle";
          const angle = new Vec2(me.x, me.y).angleTo(target);
          ctx.actions.aim(angle);
          ctx.actions.move(angle);
          ctx.actions.attack(angle);
        },
      })
      .addState({
        name: "heal",
        onEnter(ctx) {
          if (food) ctx.actions.placeItem(food.id);
        },
        onTick(_dt, ctx) {
          if (ctx.world.getLocalPlayer().health >= Math.min(95, healThreshold + 25)) {
            return "idle";
          }
        },
      });

    fsm.setState("idle", this.host);

    this.host.commands.register({
      name: cmdName,
      permission: "self",
      description: "Toggle combat bot assistant (on/off)",
      handler: ([arg]) => {
        enabled = arg === "off" ? false : arg === "on" ? true : !enabled;
        this.host.hud.toast(`Combat Bot ${enabled ? "ON" : "OFF"}`);
      },
    });

    const offTick = this.host.events.on("tick", (payload) => {
      if (!enabled) return;
      const dt = (payload as { dt?: number })?.dt ?? 16;
      fsm.tick(dt, this.host);
    });

    return {
      enable: () => {
        enabled = true;
      },
      disable: () => {
        enabled = false;
      },
      isEnabled: () => enabled,
      destroy: () => {
        enabled = false;
        offTick();
        this.host.commands.unregister(cmdName);
        fsm.stop(this.host);
      },
    };
  }
}
