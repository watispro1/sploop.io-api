import type { StorageManager } from "../core/storage.js";

export type SoundPreset = "kill" | "hit" | "lowHealth" | "toggle" | "success" | "error";

export interface SoundManagerOptions {
  storage: StorageManager;
  volume?: number;
}

const PRESET_TONES: Record<SoundPreset, { freq: number; durationMs: number; wave: OscillatorType }> = {
  kill: { freq: 880, durationMs: 110, wave: "triangle" },
  hit: { freq: 320, durationMs: 60, wave: "square" },
  lowHealth: { freq: 220, durationMs: 180, wave: "sawtooth" },
  toggle: { freq: 520, durationMs: 55, wave: "sine" },
  success: { freq: 720, durationMs: 120, wave: "sine" },
  error: { freq: 180, durationMs: 150, wave: "sawtooth" },
};

/**
 * Zero-dependency Web Audio synth and custom URL sound alert player.
 * Safe in Node/SSR (gracefully no-ops when AudioContext/Audio is unavailable).
 *
 * @example
 * ```ts
 * api.sound.setVolume(0.5);
 * api.sound.play("kill");
 * ```
 */
export class SoundManager {
  private readonly storage: StorageManager;
  private volume: number;
  private muted: boolean;
  private ctx: AudioContext | null = null;

  constructor(options: SoundManagerOptions) {
    this.storage = options.storage;
    this.volume = options.volume ?? this.storage.get<number>("sound:volume", 0.5);
    this.muted = this.storage.get<boolean>("sound:muted", false);
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.storage.set("sound:volume", this.volume);
  }

  getVolume(): number {
    return this.volume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.storage.set("sound:muted", muted);
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(preset: SoundPreset): void {
    const tone = PRESET_TONES[preset];
    this.playBeep(tone.freq, tone.durationMs, tone.wave);
  }

  playBeep(frequency = 440, durationMs = 100, type: OscillatorType = "sine"): void {
    if (this.muted || this.volume <= 0) return;
    if (typeof window === "undefined") return;
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.value = this.volume * 0.25;
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + durationMs / 1000);
    } catch {
      // Ignore autoplay policy or unavailable audio hardware errors
    }
  }

  playUrl(url: string): void {
    if (this.muted || this.volume <= 0 || typeof Audio === "undefined") return;
    try {
      const audio = new Audio(url);
      audio.volume = this.volume;
      void audio.play();
    } catch {
      // Ignore autoplay errors
    }
  }

  destroy(): void {
    if (this.ctx && typeof this.ctx.close === "function") {
      void this.ctx.close();
    }
    this.ctx = null;
  }
}
