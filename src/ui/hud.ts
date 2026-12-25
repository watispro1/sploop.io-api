import type { StorageManager } from "../core/storage.js";
import type { Resources } from "../ws/world-state.js";

export type HudTheme = "dark" | "light" | "glass";
export type HudWidgetId = "fps" | "ping" | "cps" | "keystrokes" | "resources" | "stats" | "coords";

export interface HudMetrics {
  fps?: number;
  ping?: number;
  cpsLeft?: number;
  cpsRight?: number;
  keysDown?: { w?: boolean; a?: boolean; s?: boolean; d?: boolean; space?: boolean };
  resources?: Resources;
  stats?: { kills: number; deaths: number; kdRatio: number; currentStreak: number };
  coords?: { x: number; y: number; nearbyCount?: number };
}

export interface HudManagerOptions {
  storage: StorageManager;
  theme?: HudTheme;
  /** Isolate HUD inside an open Shadow DOM so game CSS cannot distort widgets (default: true). */
  useShadowDom?: boolean;
}

const THEME_STYLES: Record<HudTheme, { bg: string; fg: string; border: string }> = {
  dark: { bg: "rgba(18, 20, 28, 0.88)", fg: "#f3f4f6", border: "rgba(255,255,255,0.12)" },
  light: { bg: "rgba(255, 255, 255, 0.92)", fg: "#111827", border: "rgba(0,0,0,0.12)" },
  glass: { bg: "rgba(15, 23, 42, 0.45)", fg: "#ffffff", border: "rgba(255,255,255,0.22)" },
};

export class HudManager {
  private readonly storage: StorageManager;
  private readonly useShadowDom: boolean;
  private theme: HudTheme;
  private host: HTMLDivElement | null = null;
  private root: ShadowRoot | HTMLDivElement | null = null;
  private toastContainer: HTMLDivElement | null = null;
  private readonly widgets = new Map<HudWidgetId, HTMLDivElement>();
  private readonly widgetCleanups = new Map<HudWidgetId, () => void>();
  private readonly toastTimers = new Set<ReturnType<typeof setTimeout>>();
  private readonly enabled = new Set<HudWidgetId>();

  constructor(options: HudManagerOptions) {
    this.storage = options.storage;
    this.useShadowDom = options.useShadowDom ?? true;
    this.theme = options.theme ?? this.storage.get<HudTheme>("hud:theme", "glass");
  }

  getRoot(): ShadowRoot | HTMLDivElement | null {
    return this.root;
  }

  mount(): void {
    if (typeof document === "undefined" || this.host) return;
    const host = document.createElement("div");
    host.setAttribute("data-sploop-hud", "true");
    host.style.position = "fixed";
    host.style.inset = "0";
    host.style.pointerEvents = "none";
    host.style.zIndex = "9995";
    document.body.appendChild(host);
    this.host = host;

    const root: ShadowRoot | HTMLDivElement =
      this.useShadowDom && typeof host.attachShadow === "function"
        ? host.attachShadow({ mode: "open" })
        : host;
    this.root = root;

    const style = document.createElement("style");
    style.textContent = `:host, * { box-sizing: border-box; font-family: Inter, system-ui, sans-serif; }`;
    root.appendChild(style);

    const toasts = document.createElement("div");
    toasts.setAttribute("data-sploop-toasts", "true");
    toasts.style.position = "fixed";
    toasts.style.top = "16px";
    toasts.style.right = "16px";
    toasts.style.display = "flex";
    toasts.style.flexDirection = "column";
    toasts.style.gap = "8px";
    root.appendChild(toasts);
    this.toastContainer = toasts;

    for (const id of this.enabled) {
      this.createWidgetElement(id);
    }
  }

  unmount(): void {
    for (const timer of this.toastTimers) {
      clearTimeout(timer);
    }
    this.toastTimers.clear();
    for (const cleanup of this.widgetCleanups.values()) {
      cleanup();
    }
    this.widgetCleanups.clear();
    this.host?.remove();
    this.host = null;
    this.root = null;
    this.toastContainer = null;
    this.widgets.clear();
  }

  setTheme(theme: HudTheme): void {
    this.theme = theme;
    this.storage.set("hud:theme", theme);
    for (const el of this.widgets.values()) {
      this.applyTheme(el);
    }
  }

  enableWidget(id: HudWidgetId): void {
    this.enabled.add(id);
    if (this.root && !this.widgets.has(id)) {
      this.createWidgetElement(id);
    }
  }

  disableWidget(id: HudWidgetId): void {
    this.enabled.delete(id);
    const cleanup = this.widgetCleanups.get(id);
    if (cleanup) {
      cleanup();
      this.widgetCleanups.delete(id);
    }
    const el = this.widgets.get(id);
    if (el) {
      el.remove();
      this.widgets.delete(id);
    }
  }

  setWidgetPosition(id: HudWidgetId, x: number, y: number): void {
    this.storage.set(`hud:pos:${id}`, { x, y });
    const el = this.widgets.get(id);
    if (el) {
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    }
  }

