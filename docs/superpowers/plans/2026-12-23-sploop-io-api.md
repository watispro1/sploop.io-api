# `sploop.io-api` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and package `sploop.io-api`, an all-in-one TypeScript modding, macro, HUD, and bot SDK for Sploop.io ready to publish to npm (ESM, CJS, `.d.ts`, subpath exports, and a Tampermonkey-ready browser IIFE bundle).

**Architecture:** Six cleanly separated subsystems (`core`, `data`, `ws`, `macros`, `ui`, `bot`) unified under a top-level `SploopAPI` facade with zero runtime dependencies. Every subsystem is browser-first yet Node-safe so all logic is verified with `vitest` + `happy-dom`, and `tsup` produces both Node/bundler outputs and `dist/sploop-api.global.js` exposing the module namespace on `window.SploopAPI`.

**Tech Stack:** TypeScript 5 (strict), `tsup` (esbuild), `vitest`, `happy-dom`, Node 18+ / ES2020+ browsers.

**Spec:** `docs/superpowers/specs/2026-12-23-sploop-io-api-design.md`

## Global Constraints

- Package name: `sploop.io-api`, version `1.0.0`, MIT license.
- Zero runtime dependencies (`dependencies` field empty/omitted; build and test tools in `devDependencies` only).
- Target modern browsers (ES2020+) and Node 18+.
- Strict TypeScript (`strict: true`) with full `.d.ts` declarations for main and subpath exports (`core`, `data`, `ws`, `macros`, `ui`, `bot`).
- `dist/sploop-api.global.js` assigns the module namespace object to `window.SploopAPI` and causes zero side effects on load until `api.start()` is called.
- No CAPTCHA/anti-bot bypasses, no server-flooding tools; all hooks (`WebSocket`, `Canvas`, `requestAnimationFrame`, DOM) must be non-destructive, idempotent, and cleanly detachable via `destroy()`.
- All packet opcodes, game catalog entries, and DOM selectors must be overridable at runtime.

## Review Focus

- **Node-safe imports & fallbacks:** Importing `sploop.io-api` and instantiating `SploopAPI` without `window`, `document`, `localStorage`, or `WebSocket` must never throw (pinned in Tasks 1 and 7).
- **Chat/input typing guard:** Keybinds and macros must not fire while focus is inside `<input>`, `<textarea>`, `contentEditable`, or a configured chat selector (pinned in Task 4).
- **Hook idempotency & teardown:** Calling `hook()` twice must not double-wrap `WebSocket`, and `unhook()` / `destroy()` must restore the exact original `WebSocket` and remove DOM/event listeners (pinned in Tasks 3 and 7).
- **Macro cancellation & concurrency:** Calling `cancel()` or triggering a `restart` concurrency policy must abort pending `delay`/`waitUntil` steps so stale actions never execute afterward (pinned in Task 4).
- **Error isolation & malformed packets:** One mod throwing in `onTick`/`onRender` must not halt other mods, and malformed/unknown incoming packets must not crash `SocketHook` or `WorldState` (pinned in Tasks 1 and 3).

---

### Task 1: Project Scaffolding & Core Runtime (`core`)

**Files:**
- Create: `package.json`, `tsconfig.json`, `tsup.config.ts`, `vitest.config.ts`, `.gitignore`, `LICENSE`
- Create: `src/core/events.ts`, `src/core/storage.ts`, `src/core/loop.ts`, `src/core/mods.ts`, `src/core/index.ts`
- Test: `tests/core.test.ts`

**Interfaces:**
- Consumes: None
- Produces:
  - `EventMap`, `EventBus<T extends Record<string, unknown>>` (`on`, `once`, `off`, `emit`, `clear`, `listenerCount`)
  - `StorageManager` (`constructor(namespace?: string, backend?: Storage)`, `get<T>(key, fallback)`, `set<T>(key, value)`, `remove(key)`, `reset()`, `onChange(key, cb)`, `exportJSON()`, `importJSON(json)`)
  - `LoopManager` (`start()`, `stop()`, `pause()`, `resume()`, `isRunning()`, `getFps()`, `onTick(cb)`, `onRender(cb)`)
  - `ModDefinition<S>`, `ModContext<S>`, `ModManager` (`register`, `unregister`, `enable`, `disable`, `isEnabled`, `getMod`, `listMods`, `tick(dt)`, `render(dt)`, `destroyAll()`)

- [ ] **Step 1: Scaffold package config and install devDependencies**

