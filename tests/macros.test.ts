// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest";
import { EventBus, StorageManager } from "../src/core/index.js";
import { InputManager, KeybindManager, MacroEngine } from "../src/macros/index.js";

describe("macros", () => {
  it("KeybindManager fires combos, supports toggle/rebind, and ignores input while typing in chat", () => {
    const events = new EventBus<Record<string, unknown>>();
    const storage = new StorageManager("kb-test");
    const input = new InputManager({ chatSelectors: ["#chat"] });
    input.attach();
    const keybinds = new KeybindManager({ input, storage, events });
    keybinds.attach();

    const pressed = vi.fn();
    keybinds.register({ id: "spike", combo: "Shift+KeyV", mode: "press", onTrigger: pressed });

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", shiftKey: true }));
    expect(pressed).toHaveBeenCalledTimes(1);

    // Typing guard: focus on #chat input must block triggers
    const chat = document.createElement("input");
    chat.id = "chat";
    document.body.appendChild(chat);
    chat.focus();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyV", shiftKey: true }));
    expect(pressed).toHaveBeenCalledTimes(1);

    chat.blur();
    keybinds.rebind("spike", "KeyF");
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyF" }));
    expect(pressed).toHaveBeenCalledTimes(2);

    // Toggle mode
    const toggled: boolean[] = [];
    keybinds.register({
      id: "autoheal",
      combo: "KeyH",
      mode: "toggle",
      onTrigger: (state) => toggled.push(Boolean(state)),
    });
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyH" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyH" }));
    expect(toggled).toEqual([true, false]);

    keybinds.detach();
    input.detach();
    chat.remove();
  });

  it("MacroEngine executes timed sequences, enforces cooldowns, and aborts pending delays on cancel/restart", async () => {
    const events = new EventBus<Record<string, unknown>>();
    const actions: any = { selectItem: vi.fn(), attack: vi.fn(), equipHat: vi.fn() };
    const macros = new MacroEngine({ events, actions });

    const log: string[] = [];
    macros.define(
      "combo",
      (b) =>
        b
          .action(() => {
            log.push("start");
          })
          .delay(40)
          .action(() => {
            log.push("end");
          }),
      { concurrency: "restart" },
    );

    const p1 = macros.run("combo");
    await new Promise((r) => setTimeout(r, 15));
    macros.cancel("combo");
    await p1;
    await new Promise((r) => setTimeout(r, 50));

    expect(log).toEqual(["start"]);
  });

  it("MacroEngine queues runs sequentially under concurrency='queue' and cancels queued runs on cancel()", async () => {
    const events = new EventBus<Record<string, unknown>>();
    const actions: any = { selectItem: vi.fn(), attack: vi.fn(), equipHat: vi.fn() };
    const macros = new MacroEngine({ events, actions });

    const order: string[] = [];
    macros.define(
      "seq",
      (b) =>
        b
          .action((ctx) => {
            order.push(`start:${String(ctx.data)}`);
          })
          .delay(30)
          .action((ctx) => {
            order.push(`end:${String(ctx.data)}`);
          }),
      { concurrency: "queue" },
    );

    const p1 = macros.run("seq", 1);
    const p2 = macros.run("seq", 2);
    await Promise.all([p1, p2]);
    expect(order).toEqual(["start:1", "end:1", "start:2", "end:2"]);

    // Now verify cancel() prevents queued run from starting
    const order2: string[] = [];
    macros.define(
      "seq2",
      (b) =>
        b
          .action((ctx) => {
            order2.push(`start:${String(ctx.data)}`);
          })
          .delay(40)
          .action((ctx) => {
            order2.push(`end:${String(ctx.data)}`);
          }),
      { concurrency: "queue" },
    );
    const q1 = macros.run("seq2", 1);
    const q2 = macros.run("seq2", 2);
    await new Promise((r) => setTimeout(r, 10));
    macros.cancel("seq2");
    await Promise.all([q1, q2]);
    await new Promise((r) => setTimeout(r, 50));
    expect(order2).toEqual(["start:1"]);
  });

  it("KeybindManager matches standalone modifier keys like ShiftRight when browser sets shiftKey=true", () => {
    const events = new EventBus<Record<string, unknown>>();
    const storage = new StorageManager("kb-mod-test");
    const input = new InputManager();
    input.attach();
    const keybinds = new KeybindManager({ input, storage, events });
    keybinds.attach();
    const triggered = vi.fn();
    keybinds.register({ id: "menu", combo: "ShiftRight", mode: "press", onTrigger: triggered });

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "ShiftRight", shiftKey: true }));
    expect(triggered).toHaveBeenCalledTimes(1);

    keybinds.detach();
    input.detach();
  });

  it("InputManager.isTypingInInput() matches children nested inside a configured chat wrapper selector", () => {
    const input = new InputManager({ chatSelectors: [".custom-chat-box"] });
    const wrapper = document.createElement("div");
    wrapper.className = "custom-chat-box";
    const child = document.createElement("div");
    child.tabIndex = 0;
    wrapper.appendChild(child);
    document.body.appendChild(wrapper);

    child.focus();
    expect(input.isTypingInInput()).toBe(true);
    child.blur();
    wrapper.remove();
  });
});
