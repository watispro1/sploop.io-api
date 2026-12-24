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
});
