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

  it("can cleanly restart via destroy() -> start() and still track WorldState packets", () => {
    const api = createSploopAPI({ namespace: "restart-test", autoMountUi: false });
    api.start();
    api.destroy();
    api.start();

    const pkt = api.codec.decode(
      JSON.stringify([api.packets.getOpcode("SPAWN_ACK"), { id: 7, name: "Restarted", x: 1, y: 2 }]),
      "in",
    );
    api.events.emit("packet:in", pkt);
    expect(api.world.getLocalPlayer().name).toBe("Restarted");

    api.destroy();
  });

  it("exposes SploopAPI.VERSION and returns structured diagnostics from selfTest()", () => {
    expect(SploopAPI.VERSION).toBe("3.0.0");
    const api = createSploopAPI({ namespace: "selftest-check", autoMountUi: false, maxPps: 50 });
    api.start();

    const report = api.selfTest();
    expect(report.version).toBe("3.0.0");
    expect(report.started).toBe(true);
    expect(report.socketConnected).toBe(false);
    expect(report.serverUrl).toBeNull();
    expect(report.pps).toBe(0);
    expect(report.entitiesTracked).toBe(0);
    expect(report.biome).toBe("snow");
    expect(report.modsCount).toBe(0);
    expect(report.keybindsCount).toBeGreaterThanOrEqual(0);
    expect(report.macrosCount).toBe(0);

    api.destroy();
  });
});
