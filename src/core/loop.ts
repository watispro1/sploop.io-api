export type LoopCallback = (dt: number, now: number) => void;

export class LoopManager {
  private running = false;
  private paused = false;
  private rafId: number | null = null;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private lastTime = 0;
  private fps = 0;
  private frameTimestamps: number[] = [];
  private readonly tickCallbacks = new Set<LoopCallback>();
  private readonly renderCallbacks = new Set<LoopCallback>();

  private now(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.lastTime = this.now();
    this.scheduleNext();
  }

  stop(): void {
    this.running = false;
    this.paused = false;
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    if (!this.running) return;
    this.paused = false;
    this.lastTime = this.now();
  }

  isRunning(): boolean {
    return this.running;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getFps(): number {
    return this.fps;
  }

  onTick(cb: LoopCallback): () => void {
    this.tickCallbacks.add(cb);
    return () => this.tickCallbacks.delete(cb);
  }

  onRender(cb: LoopCallback): () => void {
    this.renderCallbacks.add(cb);
    return () => this.renderCallbacks.delete(cb);
  }

  private scheduleNext(): void {
    if (!this.running) return;
    if (typeof requestAnimationFrame === "function") {
      this.rafId = requestAnimationFrame(() => this.step());
    } else {
      this.timerId = setTimeout(() => this.step(), 16);
    }
  }

  private step(): void {
    if (!this.running) return;
    const current = this.now();
    const dt = Math.max(0, current - this.lastTime);
    this.lastTime = current;

    this.frameTimestamps.push(current);
    const cutoff = current - 1000;
    while (this.frameTimestamps.length > 0 && this.frameTimestamps[0]! < cutoff) {
      this.frameTimestamps.shift();
    }
    this.fps = this.frameTimestamps.length;

    if (!this.paused) {
      for (const cb of [...this.tickCallbacks]) {
        cb(dt, current);
      }
      for (const cb of [...this.renderCallbacks]) {
        cb(dt, current);
      }
    }

    this.scheduleNext();
  }
}
