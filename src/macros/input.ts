export interface InputManagerOptions {
  chatSelectors?: string[];
  target?: Window & typeof globalThis;
}

export class InputManager {
  private readonly chatSelectors: string[];
  private readonly target: (Window & typeof globalThis) | null;
  private readonly keysDown = new Set<string>();
  private readonly mouseDown = new Set<number>();
  private readonly clickTimestamps = new Map<number, number[]>();
  private mousePos = { x: 0, y: 0 };
  private attached = false;

  private readonly handleKeyDown = (ev: KeyboardEvent): void => {
    this.keysDown.add(ev.code);
  };

  private readonly handleKeyUp = (ev: KeyboardEvent): void => {
    this.keysDown.delete(ev.code);
  };

  private readonly handleMouseDown = (ev: MouseEvent): void => {
    this.mouseDown.add(ev.button);
    const now = Date.now();
    let list = this.clickTimestamps.get(ev.button);
    if (!list) {
      list = [];
      this.clickTimestamps.set(ev.button, list);
    }
    list.push(now);
    this.pruneClicks(ev.button, now);
  };

  private readonly handleMouseUp = (ev: MouseEvent): void => {
    this.mouseDown.delete(ev.button);
  };

  private readonly handleMouseMove = (ev: MouseEvent): void => {
    this.mousePos = { x: ev.clientX, y: ev.clientY };
  };

  private readonly handleBlur = (): void => {
    this.keysDown.clear();
    this.mouseDown.clear();
  };

  constructor(options: InputManagerOptions = {}) {
    this.chatSelectors = options.chatSelectors ?? ["#chat", "#chat-wrapper input", "input[data-sploop-chat]"];
    this.target = options.target ?? (typeof window !== "undefined" ? window : null);
  }

  attach(): void {
    if (this.attached || !this.target) return;
    this.target.addEventListener("keydown", this.handleKeyDown);
    this.target.addEventListener("keyup", this.handleKeyUp);
    this.target.addEventListener("mousedown", this.handleMouseDown);
    this.target.addEventListener("mouseup", this.handleMouseUp);
    this.target.addEventListener("mousemove", this.handleMouseMove);
    this.target.addEventListener("blur", this.handleBlur);
    this.attached = true;
  }

  detach(): void {
    if (!this.attached || !this.target) return;
    this.target.removeEventListener("keydown", this.handleKeyDown);
    this.target.removeEventListener("keyup", this.handleKeyUp);
    this.target.removeEventListener("mousedown", this.handleMouseDown);
    this.target.removeEventListener("mouseup", this.handleMouseUp);
    this.target.removeEventListener("mousemove", this.handleMouseMove);
    this.target.removeEventListener("blur", this.handleBlur);
    this.keysDown.clear();
    this.mouseDown.clear();
    this.attached = false;
  }

  isKeyDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  isMouseDown(button = 0): boolean {
    return this.mouseDown.has(button);
  }

  getMousePos(): { x: number; y: number } {
    return { ...this.mousePos };
  }

  getCps(button = 0): number {
    const now = Date.now();
    this.pruneClicks(button, now);
    return this.clickTimestamps.get(button)?.length ?? 0;
  }

  isTypingInInput(): boolean {
    if (typeof document === "undefined") return false;
    const active = document.activeElement as HTMLElement | null;
    if (!active) return false;
    const tag = active.tagName?.toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    if (active.isContentEditable) return true;
    for (const selector of this.chatSelectors) {
      try {
        if (active.matches?.(selector) || active.closest?.(selector)) return true;
      } catch {
        // Ignore invalid selector
      }
    }
    return false;
  }

  private pruneClicks(button: number, now: number): void {
    const list = this.clickTimestamps.get(button);
    if (!list) return;
    const cutoff = now - 1000;
    while (list.length > 0 && list[0]! < cutoff) {
      list.shift();
    }
  }
}