Create `package.json` (`name: "sploop.io-api"`, `version: "1.0.0"`, `type: "module"`, `exports` for `.` and `./core`, `./data`, `./ws`, `./macros`, `./ui`, `./bot`, `files: ["dist", "README.md", "LICENSE"]`, scripts: `build`, `test`, `typecheck`, `check`, `prepublishOnly`), `tsconfig.json` (`strict: true`, `target: "ES2020"`, `moduleResolution: "bundler"`), `tsup.config.ts` (ESM + CJS + `.d.ts` for main & subpaths + IIFE global `SploopAPI` from `src/global.ts` to `dist/sploop-api.global.js`), `vitest.config.ts`, `.gitignore`, and MIT `LICENSE`.
Run: `npm install -D typescript tsup vitest happy-dom @types/node`
Expected: Packages install cleanly with zero runtime `dependencies`.

- [ ] **Step 2: Write failing tests for `core` in `tests/core.test.ts`**

```ts
import { describe, it, expect, vi } from "vitest";
import { EventBus, StorageManager, LoopManager, ModManager } from "../src/core/index.js";

describe("core", () => {
  it("EventBus delivers on/once/off and clears listeners", () => {
    const bus = new EventBus<{ ping: number; msg: string }>();
    const hits: number[] = [];
    const off = bus.on("ping", (n) => hits.push(n));
    bus.once("ping", (n) => hits.push(n * 10));
    bus.emit("ping", 2);
    bus.emit("ping", 3);
    off();
    bus.emit("ping", 4);
    expect(hits).toEqual([2, 20, 3]);
  });

  it("StorageManager falls back to memory without localStorage and supports export/import", () => {
    const store = new StorageManager("sploop-test");
    expect(store.get("volume", 0.5)).toBe(0.5);
    const changes: number[] = [];
    store.onChange<number>("volume", (v) => changes.push(v));
    store.set("volume", 0.8);
    expect(store.get("volume", 0.5)).toBe(0.8);
    expect(changes).toEqual([0.8]);
    const snapshot = store.exportJSON();
    store.reset();
    expect(store.get("volume", 0.5)).toBe(0.5);
    store.importJSON(snapshot);
    expect(store.get("volume", 0.5)).toBe(0.8);
  });

  it("LoopManager runs tick/render callbacks in Node without requestAnimationFrame and computes FPS", async () => {
    const loop = new LoopManager();
    let ticks = 0;
    let renders = 0;
    loop.onTick(() => { ticks++; });
    loop.onRender(() => { renders++; });
    loop.start();
    await new Promise((r) => setTimeout(r, 60));
    loop.stop();
    expect(ticks).toBeGreaterThan(0);
    expect(renders).toBeGreaterThan(0);
    expect(loop.getFps()).toBeGreaterThanOrEqual(0);
  });

  it("ModManager isolates errors so one throwing mod does not break others", () => {
    const bus = new EventBus<Record<string, unknown>>();
    const storage = new StorageManager("mods-test");
    const mods = new ModManager({ events: bus, storage });
    let healthyTicks = 0;
    const onError = vi.fn();
    bus.on("mod:error", onError);

    mods.register({
      id: "broken",
      name: "Broken",
      version: "1.0.0",
      onTick() { throw new Error("boom"); },
    });
    mods.register({
      id: "healthy",
      name: "Healthy",
      version: "1.0.0",
      onTick() { healthyTicks++; },
    });

    mods.tick(16);
    expect(healthyTicks).toBe(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/core.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 4: Implement `src/core/{events,storage,loop,mods,index}.ts`**

Implement `EventBus`, `StorageManager` (in-memory fallback when `localStorage` is absent or throws), `LoopManager` (`requestAnimationFrame` with `setTimeout(..., 16)` fallback), and `ModManager` (per-mod namespaced settings helper, `enable`/`disable`/`unregister`/`destroyAll`, error isolation emitting `mod:error`). Re-export all types and classes from `src/core/index.ts`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/core.test.ts`
Expected: PASS (all 4 tests pass).

- [ ] **Step 6: Commit**

```bash
git add package.json tsconfig.json tsup.config.ts vitest.config.ts .gitignore LICENSE src/core tests/core.test.ts
git commit -m "feat(core): scaffold package and implement EventBus, StorageManager, LoopManager, and ModManager"
```

---

### Task 2: Game Data Catalog & Configurable Packet Registry (`data`)

**Files:**
- Create: `src/data/catalog.ts`, `src/data/packets.ts`, `src/data/index.ts`
- Test: `tests/data.test.ts`

