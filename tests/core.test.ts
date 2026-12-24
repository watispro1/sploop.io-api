import { describe, it, expect, vi } from "vitest";
import { EventBus, StorageManager, LoopManager, ModManager } from "../src/core/index.js";

describe("core", () => {
  it("EventBus delivers on/once/off and clears listeners", () => {
    const bus = new EventBus<{ ping: number; msg: string }>();
    const hits: number[] = [];
    const off = bus.on("ping", (n) => hits.push(n));
    bus.once("ping", (n) => hits.push(n * 10));
    bus.emit("ping", 2);
    bus.emit("ping", 3);
    off();
    bus.emit("ping", 4);
    expect(hits).toEqual([2, 20, 3]);
    expect(bus.listenerCount("ping")).toBe(0);
    bus.on("msg", () => {});
    bus.clear();
    expect(bus.listenerCount("msg")).toBe(0);
  });

  it("StorageManager falls back to memory without localStorage and supports export/import", () => {
    const store = new StorageManager("sploop-test");
    expect(store.get("volume", 0.5)).toBe(0.5);
    const changes: number[] = [];
    store.onChange<number>("volume", (v) => changes.push(v));
    store.set("volume", 0.8);
    expect(store.get("volume", 0.5)).toBe(0.8);
    expect(changes).toEqual([0.8]);
    const snapshot = store.exportJSON();
    store.reset();
    expect(store.get("volume", 0.5)).toBe(0.5);
    store.importJSON(snapshot);
    expect(store.get("volume", 0.5)).toBe(0.8);
  });

  it("LoopManager runs tick/render callbacks in Node without requestAnimationFrame and computes FPS", async () => {
    const loop = new LoopManager();
    let ticks = 0;
    let renders = 0;
    loop.onTick(() => {
      ticks++;
    });
    loop.onRender(() => {
      renders++;
    });
    loop.start();
    await new Promise((r) => setTimeout(r, 60));
    loop.stop();
    expect(ticks).toBeGreaterThan(0);
    expect(renders).toBeGreaterThan(0);
    expect(loop.getFps()).toBeGreaterThanOrEqual(0);
  });

  it("ModManager isolates errors so one throwing mod does not break others", () => {
    const bus = new EventBus<Record<string, unknown>>();
    const storage = new StorageManager("mods-test");
    const mods = new ModManager({ events: bus, storage });
    let healthyTicks = 0;
    const onError = vi.fn();
    bus.on("mod:error", onError);

    mods.register({
      id: "broken",
      name: "Broken",
      version: "1.0.0",
      onTick() {
        throw new Error("boom");
      },
    });
    mods.register({
      id: "healthy",
      name: "Healthy",
      version: "1.0.0",
      onTick() {
        healthyTicks++;
      },
    });

    mods.tick(16);
    expect(healthyTicks).toBe(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
