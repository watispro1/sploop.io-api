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
