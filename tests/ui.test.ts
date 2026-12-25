// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest";
import { StorageManager } from "../src/core/index.js";
import { OverlayRenderer, HudManager, MenuBuilder } from "../src/ui/index.js";

describe("ui", () => {
  it("OverlayRenderer converts world/screen coords and draws primitives onto a 2D context", () => {
    const ctx: any = {
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      canvas: { width: 1000, height: 800 },
    };
    const renderer = new OverlayRenderer(ctx);
    const screen = renderer.worldToScreen(150, 200, { x: 100, y: 200, zoom: 2 });
    expect(screen).toEqual({ x: 600, y: 400 });
    const world = renderer.screenToWorld(600, 400, { x: 100, y: 200, zoom: 2 });
    expect(world).toEqual({ x: 150, y: 200 });

    renderer.drawHealthBar(100, 100, 60, 8, 50, 100);
    renderer.drawCrosshair(500, 400);
    renderer.drawTracer(0, 0, 100, 100);
    renderer.drawLabel(10, 20, "Player");
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalled();
  });

  it("HudManager mounts isolated Shadow DOM widgets, updates metrics, shows toasts, and unmounts cleanly", () => {
    const storage = new StorageManager("hud-test");
    const hud = new HudManager({ storage });
    hud.mount();
    const host = document.querySelector("[data-sploop-hud]");
    expect(host).not.toBeNull();
    expect(host?.shadowRoot).not.toBeNull();
    expect(hud.getRoot()).toBe(host?.shadowRoot);

    hud.enableWidget("fps");
    hud.enableWidget("ping");
    hud.update({ fps: 144, ping: 32, cpsLeft: 12, cpsRight: 0 });
    // Isolated from light DOM
    expect(document.body.textContent).not.toContain("144");
    expect(hud.getRoot()?.textContent).toContain("144");
    expect(hud.getRoot()?.textContent).toContain("32");
    hud.toast("Hello Sploop");
    expect(hud.getRoot()?.textContent).toContain("Hello Sploop");
    hud.unmount();
    expect(document.querySelector("[data-sploop-hud]")).toBeNull();
  });

  it("MenuBuilder mounts in Shadow DOM, persists toggle/slider/select controls via StorageManager, and toggles visibility", () => {
    const storage = new StorageManager("menu-test");
    const menu = new MenuBuilder({ storage });
    const onChange = vi.fn();
    menu.addSection({
      id: "general",
      title: "General",
      controls: [
        { type: "toggle", key: "autoHeal", label: "Auto Heal", defaultValue: false, onChange },
      ],
    });
    menu.mount();
    menu.open();
    expect(menu.isOpen()).toBe(true);
    const host = document.querySelector("[data-sploop-menu]");
    expect(host?.shadowRoot).not.toBeNull();
    expect(document.querySelector('[data-sploop-control="autoHeal"]')).toBeNull();
    const checkbox = menu.getRoot()?.querySelector<HTMLInputElement>('[data-sploop-control="autoHeal"]');
    expect(checkbox).not.toBeNull();
    checkbox!.click();
    expect(storage.get("menu:autoHeal", false)).toBe(true);
    expect(onChange).toHaveBeenCalledWith(true);
    menu.unmount();
  });

  it("HudManager and MenuBuilder support opting out of Shadow DOM via useShadowDom: false", () => {
    const storage = new StorageManager("light-dom-test");
    const hud = new HudManager({ storage, useShadowDom: false });
    hud.mount();
    hud.enableWidget("fps");
    hud.update({ fps: 99 });
    expect(document.querySelector("[data-sploop-hud]")?.shadowRoot).toBeNull();
    expect(document.body.textContent).toContain("99");
    hud.unmount();

    const menu = new MenuBuilder({ storage, useShadowDom: false });
    menu.addSection({
      id: "s",
      title: "S",
      controls: [{ type: "toggle", key: "opt", label: "Opt", defaultValue: false }],
    });
    menu.mount();
    menu.open();
    expect(document.querySelector('[data-sploop-control="opt"]')).not.toBeNull();
    menu.unmount();
  });

  it("HudManager removes window drag listeners on disableWidget and unmount", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const storage = new StorageManager("hud-leak-test");
    const hud = new HudManager({ storage });
    hud.mount();
    hud.enableWidget("fps");
    hud.disableWidget("fps");
    hud.enableWidget("ping");
    hud.unmount();

    const addedMove = addSpy.mock.calls.filter(([t]) => t === "mousemove").length;
    const removedMove = removeSpy.mock.calls.filter(([t]) => t === "mousemove").length;
    const addedUp = addSpy.mock.calls.filter(([t]) => t === "mouseup").length;
    const removedUp = removeSpy.mock.calls.filter(([t]) => t === "mouseup").length;
    expect(removedMove).toBe(addedMove);
    expect(removedUp).toBe(addedUp);
    addSpy.mockRestore();
    removeSpy.mockRestore();
  });

  it("MenuBuilder cleans up active keybind capture listener on unmount", () => {
    const storage = new StorageManager("menu-kb-leak-test");
    const onChange = vi.fn();
    const menu = new MenuBuilder({ storage });
    menu.addSection({
      id: "binds",
      title: "Binds",
      controls: [{ type: "keybind", key: "spike", label: "Spike", defaultValue: "KeyV", onChange }],
    });
    menu.mount();
    menu.open();
    const btn = menu.getRoot()?.querySelector<HTMLButtonElement>('[data-sploop-control="spike"]')!;
    btn.click(); // starts listening on window
    menu.unmount();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyG" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("HudManager supports stats/coords widgets, position reset, and clears toast timers on unmount", () => {
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");
    const storage = new StorageManager("hud-v2-test");
    const hud = new HudManager({ storage });
    hud.mount();
    hud.enableWidget("stats");
    hud.enableWidget("coords");
    hud.setWidgetPosition("stats", 200, 300);
    hud.update({
      stats: { kills: 5, deaths: 1, kdRatio: 5, currentStreak: 3 },
      coords: { x: 1234, y: 5678, nearbyCount: 4 },
    });
    expect(hud.getRoot()?.textContent).toContain("5");
    expect(hud.getRoot()?.textContent).toContain("1234");
    hud.toast("Pending toast", { durationMs: 5000 });
    hud.resetPositions();
    hud.unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
});
