# Coding Sploop.io Mods with AI (`sploop.io-api`)

`sploop.io-api` is designed from the ground up so **ChatGPT, Claude, Cursor, Windsurf, GitHub Copilot, and Gemini** can write clean, working Sploop.io mods on the first try — even if you have never coded a mod before.

---

## Method 1: Copy-Paste Prompt (ChatGPT / Claude / Gemini)

1. Open [llms.txt](https://watispro1.github.io/sploop.io-api/llms.txt) (or click **"Copy AI Context"** on the [docs website](https://watispro1.github.io/sploop.io-api/)).
2. Paste this prompt into your AI chat:

```text
You are writing a Sploop.io browser mod using the npm package `sploop.io-api` v2.0.0.
Follow this exact API reference (do not invent methods outside it):

[PASTE CONTENTS OF llms.txt OR llms-full.txt HERE]

Build me a complete Tampermonkey userscript (.user.js) that:
1. <describe feature 1, e.g. shows FPS, Ping, CPS, and K/D stats with a glass theme>
2. <describe feature 2, e.g. places a Spike when I press V and switches back to Katana>
3. <describe feature 3, e.g. swaps to Berserker on B and Crystal Gear on C>
4. Adds a settings menu on RightShift to toggle each feature on/off.
```

3. Copy the generated `.user.js` script into **Tampermonkey** or **Violentmonkey** and reload `sploop.io`!

---

## Method 2: Cursor / Windsurf / Copilot (npm project)

Because `sploop.io-api` ships `llms.txt`, `llms-full.txt`, and full JSDoc-annotated `.d.ts` types directly inside `node_modules/sploop.io-api/`:

- **Cursor:** Add `@Docs` pointing to `https://watispro1.github.io/sploop.io-api/llms-full.txt`, or reference `node_modules/sploop.io-api/llms.txt` in chat.
- **Copilot / VS Code:** Autocomplete automatically reads all JSDoc `@example` blocks from `dist/*.d.ts`.

---

## Tips for Better AI-Generated Mods

- **Ask for Presets first:** Tell the AI *"Use `api.presets` where possible (`legitHud`, `quickPlace`, `hatSwapper`, `autoHeal`, `espOverlay`, `autoRespawn`, `combatBot`)."* That keeps your mod short, readable, and bug-free.
- **Ask for `api.createMod(...)`:** For custom behavior, tell the AI *"Wrap the mod in `api.createMod(...)` with settings in `api.menu`."*
- **Ask for Tampermonkey `@require`:** Tell the AI *"Output a single `.user.js` file using `@require https://cdn.jsdelivr.net/npm/sploop.io-api@2.0.0/dist/sploop-api.global.js`."*
