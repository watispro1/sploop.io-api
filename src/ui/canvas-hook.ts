import { OverlayRenderer } from "./overlay.js";

export interface CanvasHookOptions {
  selector?: string;
  zIndex?: number;
}

export class CanvasHook {
  private readonly selector: string;
  private readonly zIndex: number;
  private targetCanvas: HTMLCanvasElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private renderer: OverlayRenderer | null = null;
  private resizeListener: (() => void) | null = null;

  constructor(options: CanvasHookOptions = {}) {
    this.selector = options.selector ?? "#game-canvas, canvas";
    this.zIndex = options.zIndex ?? 9990;
  }

  attach(selectorOrCanvas?: string | HTMLCanvasElement): OverlayRenderer | null {
    if (typeof document === "undefined") return null;
    if (this.overlayCanvas) return this.renderer;

    let target: HTMLCanvasElement | null = null;
    if (typeof selectorOrCanvas === "string") {
      target = document.querySelector<HTMLCanvasElement>(selectorOrCanvas);
    } else if (selectorOrCanvas) {
      target = selectorOrCanvas;
    } else {
      target = document.querySelector<HTMLCanvasElement>(this.selector);
    }

    this.targetCanvas = target;
    const overlay = document.createElement("canvas");
    overlay.setAttribute("data-sploop-overlay", "true");
    overlay.style.position = "fixed";
    overlay.style.top = "0";
    overlay.style.left = "0";
    overlay.style.width = "100vw";
    overlay.style.height = "100vh";
    overlay.style.pointerEvents = "none";
    overlay.style.zIndex = String(this.zIndex);
    document.body.appendChild(overlay);

    this.overlayCanvas = overlay;
    this.syncSize();

    if (typeof window !== "undefined") {
      this.resizeListener = () => this.syncSize();
      window.addEventListener("resize", this.resizeListener);
    }

    const ctx = overlay.getContext("2d");
    this.renderer = ctx ? new OverlayRenderer(ctx) : null;
    return this.renderer;
  }

  detach(): void {
    if (this.resizeListener && typeof window !== "undefined") {
      window.removeEventListener("resize", this.resizeListener);
      this.resizeListener = null;
    }
    this.overlayCanvas?.remove();
    this.overlayCanvas = null;
    this.targetCanvas = null;
    this.renderer = null;
  }

  syncSize(): void {
    if (!this.overlayCanvas) return;
    if (this.targetCanvas && this.targetCanvas.width > 0 && this.targetCanvas.height > 0) {
      this.overlayCanvas.width = this.targetCanvas.width;
      this.overlayCanvas.height = this.targetCanvas.height;
    } else if (typeof window !== "undefined") {
      this.overlayCanvas.width = window.innerWidth || 1280;
      this.overlayCanvas.height = window.innerHeight || 720;
    }
  }

  getOverlayCanvas(): HTMLCanvasElement | null {
    return this.overlayCanvas;
  }

  getContext(): CanvasRenderingContext2D | null {
    return this.overlayCanvas?.getContext("2d") ?? null;
  }

  getRenderer(): OverlayRenderer | null {
    return this.renderer;
  }
}
