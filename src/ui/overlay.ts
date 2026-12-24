export interface CameraTransform {
  x: number;
  y: number;
  zoom: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface DrawStyle {
  color?: string;
  lineWidth?: number;
  alpha?: number;
  dash?: number[];
}

export class OverlayRenderer {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
  }

  worldToScreen(wx: number, wy: number, cam: CameraTransform): Point2D {
    const cx = this.ctx.canvas.width / 2;
    const cy = this.ctx.canvas.height / 2;
    return {
      x: cx + (wx - cam.x) * cam.zoom,
      y: cy + (wy - cam.y) * cam.zoom,
    };
  }

  screenToWorld(sx: number, sy: number, cam: CameraTransform): Point2D {
    const cx = this.ctx.canvas.width / 2;
    const cy = this.ctx.canvas.height / 2;
    const zoom = cam.zoom || 1;
    return {
      x: cam.x + (sx - cx) / zoom,
      y: cam.y + (sy - cy) / zoom,
    };
  }

  drawLine(x1: number, y1: number, x2: number, y2: number, style: DrawStyle = {}): void {
    this.ctx.save();
    this.applyStyle(style);
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
    this.ctx.restore();
  }

  drawTracer(fromX: number, fromY: number, toX: number, toY: number, color = "#ff4d6d", lineWidth = 2): void {
    this.drawLine(fromX, fromY, toX, toY, { color, lineWidth, alpha: 0.85 });
  }

  drawCircle(x: number, y: number, radius: number, style: DrawStyle & { fill?: string } = {}): void {
    this.ctx.save();
    this.applyStyle(style);
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (style.fill) {
      this.ctx.fillStyle = style.fill;
      this.ctx.fill();
    }
    this.ctx.stroke();
    this.ctx.restore();
  }

  drawRangeRing(x: number, y: number, radius: number, color = "rgba(102, 224, 255, 0.7)"): void {
    this.drawCircle(x, y, radius, { color, lineWidth: 1.5, dash: [6, 4] });
  }

  drawRect(x: number, y: number, w: number, h: number, style: DrawStyle & { fill?: string } = {}): void {
    this.ctx.save();
    this.applyStyle(style);
    if (style.fill) {
      this.ctx.fillStyle = style.fill;
      this.ctx.fillRect(x, y, w, h);
    }
    this.ctx.strokeRect(x, y, w, h);
    this.ctx.restore();
  }

  drawHitbox(x: number, y: number, radius: number, color = "#ffd166"): void {
    this.drawCircle(x, y, radius, { color, lineWidth: 2, alpha: 0.9 });
  }

  drawHealthBar(
    x: number,
    y: number,
    width: number,
    height: number,
    health: number,
    maxHealth: number,
    fillColor = "#52d17a",
  ): void {
    const ratio = maxHealth > 0 ? Math.max(0, Math.min(1, health / maxHealth)) : 0;
    this.ctx.save();
    this.ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    this.ctx.fillRect(x - width / 2, y, width, height);
    this.ctx.fillStyle = fillColor;
    this.ctx.fillRect(x - width / 2, y, width * ratio, height);
    this.ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    this.ctx.lineWidth = 1;
    this.ctx.strokeRect(x - width / 2, y, width, height);
    this.ctx.restore();
  }

  drawLabel(
    x: number,
    y: number,
    text: string,
    options: { color?: string; outline?: string; font?: string; align?: CanvasTextAlign } = {},
  ): void {
    this.ctx.save();
    this.ctx.font = options.font ?? "600 13px Inter, system-ui, sans-serif";
    this.ctx.textAlign = options.align ?? "center";
    this.ctx.strokeStyle = options.outline ?? "rgba(0, 0, 0, 0.85)";
    this.ctx.lineWidth = 3;
    this.ctx.strokeText(text, x, y);
    this.ctx.fillStyle = options.color ?? "#ffffff";
    this.ctx.fillText(text, x, y);
    this.ctx.restore();
  }

  drawCrosshair(x: number, y: number, size = 10, color = "#ffffff", gap = 3): void {
    this.drawLine(x - size, y, x - gap, y, { color, lineWidth: 2 });
    this.drawLine(x + gap, y, x + size, y, { color, lineWidth: 2 });
    this.drawLine(x, y - size, x, y - gap, { color, lineWidth: 2 });
    this.drawLine(x, y + gap, x, y + size, { color, lineWidth: 2 });
  }

  private applyStyle(style: DrawStyle): void {
    if (style.color) this.ctx.strokeStyle = style.color;
    if (style.lineWidth !== undefined) this.ctx.lineWidth = style.lineWidth;
    if (style.alpha !== undefined) this.ctx.globalAlpha = style.alpha;
    if (style.dash && typeof this.ctx.setLineDash === "function") {
      this.ctx.setLineDash(style.dash);
    }
  }
}
