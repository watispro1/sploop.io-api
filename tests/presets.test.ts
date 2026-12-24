// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest";
import { createSploopAPI } from "../src/index.js";

describe("Presets & ModBuilder", () => {
  it("presets.autoHeal triggers healing when player health drops below threshold", () => {
    const api = createSploopAPI({ namespace: "preset-heal-test", autoMountUi: false }).start();
    const placeSpy = vi.spyOn(api.actions, "placeItem").mockReturnValue(true);

    const heal = api.presets.autoHeal({ threshold: 70, itemName: "Apple", cooldownMs: 0 });
    api.world.setLocalPlayer({ id: 1, health: 100, alive: true });
    api.events.emit("player:damage", { previous: 100, current: 55, delta: 45 });
    api.world.setLocalPlayer({ health: 55 });
    api.events.emit("player:damage", { previous: 100, current: 55, delta: 45 });

    expect(placeSpy).toHaveBeenCalledWith(api.data.getItemByName("Apple")!.id);
    heal.destroy();
    api.destroy();
  });

  it("presets.quickPlace binds a key and executes the placement + switch-back macro", async () => {
    const api = createSploopAPI({ namespace: "preset-qp-test", autoMountUi: false }).start();
    const placeSpy = vi.spyOn(api.actions, "placeItem").mockReturnValue(true);
    const selectSpy = vi.spyOn(api.actions, "selectItem").mockReturnValue(true);

    const qp = api.presets.quickPlace({
      key: "KeyV",
      itemName: "Spike",
      switchBackTo: "Katana",
      delayMs: 10,
      cooldownMs: 0,
    });

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV" }));
    await new Promise((r) => setTimeout(r, 30));

    expect(placeSpy).toHaveBeenCalledWith(api.data.getItemByName("Spike")!.id, undefined);
    expect(selectSpy).toHaveBeenCalledWith(api.data.getItemByName("Katana")!.id);
    qp.destroy();
    api.destroy();
  });

  it("presets.hatSwapper equips hats on hotkeys and presets.autoRespawn respawns on death", async () => {
    const api = createSploopAPI({ namespace: "preset-hat-test", autoMountUi: false }).start();
    const equipSpy = vi.spyOn(api.actions, "equipHat").mockReturnValue(true);
    const spawnSpy = vi.spyOn(api.actions, "spawn").mockReturnValue(true);

    const hats = api.presets.hatSwapper({
      binds: { KeyB: "Berserker", KeyC: "Crystal Gear" },
    });
    const respawn = api.presets.autoRespawn({ name: "AutoHero", delayMs: 10 });

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyB" }));
    expect(equipSpy).toHaveBeenCalledWith(api.data.getHatByName("Berserker")!.id);

    api.events.emit("player:death", {});
    await new Promise((r) => setTimeout(r, 30));
    expect(spawnSpy).toHaveBeenCalledWith("AutoHero", 0);

    hats.destroy();
    respawn.destroy();
    api.destroy();
  });

  it("api.createMod fluent builder registers settings, keybinds, macros, and cleans up on unregister", () => {
    const api = createSploopAPI({ namespace: "builder-test", autoMountUi: false }).start();
    const onKey = vi.fn();

    const handle = api
      .createMod("my-mod", "My Mod", "1.0.0")
      .description("Test fluent mod")
      .withSetting("enabled", true)
      .withKeybind("ping", "KeyP", onKey)
      .withMacro("hello", (b) => b.chat("hi"))
      .register();

    expect(api.mods.isEnabled("my-mod")).toBe(true);
    expect(api.macros.listMacros()).toContain("hello");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyP" }));
    expect(onKey).toHaveBeenCalledTimes(1);

    handle.unregister();
    expect(api.macros.listMacros()).not.toContain("hello");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyP" }));
    expect(onKey).toHaveBeenCalledTimes(1);

    api.destroy();
  });
});
