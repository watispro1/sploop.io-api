# sploop.io-api (v3.0.0)

Official-grade, zero-dependency TypeScript SDK for building **Sploop.io** legit HUDs, keybind macros, canvas overlays, visual themes, sound alerts, and bot/automation mods — designed to be **effortless for beginners**, **battle-tested against real Sploop.io wire protocol**, and **first-try accurate for AI coding assistants**.

- **Docs & Interactive Mod Generator:** https://watispro1.github.io/sploop.io-api/
- **npm Package:** https://www.npmjs.com/package/sploop.io-api
- **AI Reference (`llms.txt`):** https://watispro1.github.io/sploop.io-api/llms.txt ([full version](https://watispro1.github.io/sploop.io-api/llms-full.txt))

---

## Build a Mod in 10 Lines

### Option A: Tampermonkey / Violentmonkey (No Node.js needed)
```js
// ==UserScript==
// @name         My Sploop.io Mod
// @match        *://sploop.io/*
// @require      https://cdn.jsdelivr.net/npm/sploop.io-api@3.0.0/dist/sploop-api.global.js
// @grant        none
// ==/UserScript==

const api = window.SploopAPI.createSploopAPI({ hudTheme: "glass" }).start();

api.presets.legitHud({ widgets: ["fps", "ping", "cps", "keystrokes", "stats"] });
api.presets.quickPlace({ key: "KeyV", itemName: "Spike", switchBackTo: "Katana" });
api.presets.hatSwapper({ binds: { KeyB: "Berserker", KeyC: "Crystal Gear" }, toast: true });
api.theme.setTransparentUi(true);
api.theme.setCustomCrosshair("tactical", "#52c47d", 12);
```

### Option B: npm (TypeScript / Bundlers / Chrome Extensions)
```bash
npm install sploop.io-api
```
```ts
import { createSploopAPI, Hats, ItemSlot } from "sploop.io-api";

const api = createSploopAPI({ hudTheme: "glass", maxPps: 60 }).start();
api.presets.legitHud();
api.presets.autoHeal({ threshold: 70, itemName: "Cookie", soundAlert: true });

// Real wire-accurate helpers in v3.0:
api.actions.equipHat(Hats.BERSERKER, { buyIfUnowned: true });
api.actions.placeSlot(ItemSlot.SPIKE, 0, { restoreWeapon: true });
console.log(api.selfTest());
```

> Loading `sploop.io-api` has **zero side effects** until you call `api.start()`.

---

## What's New in v3.0.0 (Official-Grade Overhaul)

- **Real Sploop.io Wire IDs (`sploop.io-api/data`):** Exact server IDs for weapons (`Katana: 17`, `Naginata: 28`, `Musket: 4`, `Scythe: 57`), hats (`Hats.BUSH`..`Hats.PUMPKIN`, `HAT_COOLDOWN_MS = 1500`), hotbar slots (`ItemSlot.PRIMARY`..`ItemSlot.TURRET`), `RawEntityType`, `UPGRADE_PATHS`, and `getBiomeAt(y)`.
- **Bulletproof `SocketHook`:** Hooks both `WebSocket.prototype.send` and the constructor (never misses sockets opened before your script ran), filters to Sploop.io game servers via `isSploopGameSocketUrl`, decodes `Blob` frames, and enforces a built-in PPS rate limiter (`maxPps`, default `60`).
- **Smarter `WorldState` & `GameActions`:** Smoothed entity velocity (`vx`/`vy`), `itemBar`/`mainWeapon`, `ownedHats`, `clanMembers`, `isAlly(entity)` (including building ownership via `sid`), `getBiome()`, `selectSlot()`/`restoreWeapon()`/`placeSlot()`, and 1.5s hat cooldown + `buyIfUnowned` support.
- **Shadow DOM UI Isolation:** `HudManager` and `MenuBuilder` mount inside an open `ShadowRoot` by default (`useShadowDom: true`, accessible via `getRoot()`), preventing Sploop.io CSS from breaking your mod UI.
- **Built-in Diagnostics:** Call `api.selfTest()` anytime for a structured `SelfTestReport` (version, socket state, PPS, tracked entities, biome, ping, FPS, loaded mods).

---

## Using AI to Code Mods?

`sploop.io-api` ships dedicated AI context files (`llms.txt`, `llms-full.txt`, and `AI_GUIDE.md`) right inside the npm package and on the docs website.
- Paste [llms.txt](https://watispro1.github.io/sploop.io-api/llms.txt) into **ChatGPT, Claude, Cursor, or Gemini** and describe the mod you want.
- See [AI_GUIDE.md](./AI_GUIDE.md) for copy-paste prompts.

---

## Everything Included

| Module | Subpath Import | Key Classes & Features |
|---|---|---|
| **Presets** | `sploop.io-api/presets` | 1-line `legitHud`, `autoHeal`, `quickPlace`, `hatSwapper`, `espOverlay`, `autoRespawn`, `combatBot` |
| **Core** | `sploop.io-api/core` | `ModBuilder` (`api.createMod`), `StatsTracker` (K/D, streaks, damage, peak gold), `EventBus`, `StorageManager`, `LoopManager`, `ModManager` |
| **Game Data** | `sploop.io-api/data` | `GameData`, `ItemSlot`, `Hats`, `HAT_COOLDOWN_MS`, `RawEntityType`, `UPGRADE_PATHS`, `getBiomeAt`, `PacketRegistry` |
| **WebSocket & State** | `sploop.io-api/ws` | `SocketHook` (prototype hook + `Blob` + PPS limiter), `PacketCodec` (binary default), `PacketDebugger`, `WorldState` (velocity, `isAlly`, `getBiome`, `itemBar`), `GameActions` (`placeSlot`, `restoreWeapon`, `hatReady`) |
| **Keybinds & Macros** | `sploop.io-api/macros` | `InputManager` (CPS + `.closest()` chat typing guard), `KeybindManager` (combos, standalone modifiers, hold/toggle, persistence), cancellable `MacroEngine` |
| **UI, Audio & Theme** | `sploop.io-api/ui` | Shadow DOM `HudManager` (7 draggable widgets + toasts) & `MenuBuilder`, `CanvasHook`, `OverlayRenderer`, `SoundManager`, `ThemeManager` |
| **Bot & Math** | `sploop.io-api/bot` | `Vec2`, `GameMath` (lead prediction, obstacle avoidance), `TargetSelector`, `StateMachine`, `CommandRouter` |

---

## Fluent Mod Builder Example

```ts
api.createMod("my-pack", "My Pack", "1.0.0")
  .description("Stats HUD + quick spike + sound alerts")
  .withHud("fps", "ping", "stats", "coords")
  .withSetting("autoSound", true, {
    type: "toggle",
    key: "autoSound",
    label: "Kill Sound",
    defaultValue: true,
  })
  .withMacro("spike", (b) => b.place(18).delay(45).selectItem(17), { cooldownMs: 120 })
  .withKeybind("spike-key", "KeyV", () => void api.macros.run("spike"))
  .register();
```

---

## Development

```bash
npm run typecheck   # TypeScript strict check
npm test            # Run all 49 Vitest tests
npm run build       # Build ESM, CJS, .d.ts, and dist/sploop-api.global.js
```

## License

MIT
