import type { StorageManager } from "../core/storage.js";

export type CrosshairStyle = "none" | "dot" | "cross" | "circle" | "tactical";

export interface CrosshairConfig {
  style: CrosshairStyle;
  color: string;
  size: number;
}

export interface ThemeManagerOptions {
  storage: StorageManager;
}

/**
 * Manages legit visual tweaks: transparent game UI, clutter hiding, custom
 * crosshair configuration, zoom scale, and user CSS injection.
 *
 * @example
 * ```ts
 * api.theme.setTransparentUi(true);
 * api.theme.setCustomCrosshair("tactical", "#52c47d", 12);
 * ```
 */
export class ThemeManager {
  private readonly storage: StorageManager;
  private styleEl: HTMLStyleElement | null = null;
  private transparentUi: boolean;
  private hideClutter: boolean;
  private customCss: string;
  private gameZoom: number;
  private crosshair: CrosshairConfig;

  constructor(options: ThemeManagerOptions) {
    this.storage = options.storage;
    this.transparentUi = this.storage.get<boolean>("theme:transparentUi", false);
    this.hideClutter = this.storage.get<boolean>("theme:hideClutter", false);
    this.customCss = this.storage.get<string>("theme:customCss", "");
    this.gameZoom = this.storage.get<number>("theme:gameZoom", 1);
    this.crosshair = this.storage.get<CrosshairConfig>("theme:crosshair", {
      style: "none",
      color: "#ffffff",
      size: 10,
    });
  }

  setTransparentUi(enabled: boolean): void {
    this.transparentUi = enabled;
    this.storage.set("theme:transparentUi", enabled);
    this.applyStyles();
  }

  setHideClutter(enabled: boolean): void {
    this.hideClutter = enabled;
    this.storage.set("theme:hideClutter", enabled);
    this.applyStyles();
  }

  setGameZoom(scale: number): void {
    this.gameZoom = Math.max(0.5, Math.min(2, scale));
    this.storage.set("theme:gameZoom", this.gameZoom);
    this.applyStyles();
  }

  setCustomCrosshair(style: CrosshairStyle, color = "#ffffff", size = 10): void {
    this.crosshair = { style, color, size };
    this.storage.set("theme:crosshair", this.crosshair);
  }

  getCrosshairConfig(): CrosshairConfig {
    return { ...this.crosshair };
  }

  setCustomCss(css: string): void {
    this.customCss = css;
    this.storage.set("theme:customCss", css);
    this.applyStyles();
  }

  applyStyles(): void {
    if (typeof document === "undefined") return;
    const chunks: string[] = [];

    if (this.transparentUi) {
      chunks.push(
        `#hat-menu, #clan-menu, #homepage, .menu-panel { background: rgba(15, 20, 18, 0.55) !important; backdrop-filter: blur(8px); }`,
      );
    }
    if (this.hideClutter) {
      chunks.push(
        `#promo-banner, .ad-container, .adsbygoogle { display: none !important; } body { overflow: hidden; }`,
      );
    }
    if (this.gameZoom !== 1) {
      chunks.push(`#game-canvas { transform: scale(${this.gameZoom}); transform-origin: center center; }`);
    }
    if (this.customCss.trim()) {
      chunks.push(this.customCss);
    }

    if (chunks.length === 0) {
      this.styleEl?.remove();
      this.styleEl = null;
      return;
    }

    if (!this.styleEl) {
      this.styleEl = document.createElement("style");
      this.styleEl.setAttribute("data-sploop-theme", "true");
      (document.head ?? document.body).appendChild(this.styleEl);
    }
    this.styleEl.textContent = chunks.join("\n");
  }

  destroy(): void {
    this.styleEl?.remove();
    this.styleEl = null;
  }
}
