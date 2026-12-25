import { EventBus } from "./core/events.js";
import { StorageManager } from "./core/storage.js";
import { LoopManager } from "./core/loop.js";
import { ModManager } from "./core/mods.js";
import { StatsTracker } from "./core/stats.js";
import { ModBuilder } from "./core/mod-builder.js";
import { GameData } from "./data/catalog.js";
import { PacketRegistry, type PacketType } from "./data/packets.js";
import { PacketCodec, type PacketFormat } from "./ws/codec.js";
import { SocketHook } from "./ws/socket-hook.js";
import { WorldState, type ChatMessage } from "./ws/world-state.js";
import { GameActions } from "./ws/actions.js";
import { PacketDebugger } from "./ws/debugger.js";
import { InputManager } from "./macros/input.js";
import { KeybindManager } from "./macros/keybinds.js";
import { MacroEngine } from "./macros/macro-engine.js";
import { CanvasHook } from "./ui/canvas-hook.js";
import { HudManager, type HudTheme } from "./ui/hud.js";
import { MenuBuilder } from "./ui/menu.js";
import { SoundManager } from "./ui/sound.js";
import { ThemeManager } from "./ui/theme.js";
import { TargetSelector } from "./bot/target-selector.js";
import { CommandRouter } from "./bot/commands.js";
import { Presets } from "./presets/index.js";

export interface SelfTestReport {
  version: string;
  started: boolean;
  socketHooked: boolean;
  socketConnected: boolean;
  serverUrl: string | null;
  pps: number;
  entitiesTracked: number;
  biome: string;
  ping: number;
  fps: number;
  modsCount: number;
  keybindsCount: number;
  macrosCount: number;
}

export interface SploopAPIOptions {
  /** Storage namespace prefix (default: "sploop-api"). */
  namespace?: string;
  /** Runtime packet opcode overrides if Sploop.io updates. */
  packetOverrides?: Partial<Record<PacketType, number>>;
  /** Default outgoing packet wire format ("binary" | "json", default: "binary"). */
  packetFormat?: PacketFormat;
  /** Max outgoing SDK packets/sec before throttling (default: 60; 0 disables). */
  maxPps?: number;
  /** Custom WebSocket URL filter (default: `isSploopGameSocketUrl`). */
  socketUrlFilter?: (url: string) => boolean;
  /** Chat command prefix (default: "!"). */
  commandPrefix?: string;
  /** Initial HUD theme ("glass" | "dark" | "light"). */
  hudTheme?: HudTheme;
  /** Keybind to open/close the floating settings menu (default: "ShiftRight"). */
  menuToggleKey?: string;
  /** Auto-mount canvas overlay, HUD, and settings menu on start() (default: true). */
  autoMountUi?: boolean;
  /** Isolate HUD and Settings Menu inside Shadow DOM (default: true). */
  useShadowDom?: boolean;
  /** Optional custom DOM selectors for game canvas and chat input. */
  selectors?: {
    canvas?: string;
    chat?: string[];
  };
}

/**
 * Main entry point for `sploop.io-api`. Coordinates all subsystems
 * (`core`, `data`, `ws`, `macros`, `ui`, `bot`, `presets`) with zero
 * side effects until `api.start()` is called.
 *
 * @example
 * ```ts
 * import { createSploopAPI } from "sploop.io-api";
 *
 * const api = createSploopAPI({ hudTheme: "glass" }).start();
 * api.presets.legitHud();
 * api.presets.quickPlace({ key: "KeyV", itemName: "Spike", switchBackTo: "Katana" });
 * ```
 */
