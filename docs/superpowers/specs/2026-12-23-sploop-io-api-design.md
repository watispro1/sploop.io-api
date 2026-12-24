# Design Document: `sploop.io-api` — All-in-One Sploop.io Modding, Macro & Bot SDK

**Date:** 2026-12-23
**Repository:** `watispro1/sploop.io-api`
**Package Name:** `sploop.io-api` (verified available on npm; can be changed before publish)

---

## 1. Intent & Why

Developers who build mods, HUDs, macros, and automation scripts for Sploop.io typically have to reinvent the same low-level browser plumbing every time: intercepting WebSockets, tracking entities and player stats, wiring hotkeys without interfering with in-game chat, building draggable settings panels, hooking the canvas render loop, and maintaining item/weapon/hat ID tables.

`sploop.io-api` is an all-in-one, modular TypeScript SDK published to npm that provides these building blocks out of the box. Whether someone installs it in a bundled project (Vite/esbuild/Chrome extension) or loads its prebuilt browser bundle via Tampermonkey/Violentmonkey `@require`, they get a cohesive, well-typed toolkit for building **legit mods**, **regular mods/macros**, and **bot/automation mods**.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **One install, rich toolkit:** Cover legit HUD/UI mods, keybinds & macros, WebSocket/world-state tracking, canvas overlays, game data catalogs, and bot/math utilities in a single package.
- **Dual distribution:** Work seamlessly via `npm install sploop.io-api` (ESM + CJS + full TypeScript types + subpath imports) *and* via a single minified browser global (`window.SploopAPI`) usable from jsDelivr/unpkg in Tampermonkey/Violentmonkey `@require`.
- **Resilient to game updates:** All packet opcodes, item/weapon/hat IDs, and selectors are data-driven and overridable at runtime so modders can patch around Sploop.io updates without waiting for a new package release.
- **Clean ergonomics & zero runtime dependencies:** Lightweight, fast-loading, and safe to import in Node.js (for tooling, testing, or SSR) without crashing when `window`/`document` are absent.
- **Ready for npm:** Complete `package.json` metadata, build pipeline, automated tests, documentation, and working examples ready to publish to the npm registry.

### Non-Goals
- Running a headless Sploop.io game server or reverse-engineered server emulator.
- Shipping a pre-built end-user cheat client; this is a *developer API/SDK* with clean examples.
- Supporting legacy IE or non-ESM-era build toolchains (target modern browsers ES2020+ and Node 18+).

### Anti-Goals (Explicitly Out of Scope)
- **No CAPTCHA / anti-bot bypasses:** Must never include CAPTCHA solvers, Turnstile/reCAPTCHA bypasses, or anti-bot evasion code.
- **No server abuse / flooding:** Must not include multi-connection DDoS, packet-flooding, or proxy-scraping tools.
- **No breaking the host page:** Hooks (WebSocket, Canvas, `requestAnimationFrame`, DOM) must be non-destructive, idempotent, and cleanly detachable (`destroy()`).

---

## 3. Constraints

- **Browser-first runtime, Node-safe imports:** Core logic, math, state tracking, data catalogs, macro scheduling, and packet codecs must run in both browser and Node.js (for unit testing and tooling). Browser-only hooks (`WebSocket`, `Canvas`, DOM HUD) must gracefully guard against missing browser globals.
- **Zero runtime dependencies:** Keeps the Tampermonkey `@require` bundle small and eliminates supply-chain bloat.
- **Strict TypeScript:** Full `.d.ts` declarations for every public class, event payload, and config option.
- **npm publishing auth:** Publishing to npm requires the user's npm account/token (`npm login` or `NPM_TOKEN`), which is handled at publish time rather than hardcoded in the repo.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs |
|---|---|---|
| **1. All-in-One Modular SDK (Selected)** | Single TypeScript npm package with tree-shakeable subpath exports (`sploop.io-api`, `/core`, `/ws`, `/macros`, `/ui`, `/bot`, `/data`) plus a prebuilt `window.SploopAPI` browser IIFE bundle. | Slightly larger codebase to organize, but one `npm install` or one `@require` URL gives modders everything with zero wiring friction. |
| **2. Split Multi-Package Suite (Monorepo)** | Separate scoped packages (`@sploop/core`, `@sploop/ws`, `@sploop/macros`, `@sploop/ui`, `@sploop/bot`). | Smallest per-feature install, but high publishing/versioning overhead and awkward for userscript authors who want a single `@require`. |
| **3. Thin Runtime + CLI Scaffolder** | Focus on a `create-sploop-mod` generator outputting boilerplate Tampermonkey scripts around a minimal helper. | Easy for beginners, but weak as a composable npm library (a CLI can always be layered onto Option 1 later). |

