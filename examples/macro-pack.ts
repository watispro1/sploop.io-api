import { createSploopAPI } from "../src/index.js";

const api = createSploopAPI().start();

const spike = api.data.getItemByName("Spike")!;
const katana = api.data.getItemByName("Katana")!;
const berserker = api.data.getHatByName("Berserker")!;
const crystal = api.data.getHatByName("Crystal Gear")!;

api.macros.define(
  "quick-spike",
  (b) => b.place(spike.id).delay(45).selectItem(katana.id),
  { cooldownMs: 120, concurrency: "ignore" },
);

api.macros.define(
  "burst-swap",
  (b) => b.equipHat(berserker.id).attack().delay(90).stopAttack().equipHat(crystal.id),
  { cooldownMs: 250, concurrency: "restart" },
);

api.keybinds.register({
  id: "macro-spike",
  combo: "KeyV",
  mode: "press",
  description: "Quick spike placement",
  onTrigger: () => void api.macros.run("quick-spike"),
});

api.keybinds.register({
  id: "macro-burst",
  combo: "Shift+KeyR",
  mode: "press",
  description: "Berserker burst swap",
  onTrigger: () => void api.macros.run("burst-swap"),
});