export class SploopAPI {
  static readonly VERSION = "3.0.0";
  readonly version = SploopAPI.VERSION;
  readonly events: EventBus<Record<string, unknown>>;
  readonly storage: StorageManager;
  readonly loop: LoopManager;
  readonly mods: ModManager;
  readonly stats: StatsTracker;
  readonly data: GameData;
  readonly packets: PacketRegistry;
  readonly codec: PacketCodec;
  readonly socket: SocketHook;
  readonly world: WorldState;
  readonly actions: GameActions;
  readonly debugger: PacketDebugger;
  readonly input: InputManager;
  readonly keybinds: KeybindManager;
  readonly macros: MacroEngine;
  readonly canvas: CanvasHook;
  readonly hud: HudManager;
  readonly menu: MenuBuilder;
  readonly sound: SoundManager;
  readonly theme: ThemeManager;
  readonly targets: TargetSelector;
  readonly commands: CommandRouter;
  readonly presets: Presets;

  private readonly autoMountUi: boolean;
  private readonly menuToggleKey: string;
  private started = false;
  private unsubs: Array<() => void> = [];

  constructor(options: SploopAPIOptions = {}) {
    this.autoMountUi = options.autoMountUi ?? true;
    this.menuToggleKey = options.menuToggleKey ?? "ShiftRight";

    this.events = new EventBus<Record<string, unknown>>();
    this.storage = new StorageManager(options.namespace ?? "sploop-api");
    this.loop = new LoopManager();
    this.mods = new ModManager({ events: this.events, storage: this.storage });
    this.stats = new StatsTracker({ events: this.events, storage: this.storage });

    this.data = new GameData();
    this.packets = new PacketRegistry(options.packetOverrides);
    this.codec = new PacketCodec(this.packets);
    this.socket = new SocketHook({
      events: this.events,
      codec: this.codec,
      packets: this.packets,
      defaultFormat: options.packetFormat ?? "binary",
      maxPps: options.maxPps ?? 60,
      urlFilter: options.socketUrlFilter,
    });
    this.world = new WorldState(this.events, {
      getLastPingSentAt: () => this.socket.getLastPingSentAt(),
    });
    this.actions = new GameActions(this.socket, this.packets, this.world);
    this.debugger = new PacketDebugger({ events: this.events });

    this.input = new InputManager({ chatSelectors: options.selectors?.chat });
    this.keybinds = new KeybindManager({
      input: this.input,
      storage: this.storage,
      events: this.events,
    });
    this.macros = new MacroEngine({ events: this.events, actions: this.actions });

    this.canvas = new CanvasHook({ selector: options.selectors?.canvas });
    this.hud = new HudManager({
      storage: this.storage,
      theme: options.hudTheme,
      useShadowDom: options.useShadowDom ?? true,
    });
    this.menu = new MenuBuilder({
      storage: this.storage,
      useShadowDom: options.useShadowDom ?? true,
    });
    this.sound = new SoundManager({ storage: this.storage });
    this.theme = new ThemeManager({ storage: this.storage });

    this.targets = new TargetSelector(this.world);
    this.commands = new CommandRouter({
      prefix: options.commandPrefix ?? "!",
      getLocalPlayerId: () => this.world.getLocalPlayer().id,
      isClanMate: (senderId) => {
        const entity = this.world.getEntity(senderId);
        return this.world.isAlly(entity);
      },
    });
    this.presets = new Presets(this);
  }

  /**
   * Runs a quick live health/diagnostic check on the SDK instance (useful from DevTools console).
   */
  selfTest(): SelfTestReport {
    return {
      version: this.version,
      started: this.started,
      socketHooked: this.socket.isHooked(),
      socketConnected: this.socket.isConnected(),
      serverUrl: this.socket.getServerUrl(),
      pps: this.socket.getPps(),
      entitiesTracked: this.world.getEntities().length,
      biome: this.world.getBiome(),
      ping: this.world.getPing(),
      fps: this.loop.getFps(),
      modsCount: this.mods.listMods().length,
      keybindsCount: this.keybinds.listBinds().length,
      macrosCount: this.macros.listMacros().length,
    };
  }

  /**
   * Creates a fluent `ModBuilder` to define settings, keybinds, macros,
   * HUD widgets, commands, and tick/render hooks in one chain.
   */
  createMod<S extends Record<string, unknown> = Record<string, unknown>>(
    id: string,
    name: string,
    version = "1.0.0",
  ): ModBuilder<S> {
    return new ModBuilder<S>(this, id, name, version);
  }