**Decision:** The user selected **Option 1 (All-in-One Modular SDK)**.

---

## 5. System Architecture & Subsystems

*Note: The user handed over the detailed module design ("I honestly don't know, I picture people building bot mods, regular mods, legit mods etc."). The architecture and subsystem choices below are our engineering calls.*

### 5.1 Core Runtime & Mod Lifecycle (`core`)
- **`SploopAPI` (facade & entry point):** Instantiable class (`new SploopAPI(options)`) plus a `createSploopAPI(options?)` factory and a lazy `getDefaultAPI()` singleton helper. Coordinates all subsystems and exposes `start()` and `destroy()` for clean teardown. Loading the package never eagerly mutates `window.WebSocket` or the DOM until `api.start()` is called.
- **`EventBus`:** Strongly-typed pub/sub (`on`, `once`, `off`, `emit`, `clear`) covering lifecycle events (`ready`, `tick`, `render`), socket events (`socket:open`, `socket:close`, `packet:in`, `packet:out`), game state events (`player:spawn`, `player:death`, `player:damage`, `entity:add`, `entity:remove`, `chat:message`, `leaderboard:update`), and macro/input events.
- **`ModManager`:** Plugin registry allowing developers to structure mods cleanly as `{ id, name, version, description?, defaultSettings?, onInit?, onEnable?, onDisable?, onTick?, onRender?, onDestroy? }`. Supports enable/disable toggling, per-mod isolated settings, and error isolation (one mod throwing does not crash other mods).
- **`StorageManager`:** Namespaced persistence backed by `localStorage` with automatic in-memory fallback when `localStorage` is unavailable (Node/tests/private mode). Supports typed `get`/`set`/`remove`/`reset`, default merging, change subscriptions, and JSON export/import for sharing mod configs.
- **`LoopManager`:** Wraps `requestAnimationFrame` (with timer fallback in Node) to provide `dt` (delta time), rolling FPS calculation, ordered tick/render subscribers, and pause/resume.

### 5.2 Game Data & Protocol Catalog (`data`)
- **Typed Game Catalog (`GameData`):** Public Sploop.io reference defaults (weapons, hats, items, buildings, mobs, biomes, ranks) + runtime override/extend API (`registerItem`, `registerHat`, `patchOpcodes`) covering:
  - **Weapons** (Tool Hammer, Sword, Spear, Katana, Great Axe, Stick, Bow, Crossbow, Musket, etc.) with id, category, damage, range, speed, and slot info.
  - **Hats & Gear** (Bush, Berserker, Jungle, Crystal, Spike, Immunity, Boost, Apple, Scythe/Demolist, etc.) with id, cost, and effect tags.
  - **Placeables & Resources** (Food/Apple/Cookie, Walls, Spikes, Windmills, Traps, Boost Pads, Turrets, Teleporters, Platforms) with id, category, and resource costs.
  - **Entities, Mobs, Biomes & Ranks:** Typed enums/maps for animals/bosses, biome names/colors, and leaderboard ranks.
- **Configurable Packet Map (`PacketRegistry`):** Maps logical packet names (`SPAWN`, `MOVE`, `ANGLE`, `ATTACK`, `SELECT_ITEM`, `PLACE`, `EQUIP_HAT`, `CHAT`, `CLAN_CREATE`, `CLAN_JOIN`, `CLAN_LEAVE`, `UPGRADE`, `PING`, `UPDATE_ENTITIES`, `UPDATE_HEALTH`, `UPDATE_RESOURCES`, `LEADERBOARD`, etc.) to numeric opcodes, fully overridable at runtime via `api.packets.override(...)` in case Sploop.io changes opcodes.

