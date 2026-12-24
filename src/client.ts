import { EventBus } from "./core/events.js";
import { StorageManager } from "./core/storage.js";
import { LoopManager } from "./core/loop.js";
import { ModManager } from "./core/mods.js";
import { GameData } from "./data/catalog.js";
import { PacketRegistry, type PacketType } from "./data/packets.js";
import { PacketCodec, type PacketFormat } from "./ws/codec.js";
import { SocketHook } from "./ws/socket-hook.js";
import { WorldState, type ChatMessage } from "./ws/world-state.js";
import { GameActions } from "./ws/actions.js";
import { InputManager } from "./macros/input.js";
import { KeybindManager } from "./macros/keybinds.js";
import { MacroEngine } from "./macros/macro-engine.js";
import { CanvasHook } from "./ui/canvas-hook.js";
import { HudManager, type HudTheme } from "./ui/hud.js";
import { MenuBuilder } from "./ui/menu.js";
import { TargetSelector } from "./bot/target-selector.js";
import { CommandRouter } from "./bot/commands.js";

export interface SploopAPIOptions {
  namespace?: string;
  packetOverrides?: Partial<Record<PacketType, number>>;
  packetFormat?: PacketFormat;
  commandPrefix?: string;
  hudTheme?: HudTheme;
  menuToggleKey?: string;
  autoMountUi?: boolean;
  selectors?: {
    canvas?: string;
    chat?: string[];
  };
}

export class SploopAPI {
  readonly events: EventBus<Record<string, unknown>>;
  readonly storage: StorageManager;
  readonly loop: LoopManager;
  readonly mods: ModManager;
  readonly data: GameData;
  readonly packets: PacketRegistry;
  readonly codec: PacketCodec;
  readonly socket: SocketHook;
  readonly world: WorldState;
  readonly actions: GameActions;
  readonly input: InputManager;
  readonly keybinds: KeybindManager;
  readonly macros: MacroEngine;
  readonly canvas: CanvasHook;
  readonly hud: HudManager;
  readonly menu: MenuBuilder;
  readonly targets: TargetSelector;
  readonly commands: CommandRouter;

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

    this.data = new GameData();
    this.packets = new PacketRegistry(options.packetOverrides);
    this.codec = new PacketCodec(this.packets);
    this.socket = new SocketHook({
      events: this.events,
      codec: this.codec,
      packets: this.packets,
      defaultFormat: options.packetFormat ?? "json",
    });
    this.world = new WorldState(this.events);
    this.actions = new GameActions(this.socket, this.packets);

    this.input = new InputManager({ chatSelectors: options.selectors?.chat });
    this.keybinds = new KeybindManager({
      input: this.input,
      storage: this.storage,
      events: this.events,
    });
    this.macros = new MacroEngine({ events: this.events, actions: this.actions });

    this.canvas = new CanvasHook({ selector: options.selectors?.canvas });
    this.hud = new HudManager({ storage: this.storage, theme: options.hudTheme });
    this.menu = new MenuBuilder({ storage: this.storage });

    this.targets = new TargetSelector(this.world);
    this.commands = new CommandRouter({
      prefix: options.commandPrefix ?? "!",
      getLocalPlayerId: () => this.world.getLocalPlayer().id,
      isClanMate: (senderId) => {
        const me = this.world.getLocalPlayer();
        const other = this.world.getEntity(senderId);
        return Boolean(me.clanId && other?.clanId && me.clanId === other.clanId);
      },
    });
  }

  start(): this {
    if (this.started) return this;
    this.started = true;

    this.world.attach();
    this.socket.hook();
    this.input.attach();
    this.keybinds.attach();

    if (this.autoMountUi && typeof document !== "undefined") {
      this.canvas.attach();
      this.hud.mount();
      this.menu.mount();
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
          resources: this.world.getLocalPlayer().resources,
        });
      }),
      this.loop.onRender((dt, now) => {
        this.canvas.getRenderer()?.clear();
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
    this.keybinds.unregister("__sploop_menu_toggle__");
    this.keybinds.detach();
    this.input.detach();
    this.socket.unhook();
    this.world.destroy();
    this.canvas.detach();
    this.hud.unmount();
    this.menu.unmount();
  }

  isStarted(): boolean {
    return this.started;
  }
}

let defaultInstance: SploopAPI | null = null;

export function createSploopAPI(options?: SploopAPIOptions): SploopAPI {
  return new SploopAPI(options);
}

export function getDefaultAPI(): SploopAPI {
  if (!defaultInstance) {
    defaultInstance = new SploopAPI();
  }
  return defaultInstance;
}
