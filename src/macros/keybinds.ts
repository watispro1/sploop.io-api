import type { EventBus } from "../core/events.js";
import type { StorageManager } from "../core/storage.js";
import type { InputManager } from "./input.js";

export type KeybindMode = "press" | "hold" | "toggle";

export interface KeybindConfig {
  id: string;
  combo: string;
  mode?: KeybindMode;
  enabled?: boolean;
  allowWhileTyping?: boolean;
  description?: string;
  onTrigger: (active?: boolean) => void;
  onRelease?: () => void;
}

interface ParsedCombo {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
  code: string;
  mouseButton: number | null;
}

interface StoredKeybind extends KeybindConfig {
  mode: KeybindMode;
  enabled: boolean;
  parsed: ParsedCombo;
  toggled: boolean;
  held: boolean;
}

export interface KeybindManagerOptions {
  input: InputManager;
  storage: StorageManager;
  events: EventBus<Record<string, unknown>>;
  target?: Window & typeof globalThis;
}

function parseCombo(combo: string): ParsedCombo {
  const parts = combo
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  let ctrl = false;
  let shift = false;
  let alt = false;
  let meta = false;
  let code = "";
  let mouseButton: number | null = null;

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === "ctrl" || lower === "control") ctrl = true;
    else if (lower === "shift") shift = true;
    else if (lower === "alt") alt = true;
    else if (lower === "meta" || lower === "cmd" || lower === "super") meta = true;
    else if (lower.startsWith("mouse")) {
      const btn = Number(lower.slice(5));
      mouseButton = Number.isNaN(btn) ? 0 : btn;
    } else {
      code = part;
    }
  }
  return { ctrl, shift, alt, meta, code, mouseButton };
}

function normalizeComboString(combo: string): string {
  const p = parseCombo(combo);
  const parts: string[] = [];
  if (p.ctrl) parts.push("Ctrl");
  if (p.shift) parts.push("Shift");
  if (p.alt) parts.push("Alt");
  if (p.meta) parts.push("Meta");
  if (p.mouseButton !== null) parts.push(`Mouse${p.mouseButton}`);
  else if (p.code) parts.push(p.code);
  return parts.join("+");
}

export class KeybindManager {
  private readonly input: InputManager;
  private readonly storage: StorageManager;
  private readonly events: EventBus<Record<string, unknown>>;
  private readonly target: (Window & typeof globalThis) | null;
  private readonly binds = new Map<string, StoredKeybind>();
  private attached = false;

  private readonly handleKeyDown = (ev: KeyboardEvent): void => {
    if (ev.repeat) return;
    const typing = this.input.isTypingInInput();
    for (const bind of this.binds.values()) {
      if (!bind.enabled) continue;
      if (typing && !bind.allowWhileTyping) continue;
      if (bind.parsed.mouseButton !== null) continue;
      if (!this.matchesKeyboard(bind.parsed, ev)) continue;
      this.triggerDown(bind);
    }
  };

  private readonly handleKeyUp = (ev: KeyboardEvent): void => {
    for (const bind of this.binds.values()) {
      if (!bind.enabled || !bind.held) continue;
      if (bind.parsed.code === ev.code) {
        bind.held = false;
        bind.onRelease?.();
      }
    }
  };

  private readonly handleMouseDown = (ev: MouseEvent): void => {
    const typing = this.input.isTypingInInput();
    for (const bind of this.binds.values()) {
      if (!bind.enabled) continue;
      if (typing && !bind.allowWhileTyping) continue;
      if (bind.parsed.mouseButton === null) continue;
      if (
        bind.parsed.mouseButton === ev.button &&
        bind.parsed.ctrl === ev.ctrlKey &&
        bind.parsed.shift === ev.shiftKey &&
        bind.parsed.alt === ev.altKey &&
        bind.parsed.meta === ev.metaKey
      ) {
        this.triggerDown(bind);
      }
    }
  };

  private readonly handleMouseUp = (ev: MouseEvent): void => {
    for (const bind of this.binds.values()) {
      if (!bind.enabled || !bind.held) continue;
      if (bind.parsed.mouseButton === ev.button) {
        bind.held = false;
        bind.onRelease?.();
      }
    }
  };