**Interfaces:**
- Consumes: None
- Produces:
  - `ItemCategory`, `ItemDef`, `HatDef`, `MobDef`, `BiomeDef`, `RankDef`
  - `GameData` (`getItemById`, `getItemByName`, `getItemsByCategory`, `getHatById`, `getHatByName`, `getMobById`, `getBiomeById`, `getRankForGold`, `registerItem`, `registerHat`, `listItems`, `listHats`, `listMobs`, `listBiomes`, `listRanks`)
  - `DEFAULT_ITEMS`, `DEFAULT_HATS`, `DEFAULT_MOBS`, `DEFAULT_BIOMES`, `DEFAULT_RANKS`
  - `PacketType` (union of logical packet names), `PacketDirection`, `PacketRegistry` (`getOpcode(type)`, `getType(opcode, direction?)`, `override(map)`, `reset()`, `entries()`)

- [ ] **Step 1: Write failing tests for `data` in `tests/data.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { GameData, PacketRegistry } from "../src/data/index.js";

describe("data", () => {
  it("GameData looks up weapons, hats, placeables, ranks and supports runtime registration", () => {
    const data = new GameData();
    const katana = data.getItemByName("Katana");
    expect(katana).toBeDefined();
    expect(katana?.category).toBe("weapon");

    const crystal = data.getHatByName("Crystal Gear");
    expect(crystal).toBeDefined();

    expect(data.getRankForGold(0).name).toBeDefined();
    expect(data.getItemsByCategory("building").length).toBeGreaterThan(3);

    data.registerItem({
      id: 999,
      name: "Custom Blade",
      category: "weapon",
      damage: 42,
      range: 120,
      speed: 250,
    });
    expect(data.getItemById(999)?.name).toBe("Custom Blade");
  });

  it("PacketRegistry maps logical packet types to opcodes and allows runtime overrides", () => {
    const packets = new PacketRegistry();
    const originalAttack = packets.getOpcode("ATTACK");
    expect(typeof originalAttack).toBe("number");

    packets.override({ ATTACK: 200 });
    expect(packets.getOpcode("ATTACK")).toBe(200);
    expect(packets.getType(200, "out")).toBe("ATTACK");

    packets.reset();
    expect(packets.getOpcode("ATTACK")).toBe(originalAttack);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/data.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/data/{catalog,packets,index}.ts`**

Populate `DEFAULT_ITEMS` (weapons: Tool Hammer, Sword, Spear, Katana, Great Axe, Stick, Bow, Crossbow, Musket; food: Apple, Cookie; buildings: Wood Wall, Castle Wall, Spike, Hard Spike, Windmill, Power Mill, Trap, Boost Pad, Turret, Platform, Teleporter), `DEFAULT_HATS` (Bush, Berserker, Jungle, Crystal Gear, Spike Gear, Immunity, Boost Hat, Apple Hat, Demolist, Shadow), `DEFAULT_MOBS` (Cow, Duck, Wolf, Shark, Mammoth, Dragon), `DEFAULT_BIOMES` (Grass, Snow, Desert, River, Beach), and `DEFAULT_RANKS`. Implement `GameData` with case-insensitive name lookup and runtime override/registration. Implement `PacketRegistry` with directional opcode maps (`out` and `in`) and `override`/`reset`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/data.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/data tests/data.test.ts
git commit -m "feat(data): add typed Sploop.io GameData catalog and overridable PacketRegistry"
```

---

### Task 3: WebSocket Hook, Packet Codec, WorldState & GameActions (`ws`)

**Files:**
- Create: `src/ws/codec.ts`, `src/ws/socket-hook.ts`, `src/ws/world-state.ts`, `src/ws/actions.ts`, `src/ws/index.ts`
- Test: `tests/ws.test.ts`

**Interfaces:**
- Consumes: `EventBus` from `src/core/events.ts`, `PacketRegistry`, `PacketType`, `PacketDirection` from `src/data/packets.ts`
- Produces:
  - `DecodedPacket` (`{ type: PacketType | "UNKNOWN"; opcode: number; direction: PacketDirection; payload: unknown; raw: string | Uint8Array }`)
  - `PacketCodec` (`constructor(packets: PacketRegistry)`, `encode(type, payload, format?: "json" | "binary")`, `decode(raw, direction)`, `registerEncoder(type, fn)`, `registerDecoder(type, fn)`)
  - `PacketInterceptor` (`(packet: DecodedPacket) => DecodedPacket | null | void`)
  - `SocketHook` (`constructor(options)`, `hook()`, `unhook()`, `isHooked()`, `isConnected()`, `getServerUrl()`, `addIncomingInterceptor(fn)`, `addOutgoingInterceptor(fn)`, `sendPacket(type, payload, format?)`, `sendRaw(data)`)
  - `Entity`, `PlayerState`, `LeaderboardEntry`, `ChatMessage`, `WorldState` (`applyPacket(packet)`, `getLocalPlayer()`, `getEntity(id)`, `getEntities()`, `getPlayers()`, `getEnemies()`, `getBuildings()`, `getNearestEntity(filter?)`, `getLeaderboard()`, `getChatHistory()`, `getPing()`, `reset()`)
  - `GameActions` (`move(angleMaskOrRad)`, `stopMove()`, `aim(angle)`, `attack(angle?)`, `stopAttack()`, `selectItem(itemId)`, `placeItem(itemId, angle?)`, `equipHat(hatId)`, `buyHat(hatId)`, `upgrade(itemId)`, `sendChat(message)`, `createClan(name)`, `joinClan(clanId)`, `leaveClan()`)

- [ ] **Step 1: Write failing tests for `ws` in `tests/ws.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { EventBus } from "../src/core/index.js";
import { PacketRegistry } from "../src/data/index.js";
import { PacketCodec, SocketHook, WorldState, GameActions } from "../src/ws/index.js";