### 5.3 WebSocket Hook, Packet Codec & World State (`ws`)
- **Pluggable Reference Protocol Strategy *(architect's call)*:** Because Sploop.io's live client obfuscates and periodically rotates its binary protocol, `sploop.io-api` ships clean, documented, self-contained **reference codecs** (supporting both JSON array/object frames and binary `Uint8Array`/`DataView` frames) and configurable DOM selectors (`#game-canvas`, `#chat`, etc., overridable in `SploopAPIOptions`) rather than hardcoded reverse-engineered obfuscated client internals. Modders can immediately use the built-in codecs/selectors and patch any opcode, binary layout, or DOM selector at runtime via `api.packets.override(...)`, `api.codec.register(...)`, and `options.selectors`.
- **`SocketHook`:** Non-destructive proxy around `window.WebSocket` (or a custom WebSocket constructor injected for testing).
  - Intercepts outgoing `send()` and incoming `message` events.
  - Supports **interceptors/middleware** that can inspect, transform, or cancel (`return null` / `cancel()`) packets before they are sent or delivered to the game.
  - Tracks active socket instance, connection state, server URL, and exposes `sendPacket(type, payload)` / `sendRaw(data)`.
  - Clean `unhook()` restores the original `WebSocket` constructor.
- **`PacketCodec`:** Pluggable encoder/decoder supporting both JSON string frames and binary (`Uint8Array` / `ArrayBuffer`) frames. Ships with clean default reference codecs for all logical packet types and allows registering custom codecs per opcode.
- **`WorldState`:** Reactive in-memory model updated automatically from decoded packets (and also manually updatable for custom integrations/tests):
  - `connected`, `serverUrl`, `ping` (measured RTT)
  - `localPlayer`: `{ id, name, x, y, vx, vy, angle, health, maxHealth, alive, resources: { food, wood, stone, gold }, activeItemId, activeHatId, clanId, kills }`
  - `entities`: `Map<number, Entity>` (players, buildings, mobs, projectiles) with query helpers (`getPlayers()`, `getEnemies()`, `getBuildings()`, `getNearestEntity(...)`)
  - `leaderboard`: ordered array of `{ id, name, score, rank }`
  - `chatHistory`: bounded ring buffer of recent chat messages
- **`GameActions`:** High-level action methods (`move`, `stopMove`, `aim`, `attack`, `stopAttack`, `selectItem`, `placeItem`, `equipHat`, `buyHat`, `upgrade`, `sendChat`, `createClan`, `joinClan`, `leaveClan`) that encode and send packets through `SocketHook` + `PacketRegistry`.

### 5.4 Input, Keybind & Macro Engine (`macros`)
- **`InputManager`:** Tracks keyboard state (`isKeyDown`), mouse screen/world coordinates, mouse buttons, rolling **CPS (clicks per second)** counter (left/right click), and **typing guard** (`isTypingInInput()` checks `INPUT`, `TEXTAREA`, `contentEditable`, and configurable chat selectors so hotkeys/macros never fire while chatting).
- **`KeybindManager`:**
  - Supports single keys (`"KeyV"`), modifier combos (`"Shift+KeyR"`, `"Ctrl+KeyE"`), and mouse buttons (`"Mouse2"`).
  - Modes: `press` (fires once on keydown), `hold` (fires on down + up, or repeats while held), `toggle` (flips boolean state on press).
  - Runtime rebinding (`rebind(id, newCombo)`), conflict detection, enable/disable, and automatic persistence via `StorageManager`.
- **`MacroEngine`:**
  - Declarative step builder: `api.macros.define("quick-spike", builder => builder.selectItem(...).attack().delay(40).selectItem(...))`.
  - Built-in step primitives: `action(fn)`, `delay(ms)`, `repeat(count, fn)`, `waitUntil(predicate, timeoutMs)`, plus shortcuts (`selectItem`, `equipHat`, `attack`, `stopAttack`, `place`, `aim`, `chat`).
  - Per-macro cooldowns, concurrency policies (`ignore` if running, `restart` canceling current run, `queue`), `cancel(name)` / `cancelAll()`, and execution events.

### 5.5 Canvas Overlay, Legit HUD & Settings Menu (`ui`)
- **`CanvasHook` & `OverlayRenderer`:**
  - Safely hooks into a target `<canvas>` (or creates a synced transparent overlay `<canvas>` stacked above the game canvas, avoiding fragile monkey-patching of internal game draw calls while also supporting 2D context hooks).
  - Drawing primitives: `drawLine` / `drawTracer`, `drawCircle` / `drawRangeRing`, `drawRect` / `drawHitbox`, `drawHealthBar`, `drawLabel` (outlined text), `drawCrosshair`, and `worldToScreen` / `screenToWorld` coordinate transforms using camera position + zoom.
- **`HudManager` (Legit Mod Widgets):**
  - Scoped/isolated DOM container (`pointer-events: none` wrapper, draggable individual widgets with saved positions).
  - Built-in optional widgets: **FPS counter**, **Ping display**, **CPS counter**, **Keystrokes visualizer** (WASD + Space + LMB/RMB), **Resource/Item counter**, and **Toast notifications** (`api.ui.toast("Macro enabled")`).
  - Built-in themes: `dark`, `light`, `glass` (transparent), plus custom CSS variable overrides.
- **`MenuBuilder` (Mod Settings UI):**
  - Declarative floating settings panel toggled by hotkey (default `RightShift` or configurable) with tabs/sections for registered mods.
  - Controls: `toggle`, `slider`, `select`, `keybind` (click-to-capture), `color`, `text`, `button`, and `divider/header`.
  - Automatically binds to `StorageManager` so user changes persist immediately and trigger live callbacks.

### 5.6 Bot, Math & Chat Command Utilities (`bot`)
- **`Vec2` & `GameMath`:** Immutable/chainable 2D vector ops (`add`, `sub`, `scale`, `normalize`, `length`, `distanceTo`, `angleTo`, `dot`, `lerp`), angle normalization (`normalizeAngle`, `angleDiff`), target lead prediction (`predictPosition(targetPos, targetVel, projectileSpeed, origin)`), and circle-circle collision/avoidance vector calculation.
- **`TargetSelector`:** Composable query over `WorldState` entities (filter by type, exclude self & clanmates, max range, sort by `nearest`, `lowestHealth`, or custom scorer).
- **`StateMachine`:** Lightweight finite state machine (`addState`, `setState`, `tick(dt, ctx)`) with `onEnter`, `onTick`, `onExit`, and conditional transitions — ideal for writing clean bot behaviors (e.g., `idle` -> `gather` -> `combat` -> `heal` -> `flee`).
- **`CommandRouter`:** Parses incoming chat messages from `WorldState`/`EventBus` using a configurable prefix (default `!`), supports typed/positional args, help text generation, cooldowns, and sender filters (`self`, `clan`, `whitelist`, `all`).

### 5.7 Packaging, Build & Publishing
- **Browser IIFE Global Shape *(architect's call)*:** `dist/sploop-api.global.js` assigns the **module namespace object** to `window.SploopAPI` (e.g. `SploopAPI.createSploopAPI()`, `new SploopAPI.SploopAPI()`, `SploopAPI.getDefaultAPI()`, `SploopAPI.Vec2`, `SploopAPI.StateMachine`, `SploopAPI.GameData`). Loading the `@require` script has zero side effects until the userscript calls `api.start()`.
- **Build tool:** `tsup` (esbuild-backed) producing:
  - `dist/index.mjs` + subpath entry points (`core`, `data`, `ws`, `macros`, `ui`, `bot`)
  - `dist/index.cjs`
  - `dist/index.d.ts` (and subpath `.d.ts`)
  - `dist/sploop-api.global.js` (minified browser IIFE exposing `window.SploopAPI` for Tampermonkey/Violentmonkey `@require`)
- **Testing:** `vitest` + `happy-dom` (or `jsdom`) for full unit & integration tests across every subsystem (EventBus, ModManager, Storage, PacketCodec, SocketHook, WorldState, Keybinds, MacroEngine, OverlayRenderer, HudManager, MenuBuilder, Vec2/GameMath, StateMachine, CommandRouter).
- **Examples & Docs:**
  - `README.md` with installation (npm + Tampermonkey `@require`), quickstart snippets, and full API reference.
  - `examples/legit-hud.ts`, `examples/macro-pack.ts`, `examples/bot-assistant.ts`.
- **Publishing:** `package.json` configured with `"name": "sploop.io-api"`, `"version": "1.0.0"`, `"license": "MIT"`, `"exports"` map, `"files": ["dist", "README.md", "LICENSE"]`, and `"prepublishOnly": "npm run check && npm run build"`.

---

## 6. What's Left to the Builder

- Exact internal file layout inside `src/` (as long as public entry points and subpath exports match Section 5.7).
- Exact visual styling, colors, and transitions of the default HUD widgets and `MenuBuilder` themes.
- Exact test file organization and mock WebSocket/Canvas helper implementation.
- Exact default opcode numbers in `PacketRegistry` (documented clearly as defaults that can be overridden via `api.packets.override(...)`).