  resetPositions(): void {
    let idx = 0;
    for (const id of this.widgets.keys()) {
      const y = 16 + idx * 38;
      this.storage.remove(`hud:pos:${id}`);
      const el = this.widgets.get(id);
      if (el) {
        el.style.left = "16px";
        el.style.top = `${y}px`;
      }
      idx++;
    }
  }

  update(metrics: HudMetrics): void {
    const fpsEl = this.widgets.get("fps");
    if (fpsEl && metrics.fps !== undefined) {
      fpsEl.textContent = `FPS: ${Math.round(metrics.fps)}`;
    }
    const pingEl = this.widgets.get("ping");
    if (pingEl && metrics.ping !== undefined) {
      pingEl.textContent = `Ping: ${Math.round(metrics.ping)} ms`;
    }
    const cpsEl = this.widgets.get("cps");
    if (cpsEl && (metrics.cpsLeft !== undefined || metrics.cpsRight !== undefined)) {
      cpsEl.textContent = `CPS: ${metrics.cpsLeft ?? 0} | ${metrics.cpsRight ?? 0}`;
    }
    const ksEl = this.widgets.get("keystrokes");
    if (ksEl && metrics.keysDown) {
      const k = metrics.keysDown;
      ksEl.textContent = `[${k.w ? "W" : "w"}] [${k.a ? "A" : "a"}] [${k.s ? "S" : "s"}] [${k.d ? "D" : "d"}] ${k.space ? "[SPACE]" : ""}`;
    }
    const resEl = this.widgets.get("resources");
    if (resEl && metrics.resources) {
      const r = metrics.resources;
      resEl.textContent = `Food ${r.food} | Wood ${r.wood} | Stone ${r.stone} | Gold ${r.gold}`;
    }
    const statsEl = this.widgets.get("stats");
    if (statsEl && metrics.stats) {
      const s = metrics.stats;
      statsEl.textContent = `K/D: ${s.kills}/${s.deaths} (${s.kdRatio.toFixed(1)}) · Streak: ${s.currentStreak}`;
    }
    const coordsEl = this.widgets.get("coords");
    if (coordsEl && metrics.coords) {
      const c = metrics.coords;
      const nearby = c.nearbyCount !== undefined ? ` · Nearby: ${c.nearbyCount}` : "";
      coordsEl.textContent = `Pos: ${Math.round(c.x)}, ${Math.round(c.y)}${nearby}`;
    }
  }

  toast(message: string, options: { durationMs?: number } = {}): void {
    if (typeof document === "undefined" || !this.toastContainer) return;
    const item = document.createElement("div");
    item.textContent = message;
    item.style.padding = "8px 14px";
    item.style.borderRadius = "8px";
    item.style.fontSize = "13px";
    item.style.fontWeight = "600";
    this.applyTheme(item);
    this.toastContainer.appendChild(item);

    const duration = options.durationMs ?? 2500;
    const timer = setTimeout(() => {
      this.toastTimers.delete(timer);
      item.remove();
    }, duration);
    this.toastTimers.add(timer);
  }

  private createWidgetElement(id: HudWidgetId): void {
    if (!this.root || typeof document === "undefined") return;
    const el = document.createElement("div");
    el.setAttribute("data-sploop-widget", id);
    el.style.position = "fixed";
    el.style.pointerEvents = "auto";
    el.style.cursor = "move";
    el.style.padding = "6px 10px";
    el.style.borderRadius = "8px";
    el.style.fontSize = "12px";
    el.style.fontWeight = "600";
    el.style.userSelect = "none";

    const index = this.widgets.size;
    const savedPos = this.storage.get<{ x: number; y: number }>(`hud:pos:${id}`, {
      x: 16,
      y: 16 + index * 38,
    });
    el.style.left = `${savedPos.x}px`;
    el.style.top = `${savedPos.y}px`;
    this.applyTheme(el);
    const cleanup = this.makeDraggable(el, id);
    this.widgetCleanups.set(id, cleanup);

    this.root.appendChild(el);
    this.widgets.set(id, el);
  }

  private applyTheme(el: HTMLElement): void {
    const t = THEME_STYLES[this.theme];
    el.style.background = t.bg;
    el.style.color = t.fg;
    el.style.border = `1px solid ${t.border}`;
  }

  private makeDraggable(el: HTMLElement, id: HudWidgetId): () => void {
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    const onMouseDown = (ev: MouseEvent) => {
      dragging = true;
      offsetX = ev.clientX - el.offsetLeft;
      offsetY = ev.clientY - el.offsetTop;
    };
    const onMouseMove = (ev: MouseEvent) => {
      if (!dragging) return;
      const x = Math.max(0, ev.clientX - offsetX);
      const y = Math.max(0, ev.clientY - offsetY);
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };
    const onMouseUp = () => {
      if (!dragging) return;
      dragging = false;
      this.storage.set(`hud:pos:${id}`, {
        x: parseInt(el.style.left, 10) || 0,
        y: parseInt(el.style.top, 10) || 0,
      });
    };

    el.addEventListener("mousedown", onMouseDown);
    if (typeof window !== "undefined") {
      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    }

    return () => {
      el.removeEventListener("mousedown", onMouseDown);
      if (typeof window !== "undefined") {
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
      }
    };
  }
}