class MockWebSocket {
  static OPEN = 1;
  readyState = 1;
  url: string;
  sent: Array<string | Uint8Array | ArrayBuffer> = [];
  private listeners = new Map<string, Set<(ev: any) => void>>();
  onmessage: ((ev: any) => void) | null = null;
  onopen: ((ev: any) => void) | null = null;
  onclose: ((ev: any) => void) | null = null;
  constructor(url: string) { this.url = url; }
  send(data: any) { this.sent.push(data); }
  addEventListener(type: string, fn: (ev: any) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: (ev: any) => void) {
    this.listeners.get(type)?.delete(fn);
  }
  emitMessage(data: any) {
    const ev = { data };
    this.onmessage?.(ev);
    this.listeners.get("message")?.forEach((fn) => fn(ev));
  }
}

describe("ws", () => {
  it("PacketCodec round-trips JSON and binary packets and handles malformed frames safely", () => {
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);

    const jsonFrame = codec.encode("CHAT", { message: "gg" }, "json");
    const decodedJson = codec.decode(jsonFrame, "out");
    expect(decodedJson.type).toBe("CHAT");
    expect((decodedJson.payload as any).message).toBe("gg");

    const binFrame = codec.encode("ANGLE", { angle: 1.5 }, "binary");
    const decodedBin = codec.decode(binFrame, "out");
    expect(decodedBin.type).toBe("ANGLE");

    const malformed = codec.decode("{not-valid-json", "in");
    expect(malformed.type).toBe("UNKNOWN");
  });

  it("SocketHook is idempotent, supports packet interception/cancellation, and restores WebSocket on unhook", () => {
    const target: any = { WebSocket: MockWebSocket };
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const hook = new SocketHook({ globalObject: target, events, codec, packets });

    hook.hook();
    hook.hook(); // idempotent
    expect(target.WebSocket).not.toBe(MockWebSocket);

    hook.addOutgoingInterceptor((pkt) => (pkt.type === "CHAT" ? null : pkt));

    const ws = new target.WebSocket("wss://example.sploop.io");
    const actions = new GameActions(hook, packets);
    actions.sendChat("blocked");
    actions.equipHat(3);
    expect(ws.sent.length).toBe(1);

    hook.unhook();
    expect(target.WebSocket).toBe(MockWebSocket);
  });

  it("WorldState tracks player, entities, resources, leaderboard, and chat from decoded packets", () => {
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const state = new WorldState(events);

    state.applyPacket(codec.decode(JSON.stringify([packets.getOpcode("SPAWN_ACK"), { id: 1, name: "Hero", x: 100, y: 200 }]), "in"));
    state.applyPacket(codec.decode(JSON.stringify([packets.getOpcode("UPDATE_RESOURCES"), { food: 50, wood: 30, stone: 20, gold: 100 }]), "in"));
    state.applyPacket(codec.decode(JSON.stringify([packets.getOpcode("UPDATE_ENTITIES"), [
      { id: 1, type: "player", name: "Hero", x: 100, y: 200, health: 100, maxHealth: 100 },
      { id: 2, type: "player", name: "Rival", x: 150, y: 200, health: 80, maxHealth: 100 },
    ]]), "in"));

    expect(state.getLocalPlayer().name).toBe("Hero");
    expect(state.getLocalPlayer().resources.gold).toBe(100);
    expect(state.getEnemies().length).toBe(1);
    expect(state.getNearestEntity((e) => e.id !== 1)?.id).toBe(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ws.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/ws/{codec,socket-hook,world-state,actions,index}.ts`**

Implement `PacketCodec` (JSON `[opcode, payload]` + binary `[opcode, ...bytes]` using `DataView`, with custom per-type encoder/decoder hooks and safe fallback to `UNKNOWN` on malformed frames), `SocketHook` (proxy constructor around `globalObject.WebSocket` with idempotency guard, incoming/outgoing interceptors, `sendPacket`, `sendRaw`, `unhook`), `WorldState` (auto-updates from `EventBus` `packet:in` or `applyPacket`, emits state events, never throws on unexpected payload shapes), and `GameActions`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/ws.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ws tests/ws.test.ts
git commit -m "feat(ws): add SocketHook, PacketCodec, WorldState, and GameActions"
```

---

### Task 4: Input Manager, Keybind Manager & Macro Engine (`macros`)

**Files:**
- Create: `src/macros/input.ts`, `src/macros/keybinds.ts`, `src/macros/macro-engine.ts`, `src/macros/index.ts`
- Test: `tests/macros.test.ts`

**Interfaces:**
- Consumes: `EventBus`, `StorageManager` from `src/core`, `GameActions` from `src/ws`
- Produces:
  - `InputManager` (`attach()`, `detach()`, `isKeyDown(code)`, `isMouseDown(button)`, `getMousePos()`, `getCps(button?)`, `isTypingInInput()`)
  - `KeybindMode` (`"press" | "hold" | "toggle"`), `KeybindConfig`, `KeybindManager` (`register(config)`, `unregister(id)`, `rebind(id, combo)`, `setEnabled(id, enabled)`, `getBind(id)`, `listBinds()`, `findConflicts(combo)`, `detach()`)
  - `MacroConcurrency` (`"ignore" | "restart" | "queue"`), `MacroBuilder`, `MacroEngine` (`define(name, buildFn, options?)`, `run(name, ctx?)`, `cancel(name)`, `cancelAll()`, `isRunning(name)`, `listMacros()`)

- [ ] **Step 1: Write failing tests for `macros` in `tests/macros.test.ts`**

```ts
// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest";
import { EventBus, StorageManager } from "../src/core/index.js";
import { InputManager, KeybindManager, MacroEngine } from "../src/macros/index.js";

describe("macros", () => {
  it("KeybindManager fires combos, supports toggle/rebind, and ignores input while typing in chat", () => {
    const events = new EventBus<Record<string, unknown>>();
    const storage = new StorageManager("kb-test");
    const input = new InputManager({ chatSelectors: ["#chat"] });
    input.attach();
    const keybinds = new KeybindManager({ input, storage, events });

    const pressed = vi.fn();
    keybinds.register({ id: "spike", combo: "Shift+KeyV", mode: "press", onTrigger: pressed });

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", shiftKey: true }));
    expect(pressed).toHaveBeenCalledTimes(1);

    // Typing guard: focus on #chat input must block triggers
    const chat = document.createElement("input");
    chat.id = "chat";
    document.body.appendChild(chat);
    chat.focus();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", shiftKey: true }));
    expect(pressed).toHaveBeenCalledTimes(1);

    chat.blur();
    keybinds.rebind("spike", "KeyF");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyF" }));
    expect(pressed).toHaveBeenCalledTimes(2);

    keybinds.detach();
    input.detach();
    chat.remove();
  });

  it("MacroEngine executes timed sequences, enforces cooldowns, and aborts pending delays on cancel/restart", async () => {
    const events = new EventBus<Record<string, unknown>>();
    const actions: any = { selectItem: vi.fn(), attack: vi.fn(), equipHat: vi.fn() };
    const macros = new MacroEngine({ events, actions });

    const log: string[] = [];
    macros.define("combo", (b) =>
      b.action(() => log.push("start"))
       .delay(40)
       .action(() => log.push("end")),
      { concurrency: "restart" }
    );

    const p1 = macros.run("combo");
    await new Promise((r) => setTimeout(r, 15));
    macros.cancel("combo");
    await p1;
    await new Promise((r) => setTimeout(r, 50));

    expect(log).toEqual(["start"]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/macros.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/macros/{input,keybinds,macro-engine,index}.ts`**

Implement `InputManager` (keyboard/mouse state, 1-second sliding window CPS counter, `isTypingInInput()` checking `INPUT`/`TEXTAREA`/`isContentEditable`/configured selectors), `KeybindManager` (normalized combo parsing, `press`/`hold`/`toggle`, conflict finder, `StorageManager` persistence), and `MacroEngine` (abort-token-backed `delay`/`waitUntil`/`repeat`/`action` + game action shortcuts, cooldowns, `ignore`/`restart`/`queue` concurrency, `cancel`/`cancelAll`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/macros.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/macros tests/macros.test.ts
git commit -m "feat(macros): add InputManager, KeybindManager with typing guard, and cancellable MacroEngine"
```

---

### Task 5: Canvas Overlay, Legit HUD Widgets & Settings Menu (`ui`)

**Files:**
- Create: `src/ui/canvas-hook.ts`, `src/ui/overlay.ts`, `src/ui/hud.ts`, `src/ui/menu.ts`, `src/ui/index.ts`
- Test: `tests/ui.test.ts`

**Interfaces:**
- Consumes: `StorageManager` from `src/core`, `InputManager` from `src/macros`, `WorldState` from `src/ws`
- Produces:
  - `CameraTransform` (`{ x: number; y: number; zoom: number }`)
  - `CanvasHook` (`attach(selectorOrCanvas?)`, `detach()`, `getOverlayCanvas()`, `getContext()`, `syncSize()`)
  - `OverlayRenderer` (`clear()`, `worldToScreen(wx, wy, cam)`, `screenToWorld(sx, sy, cam)`, `drawLine`, `drawTracer`, `drawCircle`, `drawRangeRing`, `drawRect`, `drawHitbox`, `drawHealthBar`, `drawLabel`, `drawCrosshair`)
  - `HudTheme` (`"dark" | "light" | "glass"`), `HudWidgetId` (`"fps" | "ping" | "cps" | "keystrokes" | "resources"`), `HudManager` (`mount()`, `unmount()`, `setTheme(theme)`, `enableWidget(id)`, `disableWidget(id)`, `update(metrics)`, `toast(message, options?)`)
  - `MenuControl`, `MenuSection`, `MenuBuilder` (`mount()`, `unmount()`, `addSection(section)`, `open()`, `close()`, `toggle()`, `isOpen()`)

- [ ] **Step 1: Write failing tests for `ui` in `tests/ui.test.ts`**

```ts
// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest";
import { StorageManager } from "../src/core/index.js";
import { OverlayRenderer, HudManager, MenuBuilder } from "../src/ui/index.js";

describe("ui", () => {
  it("OverlayRenderer converts world/screen coords and draws primitives onto a 2D context", () => {
    const ctx: any = {
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      canvas: { width: 1000, height: 800 },
    };
    const renderer = new OverlayRenderer(ctx);
    const screen = renderer.worldToScreen(150, 200, { x: 100, y: 200, zoom: 2 });
    expect(screen).toEqual({ x: 600, y: 400 });
    const world = renderer.screenToWorld(600, 400, { x: 100, y: 200, zoom: 2 });
    expect(world).toEqual({ x: 150, y: 200 });

    renderer.drawHealthBar(100, 100, 60, 8, 50, 100);
    expect(ctx.fillRect).toHaveBeenCalled();
  });

  it("HudManager mounts isolated widgets, updates metrics, shows toasts, and unmounts cleanly", () => {
    const storage = new StorageManager("hud-test");
    const hud = new HudManager({ storage });
    hud.mount();
    hud.enableWidget("fps");
    hud.update({ fps: 144, ping: 32, cpsLeft: 12, cpsRight: 0 });
    expect(document.body.textContent).toContain("144");
    hud.toast("Hello Sploop");
    expect(document.body.textContent).toContain("Hello Sploop");
    hud.unmount();
    expect(document.querySelector("[data-sploop-hud]")).toBeNull();
  });

  it("MenuBuilder persists toggle/slider/select controls via StorageManager and toggles visibility", () => {
    const storage = new StorageManager("menu-test");
    const menu = new MenuBuilder({ storage });
    const onChange = vi.fn();
    menu.addSection({
      id: "general",
      title: "General",
      controls: [
        { type: "toggle", key: "autoHeal", label: "Auto Heal", defaultValue: false, onChange },
      ],
    });
    menu.mount();
    menu.open();
    expect(menu.isOpen()).toBe(true);
    const checkbox = document.querySelector<HTMLInputElement>('[data-sploop-control="autoHeal"]');
    expect(checkbox).not.toBeNull();
    checkbox!.click();
    expect(storage.get("menu:autoHeal", false)).toBe(true);
    expect(onChange).toHaveBeenCalledWith(true);
    menu.unmount();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ui.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/ui/{canvas-hook,overlay,hud,menu,index}.ts`**

Implement `CanvasHook` (creates a synced transparent overlay `<canvas>` stacked over the game canvas with `pointer-events: none`), `OverlayRenderer` (world/screen projection + all drawing primitives), `HudManager` (scoped DOM with `data-sploop-hud`, themes `dark`/`light`/`glass`, draggable widgets with saved positions, FPS/Ping/CPS/Keystrokes/Resources widgets, auto-dismissing toasts), and `MenuBuilder` (floating panel with tabs/sections, `toggle`/`slider`/`select`/`keybind`/`color`/`text`/`button`/`divider` controls bound to `StorageManager`). Guard all DOM operations cleanly when `document` is unavailable.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/ui.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui tests/ui.test.ts
git commit -m "feat(ui): add CanvasHook, OverlayRenderer, HudManager legit widgets, and MenuBuilder"
```

---

### Task 6: Bot, Math, Target Selector, State Machine & Command Router (`bot`)

**Files:**
- Create: `src/bot/math.ts`, `src/bot/target-selector.ts`, `src/bot/state-machine.ts`, `src/bot/commands.ts`, `src/bot/index.ts`
- Test: `tests/bot.test.ts`

**Interfaces:**
- Consumes: `EventBus` from `src/core`, `WorldState`, `Entity`, `ChatMessage` from `src/ws`
- Produces:
  - `Vec2` (`add`, `sub`, `scale`, `length`, `normalize`, `distanceTo`, `angleTo`, `dot`, `lerp`, `clone`, `static fromAngle`)
  - `GameMath` (`normalizeAngle`, `angleDiff`, `predictPosition`, `circlesOverlap`, `computeAvoidanceVector`)
  - `TargetFilter`, `TargetSelector` (`constructor(world: WorldState)`, `select(filter?)`, `selectAll(filter?)`)
  - `StateConfig<C>`, `StateMachine<C>` (`addState`, `setState`, `getCurrentState`, `tick(dt, ctx)`, `stop()`)
  - `CommandPermission`, `CommandDefinition`, `CommandRouter` (`constructor(options)`, `register(cmd)`, `unregister(name)`, `handleMessage(msg)`, `getHelpText()`)

- [ ] **Step 1: Write failing tests for `bot` in `tests/bot.test.ts`**

```ts
import { describe, it, expect, vi } from "vitest";
import { EventBus } from "../src/core/index.js";
import { WorldState } from "../src/ws/index.js";
import { Vec2, GameMath, TargetSelector, StateMachine, CommandRouter } from "../src/bot/index.js";

describe("bot", () => {
  it("Vec2 and GameMath compute distances, angle diffs, lead prediction, and obstacle avoidance", () => {
    const a = new Vec2(0, 0);
    const b = new Vec2(3, 4);
    expect(a.distanceTo(b)).toBe(5);
    expect(GameMath.angleDiff(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);

    const predicted = GameMath.predictPosition(new Vec2(100, 0), new Vec2(0, 10), 100, new Vec2(0, 0));
    expect(predicted.y).toBeGreaterThan(0);

    const avoid = GameMath.computeAvoidanceVector(new Vec2(0, 0), [{ x: 10, y: 0, radius: 15 }], 5);
    expect(avoid.x).toBeLessThan(0);
  });

  it("TargetSelector filters clanmates/range and sorts by nearest or lowestHealth", () => {
    const world = new WorldState(new EventBus());
    world.setLocalPlayer({ id: 1, x: 0, y: 0, clanId: "ally" });
    world.upsertEntity({ id: 2, type: "player", x: 50, y: 0, health: 100, maxHealth: 100, clanId: "ally" });
    world.upsertEntity({ id: 3, type: "player", x: 120, y: 0, health: 30, maxHealth: 100, clanId: "foe" });
    world.upsertEntity({ id: 4, type: "player", x: 80, y: 0, health: 90, maxHealth: 100 });

    const selector = new TargetSelector(world);
    expect(selector.select({ excludeClan: true, sortBy: "nearest" })?.id).toBe(4);
    expect(selector.select({ excludeClan: true, sortBy: "lowestHealth" })?.id).toBe(3);
  });

  it("StateMachine transitions cleanly with onEnter/onTick/onExit", () => {
    const trace: string[] = [];
    const fsm = new StateMachine<{ hp: number }>();
    fsm.addState({
      name: "combat",
      onEnter: () => trace.push("enter:combat"),
      onTick: (_dt, ctx) => (ctx.hp < 40 ? "heal" : undefined),
      onExit: () => trace.push("exit:combat"),
    });
    fsm.addState({
      name: "heal",
      onEnter: () => trace.push("enter:heal"),
      onTick: () => undefined,
    });
    fsm.setState("combat", { hp: 100 });
    fsm.tick(16, { hp: 30 });
    expect(fsm.getCurrentState()).toBe("heal");
    expect(trace).toEqual(["enter:combat", "exit:combat", "enter:heal"]);
  });

  it("CommandRouter parses prefixed chat commands and enforces sender permissions", () => {
    const handler = vi.fn();
    const router = new CommandRouter({ prefix: "!", localPlayerId: 1 });
    router.register({ name: "follow", permission: "self", description: "Follow target", handler });

    router.handleMessage({ senderId: 2, senderName: "Stranger", text: "!follow me", timestamp: Date.now() });
    expect(handler).not.toHaveBeenCalled();

    router.handleMessage({ senderId: 1, senderName: "Hero", text: "!follow Rival", timestamp: Date.now() });
    expect(handler).toHaveBeenCalledWith(["Rival"], expect.objectContaining({ senderId: 1 }));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/bot.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/bot/{math,target-selector,state-machine,commands,index}.ts`**

Implement `Vec2`, `GameMath`, `TargetSelector`, `StateMachine`, and `CommandRouter` (with cooldowns, help text generator, and `self`/`clan`/`whitelist`/`all` permission checks).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/bot.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/bot tests/bot.test.ts
git commit -m "feat(bot): add Vec2, GameMath, TargetSelector, StateMachine, and CommandRouter"
```

---

### Task 7: `SploopAPI` Facade, Browser Global Bundle, Examples, README & Build Verification

**Files:**
- Create: `src/client.ts`, `src/index.ts`, `src/global.ts`
- Create: `tests/client.test.ts`
- Create: `examples/legit-hud.ts`, `examples/macro-pack.ts`, `examples/bot-assistant.ts`
- Create: `README.md`

**Interfaces:**
- Consumes: All modules from `src/{core,data,ws,macros,ui,bot}`
- Produces:
  - `SploopAPIOptions`, `SploopAPI` (facade exposing `.events`, `.storage`, `.loop`, `.mods`, `.data`, `.packets`, `.codec`, `.socket`, `.world`, `.actions`, `.input`, `.keybinds`, `.macros`, `.canvas`, `.hud`, `.menu`, `.targets`, `.commands`, plus `start()`, `destroy()`, `isStarted()`)
  - `createSploopAPI(options?)`, `getDefaultAPI()`
  - `window.SploopAPI` namespace bundle (`dist/sploop-api.global.js`)

- [ ] **Step 1: Write failing integration tests for `SploopAPI` in `tests/client.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { createSploopAPI, getDefaultAPI, SploopAPI, Vec2, GameData } from "../src/index.js";

describe("SploopAPI facade", () => {
  it("instantiates, starts, and destroys safely in Node without browser globals", () => {
    const api = createSploopAPI({ namespace: "integration-test", autoMountUi: false });
    expect(api).toBeInstanceOf(SploopAPI);
    expect(api.isStarted()).toBe(false);
    api.start();
    expect(api.isStarted()).toBe(true);
    expect(api.data).toBeInstanceOf(GameData);
    expect(new Vec2(3, 4).length()).toBe(5);
    api.destroy();
    expect(api.isStarted()).toBe(false);
  });

  it("getDefaultAPI returns a lazy singleton without eagerly starting", () => {
    const a = getDefaultAPI();
    const b = getDefaultAPI();
    expect(a).toBe(b);
    expect(a.isStarted()).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/client.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/client.ts`, `src/index.ts`, and `src/global.ts`**

Wire all 6 subsystems together in `SploopAPI` (`start()` attaches `SocketHook`, `InputManager`, `LoopManager`, optional `CanvasHook`/`HudManager`/`MenuBuilder`, and bridges `loop.onTick` -> `mods.tick` & HUD metrics; `destroy()` cleanly unhooks/detaches everything). Export full public API from `src/index.ts` and browser namespace from `src/global.ts`.

- [ ] **Step 4: Write `examples/{legit-hud,macro-pack,bot-assistant}.ts` and `README.md`**

Include clear npm install + Tampermonkey `@require` instructions, quickstarts for legit HUD, macros, and bot state machines, runtime opcode override guide, and API reference.

- [ ] **Step 5: Run full verification (typecheck, all tests, production build, and `npm pack --dry-run`)**

Run: `npm run check && npm run build && npm pack --dry-run`
Expected: TypeScript check passes with 0 errors, all vitest suites pass, `dist/` contains `.mjs`, `.cjs`, `.d.ts`, subpath files, and `dist/sploop-api.global.js`, and `npm pack --dry-run` lists only `dist/`, `README.md`, `LICENSE`, and `package.json`.

- [ ] **Step 6: Commit**

```bash
git add src/client.ts src/index.ts src/global.ts tests/client.test.ts examples README.md
git commit -m "feat: wire SploopAPI facade, browser IIFE bundle, examples, and documentation"
```
