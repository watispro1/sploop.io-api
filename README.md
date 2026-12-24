# sploop.io-api (v2.1.0)

All-in-one, zero-dependency TypeScript SDK for building **Sploop.io** legit HUDs, keybind macros, canvas overlays, visual themes, sound alerts, and bot/automation mods — designed to be **effortless for beginners** and **first-try accurate for AI coding assistants**.

- **Docs & Interactive Mod Generator:** https://watispro1.github.io/sploop.io-api/
- **npm Package:** https://www.npmjs.com/package/sploop.io-api
- **AI Reference (`llms.txt`):** https://watispro1.github.io/sploop.io-api/llms.txt ([full version](https://watispro1.github.io/sploop.io-api/llms-full.txt))

---

## Build a Mod in 10 Lines (New in v2.0!)

### Option A: Tampermonkey / Violentmonkey (No Node.js needed)
```js
// ==UserScript==
// @name         My Sploop.io Mod
// @match        *://sploop.io/*
// @require      https://cdn.jsdelivr.net/npm/sploop.io-api@2.1.0/dist/sploop-api.global.js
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
import { createSploopAPI } from "sploop.io-api";

const api = createSploopAPI({ hudTheme: "glass" }).start();
api.presets.legitHud();
api.presets.autoHeal({ threshold: 70, itemName: "Cookie", soundAlert: true });
```

> Loading `sploop.io-api` has **zero side effects** until you call `api.start()`.

---

## Using AI to Code Mods?

`sploop.io-api` ships dedicated AI context files (`llms.txt`, `llms-full.txt`, and `AI_GUIDE.md`) right inside the npm package and on the docs website.
- Paste [llms.txt](https://watispro1.github.io/sploop.io-api/llms.txt) into **ChatGPT, Claude, Cursor, or Gemini** and describe the mod you want.
- See [AI_GUIDE.md](./AI_GUIDE.md) for copy-paste prompts.

---

## Everything Included in v2.0

| Module | Subpath Import | Key Classes & Features |
|---|---|---|
| **Presets *(New)*** | `sploop.io-api/presets` | 1-line `legitHud`, `autoHeal`, `quickPlace`, `hatSwapper`, `espOverlay`, `autoRespawn`, `combatBot` |
| **Core** | `sploop.io-api/core` | `ModBuilder` (`api.createMod`), `StatsTracker` (K/D, streaks, damage, peak gold), `EventBus`, `StorageManager`, `LoopManager`, `ModManager` |
| **Game Data** | `sploop.io-api/data` | `GameData` (weapons, hats, food, buildings, mobs, biomes, ranks — all runtime-extensible), `PacketRegistry` |
| **WebSocket & State** | `sploop.io-api/ws` | `SocketHook` (interceptors + clean teardown), `PacketCodec` (JSON/binary), `PacketDebugger` *(New)*, `WorldState` (auto ping RTT, enemies/teammates/mobs/distance), `GameActions` |
| **Keybinds & Macros** | `sploop.io-api/macros` | `InputManager` (CPS + `.closest()` chat typing guard), `KeybindManager` (combos, standalone modifiers, hold/toggle, persistence), cancellable `MacroEngine` |
| **UI, Audio & Theme** | `sploop.io-api/ui` | `HudManager` (7 draggable widgets incl. `stats` & `coords` + toasts), `MenuBuilder`, `CanvasHook`, `OverlayRenderer`, `SoundManager` *(New)*, `ThemeManager` *(New)* |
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
  .withMacro("spike", (b) => b.place(14).delay(45).selectItem(3), { cooldownMs: 120 })
  .withKeybind("spike-key", "KeyV", () => void api.macros.run("spike"))
  .register();
```

---

## Development

```bash
npm run typecheck   # TypeScript strict check
npm test            # Run all 40 Vitest tests
npm run build       # Build ESM, CJS, .d.ts, and dist/sploop-api.global.js
```

## License

MIT