  start(): this {
    if (this.started) return this;
    this.started = true;

    this.world.attach();
    this.stats.attach();
    this.socket.hook();
    this.input.attach();
    this.keybinds.attach();

    if (this.autoMountUi && typeof document !== "undefined") {
      this.canvas.attach();
      this.hud.mount();
      this.menu.mount();
      this.theme.applyStyles();
    }

    this.keybinds.register({
      id: "__sploop_menu_toggle__",
      combo: this.menuToggleKey,
      mode: "press",
      description: "Toggle SploopAPI Settings Menu",
      onTrigger: () => this.menu.toggle(),
    });

    this.unsubs.push(
      this.loop.onTick((dt, now) => {
        this.events.emit("tick", { dt, now });
        this.mods.tick(dt);
        const me = this.world.getLocalPlayer();
        const statsSnap = this.stats.getSnapshot();
        this.hud.update({
          fps: this.loop.getFps(),
          ping: this.world.getPing(),
          cpsLeft: this.input.getCps(0),
          cpsRight: this.input.getCps(2),
          keysDown: {
            w: this.input.isKeyDown("KeyW"),
            a: this.input.isKeyDown("KeyA"),
            s: this.input.isKeyDown("KeyS"),
            d: this.input.isKeyDown("KeyD"),
            space: this.input.isKeyDown("Space"),
          },
          resources: me.resources,
          stats: {
            kills: statsSnap.kills,
            deaths: statsSnap.deaths,
            kdRatio: statsSnap.kdRatio,
            currentStreak: statsSnap.currentStreak,
          },
          coords: {
            x: me.x,
            y: me.y,
            nearbyCount: this.world.getEnemies().length,
          },
        });
      }),
      this.loop.onRender((dt, now) => {
        const renderer = this.canvas.getRenderer();
        renderer?.clear();
        const ch = this.theme.getCrosshairConfig();
        if (renderer && ch.style !== "none") {
          const mouse = this.input.getMousePos();
          if (ch.style === "dot") {
            renderer.drawCircle(mouse.x, mouse.y, Math.max(2, ch.size / 3), { color: ch.color, fill: ch.color });
          } else if (ch.style === "circle") {
            renderer.drawCircle(mouse.x, mouse.y, ch.size, { color: ch.color, lineWidth: 2 });
          } else {
            renderer.drawCrosshair(mouse.x, mouse.y, ch.size, ch.color, ch.style === "tactical" ? 4 : 2);
          }
        }
        this.events.emit("render", { dt, now });
        this.mods.render(dt);
      }),
      this.events.on("chat:message", (msg) => {
        if (msg && typeof msg === "object" && "text" in msg) {
          this.commands.handleMessage(msg as ChatMessage);
        }
      }),
    );

    this.loop.start();
    this.events.emit("ready", undefined);
    return this;
  }

  destroy(): void {
    if (!this.started) return;
    this.started = false;

    this.loop.stop();
    for (const off of this.unsubs) off();
    this.unsubs = [];

    this.macros.cancelAll();
    this.mods.destroyAll();
    this.debugger.stop();
    this.stats.destroy();
    this.keybinds.unregister("__sploop_menu_toggle__");
    this.keybinds.detach();
    this.input.detach();
    this.socket.unhook();
    this.world.destroy();
    this.canvas.detach();
    this.hud.unmount();
    this.menu.unmount();
    this.sound.destroy();
    this.theme.destroy();
  }

  isStarted(): boolean {
    return this.started;
  }
}

let defaultInstance: SploopAPI | null = null;

/** Creates a fresh `SploopAPI` instance (call `.start()` to activate hooks). */
export function createSploopAPI(options?: SploopAPIOptions): SploopAPI {
  return new SploopAPI(options);
}

/** Returns a lazy singleton `SploopAPI` instance without eagerly calling `start()`. */
export function getDefaultAPI(): SploopAPI {
  if (!defaultInstance) {
    defaultInstance = new SploopAPI();
  }
  return defaultInstance;
}
