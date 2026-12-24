// @vitest-environment happy-dom
import { describe, it, expect } from "vitest";
import { EventBus, StorageManager } from "../src/core/index.js";
import { PacketDebugger } from "../src/ws/index.js";
import { SoundManager, ThemeManager } from "../src/ui/index.js";

describe("PacketDebugger, SoundManager & ThemeManager", () => {
  it("PacketDebugger records, filters, summarizes, and exports packets", () => {
    const events = new EventBus<Record<string, unknown>>();
    const dbg = new PacketDebugger({ events, maxEntries: 50 });
    dbg.start();

    events.emit("packet:out", { type: "ATTACK", opcode: 4, direction: "out", payload: { active: true }, raw: "[4,{}]" });
    events.emit("packet:in", { type: "PONG", opcode: 110, direction: "in", payload: { rtt: 22 }, raw: "[110,{}]" });

    expect(dbg.getHistory().length).toBe(2);
    expect(dbg.getHistory({ direction: "in" }).length).toBe(1);
    expect(dbg.getHistory({ types: ["ATTACK"] }).length).toBe(1);
    expect(dbg.getStats().totalIn).toBe(1);
    expect(dbg.getStats().totalOut).toBe(1);
    expect(dbg.exportJSON()).toContain("ATTACK");

    dbg.clear();
    expect(dbg.getHistory().length).toBe(0);
    dbg.stop();
  });

  it("SoundManager manages volume/mute persistence and safely no-ops without AudioContext", () => {
    const storage = new StorageManager("sound-test");
    const sound = new SoundManager({ storage });
    sound.setVolume(0.4);
    expect(sound.getVolume()).toBe(0.4);
    sound.setMuted(true);
    expect(sound.isMuted()).toBe(true);
    expect(() => sound.play("kill")).not.toThrow();
    expect(() => sound.playBeep(440, 100)).not.toThrow();
  });

  it("ThemeManager injects scoped style tag for transparent UI, hideClutter, custom CSS, and cleans up on destroy", () => {
    const storage = new StorageManager("theme-test");
    const theme = new ThemeManager({ storage });
    theme.setTransparentUi(true);
    theme.setHideClutter(true);
    theme.setCustomCrosshair("tactical", "#52c47d", 14);
    theme.setCustomCss(".my-mod { opacity: 0.9; }");

    const styleEl = document.querySelector("style[data-sploop-theme]");
    expect(styleEl).not.toBeNull();
    expect(styleEl!.textContent).toContain(".my-mod");
    expect(theme.getCrosshairConfig().style).toBe("tactical");

    theme.destroy();
    expect(document.querySelector("style[data-sploop-theme]")).toBeNull();
  });
});
