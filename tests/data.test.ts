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

  it("exposes real Sploop.io weapon/hat/slot/entity IDs, upgrade paths, and 10k map biomes", async () => {
    const mod = await import("../src/data/index.js");
    const data = new mod.GameData();

    expect(data.getItemByName("Katana")?.id).toBe(17);
    expect(data.getItemByName("Naginata")?.id).toBe(28);
    expect(data.getItemByName("Musket")?.id).toBe(4);
    expect(data.getItemByName("Scythe")?.id).toBe(57);
    expect(data.getItemByName("Sword")?.id).toBe(1); // alias for Stone Sword
    expect(data.getHatByName("Scuba Gear")?.id).toBe(9);
    expect(data.getHatByName("Demolist")?.id).toBe(11);
    expect(data.getHatByName("Pumpkin Hat")?.id).toBe(12);

    expect(mod.ItemSlot.SPIKE).toBe(4);
    expect(mod.ItemSlot.TRAP).toBe(7);
    expect(mod.Hats.BERSERKER).toBe(2);
    expect(mod.Hats.SCUBA).toBe(9);
    expect(mod.HAT_COOLDOWN_MS).toBe(1500);
    expect(mod.RawEntityType.PLAYER).toBe(0);
    expect(mod.RawEntityType.FIREBALL).toBe(29);
    expect(mod.PRIMARY_WEAPON_IDS.has(17)).toBe(true);
    expect(mod.SECONDARY_WEAPON_IDS.has(4)).toBe(true);
    expect(mod.UPGRADE_PATHS.katana_musket).toContain(17);
    expect(mod.getBiomeAt(1000)).toBe("snow");
    expect(mod.getBiomeAt(5000)).toBe("plains");
    expect(mod.getBiomeAt(8500)).toBe("river");
    expect(mod.getBiomeAt(9500)).toBe("desert");
  });
});
