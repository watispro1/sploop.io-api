# sploop.io-api

All-in-one, zero-dependency TypeScript SDK for building **Sploop.io** mods, legit HUDs, keybind macros, canvas overlays, and bot/automation scripts.

Works both as a tree-shakeable npm package (ESM, CJS, TypeScript types, subpath imports) and as a single browser bundle for **Tampermonkey / Violentmonkey** via `@require`.

---

## Installation

### npm (Bundlers, Chrome Extensions, Node tooling)
```bash
npm install sploop.io-api
```

### Tampermonkey / Violentmonkey (`@require`)
```js
// ==UserScript==
// @name         My Sploop Mod
// @match        *://sploop.io/*
// @require      https://cdn.jsdelivr.net/npm/sploop.io-api/dist/sploop-api.global.js
// @grant        none
// ==/UserScript==

const api = window.SploopAPI.createSploopAPI({ hudTheme: "glass" }).start();
api.hud.enableWidget("fps");
api.hud.enableWidget("ping");
api.hud.toast("Mod loaded!");
```

> Loading the bundle never mutates `window.WebSocket` or the DOM until you explicitly call `api.start()`.

---

## Subsystems Included

| Module | Subpath Import | What it provides |
|---|---|---|
| **Core** | `sploop.io-api/core` | `EventBus`, `StorageManager` (namespaced `localStorage` + Node fallback + JSON export/import), `LoopManager` (`rAF` + FPS), `ModManager` (plugin lifecycle + error isolation) |
| **Game Data** | `sploop.io-api/data` | `GameData` (weapons, hats, food, buildings, mobs, biomes, ranks — all runtime-extensible), `PacketRegistry` (overridable packet opcodes) |
| **WebSocket & State** | `sploop.io-api/ws` | Non-destructive `SocketHook` with incoming/outgoing interceptors, pluggable JSON/binary `PacketCodec`, live `WorldState` store, high-level `GameActions` |
| **Keybinds & Macros** | `sploop.io-api/macros` | `InputManager` (keys, mouse, CPS counter, chat typing guard), `KeybindManager` (chords, press/hold/toggle, runtime rebinding, conflict detection), cancellable `MacroEngine` (steps, delays, cooldowns, concurrency modes) |
| **UI, HUD & Canvas** | `sploop.io-api/ui` | `CanvasHook` + `OverlayRenderer` (tracers, hitboxes, range rings, health bars, labels, crosshair, world/screen projection), `HudManager` (draggable FPS/Ping/CPS/Keystrokes/Resources widgets + toasts + dark/light/glass themes), `MenuBuilder` (floating settings panel) |
| **Bot & Math** | `sploop.io-api/bot` | `Vec2`, `GameMath` (angle diff, lead prediction, obstacle avoidance), `TargetSelector`, tick-driven `StateMachine`, chat `CommandRouter` |

---

## Quickstarts

### 1. Legit HUD & Settings Menu
```ts
import { createSploopAPI } from "sploop.io-api";

const api = createSploopAPI({ hudTheme: "glass", menuToggleKey: "ShiftRight" }).start();
api.hud.enableWidget("fps");
api.hud.enableWidget("cps");
api.hud.enableWidget("keystrokes");

api.menu.addSection({
  id: "hud",
  title: "HUD",
  controls: [
    {
      type: "select",
      key: "theme",
      label: "Theme",
      options: ["glass", "dark", "light"],
      defaultValue: "glass",
      onChange: (t) => api.hud.setTheme(t as "glass" | "dark" | "light"),
    },
  ],
});
```

### 2. Macros & Keybinds (Chat-Safe)
```ts
import { createSploopAPI } from "sploop.io-api";

const api = createSploopAPI().start();
const spike = api.data.getItemByName("Spike")!;
const katana = api.data.getItemByName("Katana")!;

api.macros.define(
  "quick-spike",
  (b) => b.place(spike.id).delay(45).selectItem(katana.id),
  { cooldownMs: 120, concurrency: "ignore" },
);

api.keybinds.register({
  id: "spike-key",
  combo: "KeyV",
  mode: "press",
  onTrigger: () => void api.macros.run("quick-spike"),
});
```

### 3. Bot State Machine & Chat Commands
```ts
import { createSploopAPI, StateMachine, Vec2 } from "sploop.io-api";

const api = createSploopAPI({ commandPrefix: "!" }).start();

const fsm = new StateMachine<typeof api>().addState({
  name: "combat",
  onTick(_dt, ctx) {
    const enemy = ctx.targets.select({ types: ["player"], excludeClan: true, maxRange: 400 });
    if (!enemy) return;
    const me = ctx.world.getLocalPlayer();
    const angle = new Vec2(me.x, me.y).angleTo(enemy);
    ctx.actions.aim(angle);
    ctx.actions.attack(angle);
  },
});
fsm.setState("combat", api);
```

### 4. Adapting to Sploop.io Protocol Updates
All opcodes, binary codecs, and DOM selectors are overridable at runtime without waiting for a library update:
```ts
api.packets.override({ ATTACK: 19, EQUIP_HAT: 24 });
api.codec.registerEncoder("ANGLE", (opcode, payload) => {
  const { angle } = payload as { angle: number };
  return new Uint8Array([opcode, Math.round(angle * 40) & 0xff]);
});
```

---

## Development

```bash
npm run typecheck   # TypeScript strict check
npm test            # Run all Vitest suites
npm run build       # Build ESM, CJS, .d.ts, and dist/sploop-api.global.js
```

## License

MIT