  constructor(options: KeybindManagerOptions) {
    this.input = options.input;
    this.storage = options.storage;
    this.events = options.events;
    this.target = options.target ?? (typeof window !== "undefined" ? window : null);
  }

  attach(): void {
    if (this.attached || !this.target) return;
    this.target.addEventListener("keydown", this.handleKeyDown);
    this.target.addEventListener("keyup", this.handleKeyUp);
    this.target.addEventListener("mousedown", this.handleMouseDown);
    this.target.addEventListener("mouseup", this.handleMouseUp);
    this.attached = true;
  }

  detach(): void {
    if (!this.attached || !this.target) return;
    this.target.removeEventListener("keydown", this.handleKeyDown);
    this.target.removeEventListener("keyup", this.handleKeyUp);
    this.target.removeEventListener("mousedown", this.handleMouseDown);
    this.target.removeEventListener("mouseup", this.handleMouseUp);
    this.attached = false;
  }

  register(config: KeybindConfig): void {
    const savedCombo = this.storage.get<string | null>(`keybind:${config.id}`, null);
    const combo = normalizeComboString(savedCombo ?? config.combo);
    this.binds.set(config.id, {
      ...config,
      combo,
      mode: config.mode ?? "press",
      enabled: config.enabled ?? true,
      parsed: parseCombo(combo),
      toggled: false,
      held: false,
    });
  }

  unregister(id: string): void {
    this.binds.delete(id);
  }

  rebind(id: string, newCombo: string): void {
    const bind = this.binds.get(id);
    if (!bind) return;
    const normalized = normalizeComboString(newCombo);
    bind.combo = normalized;
    bind.parsed = parseCombo(normalized);
    this.storage.set(`keybind:${id}`, normalized);
    this.events.emit("keybind:rebound", { id, combo: normalized });
  }

  setEnabled(id: string, enabled: boolean): void {
    const bind = this.binds.get(id);
    if (bind) bind.enabled = enabled;
  }

  getBind(id: string): { id: string; combo: string; mode: KeybindMode; enabled: boolean; description?: string } | undefined {
    const b = this.binds.get(id);
    if (!b) return undefined;
    return { id: b.id, combo: b.combo, mode: b.mode, enabled: b.enabled, description: b.description };
  }

  listBinds(): Array<{ id: string; combo: string; mode: KeybindMode; enabled: boolean; description?: string }> {
    return Array.from(this.binds.values()).map((b) => ({
      id: b.id,
      combo: b.combo,
      mode: b.mode,
      enabled: b.enabled,
      description: b.description,
    }));
  }

  findConflicts(combo: string, ignoreId?: string): string[] {
    const norm = normalizeComboString(combo);
    const out: string[] = [];
    for (const bind of this.binds.values()) {
      if (bind.id !== ignoreId && bind.combo === norm) {
        out.push(bind.id);
      }
    }
    return out;
  }

  private matchesKeyboard(parsed: ParsedCombo, ev: KeyboardEvent): boolean {
    const codeLower = parsed.code.toLowerCase();
    if (codeLower !== ev.code.toLowerCase()) return false;
    const isShiftKey = codeLower === "shiftleft" || codeLower === "shiftright";
    const isCtrlKey = codeLower === "controlleft" || codeLower === "controlright";
    const isAltKey = codeLower === "altleft" || codeLower === "altright";
    const isMetaKey = codeLower === "metaleft" || codeLower === "metaright";
    return (
      (isCtrlKey || parsed.ctrl === ev.ctrlKey) &&
      (isShiftKey || parsed.shift === ev.shiftKey) &&
      (isAltKey || parsed.alt === ev.altKey) &&
      (isMetaKey || parsed.meta === ev.metaKey)
    );
  }

  private triggerDown(bind: StoredKeybind): void {
    if (bind.mode === "toggle") {
      bind.toggled = !bind.toggled;
      bind.onTrigger(bind.toggled);
      this.events.emit("keybind:trigger", { id: bind.id, active: bind.toggled });
      return;
    }
    if (bind.mode === "hold") {
      bind.held = true;
      bind.onTrigger(true);
      this.events.emit("keybind:trigger", { id: bind.id, active: true });
      return;
    }
    bind.onTrigger(true);
    this.events.emit("keybind:trigger", { id: bind.id, active: true });
  }
}
