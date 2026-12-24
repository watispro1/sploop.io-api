import type { EventBus } from "./events.js";
import type { StorageManager } from "./storage.js";

export interface StatsSnapshot {
  kills: number;
  deaths: number;
  kdRatio: number;
  currentStreak: number;
  bestStreak: number;
  damageDealt: number;
  damageTaken: number;
  peakGold: number;
  sessionStartedAt: number;
  sessionDurationMs: number;
  allTimeKills: number;
  allTimeBestStreak: number;
  allTimePeakGold: number;
}

export interface StatsTrackerOptions {
  events: EventBus<Record<string, unknown>>;
  storage: StorageManager;
}

/**
 * Tracks live combat & session statistics (kills, deaths, K/D, streaks, damage, peak gold)
 * and persists all-time personal bests in StorageManager.
 *
 * @example
 * ```ts
 * api.stats.recordKill();
 * const snap = api.stats.getSnapshot();
 * console.log(snap.kdRatio, snap.allTimeBestStreak);
 * ```
 */
export class StatsTracker {
  private readonly events: EventBus<Record<string, unknown>>;
  private readonly storage: StorageManager;
  private kills = 0;
  private deaths = 0;
  private currentStreak = 0;
  private bestStreak = 0;
  private damageDealt = 0;
  private damageTaken = 0;
  private peakGold = 0;
  private sessionStartedAt = Date.now();
  private unsubs: Array<() => void> = [];

  constructor(options: StatsTrackerOptions) {
    this.events = options.events;
    this.storage = options.storage;
    this.attach();
  }

  attach(): void {
    if (this.unsubs.length > 0) return;
    this.unsubs.push(
      this.events.on("player:death", () => {
        this.recordDeath();
      }),
      this.events.on("player:damage", (payload) => {
        const delta = (payload as { delta?: number })?.delta;
        if (typeof delta === "number" && delta > 0) {
          this.damageTaken += delta;
        }
      }),
      this.events.on("player:resources", (payload) => {
        const gold = (payload as { gold?: number })?.gold;
        if (typeof gold === "number" && gold > this.peakGold) {
          this.peakGold = gold;
          const prevBest = this.storage.get<number>("stats:allTimePeakGold", 0);
          if (gold > prevBest) {
            this.storage.set("stats:allTimePeakGold", gold);
          }
        }
      }),
      this.events.on("stats:kill", () => {
        this.recordKill();
      }),
    );
  }

  destroy(): void {
    for (const off of this.unsubs) off();
    this.unsubs = [];
  }

  recordKill(): void {
    this.kills++;
    this.currentStreak++;
    if (this.currentStreak > this.bestStreak) {
      this.bestStreak = this.currentStreak;
    }
    const allTimeKills = this.storage.get<number>("stats:allTimeKills", 0) + 1;
    this.storage.set("stats:allTimeKills", allTimeKills);

    const allTimeBest = this.storage.get<number>("stats:allTimeBestStreak", 0);
    if (this.currentStreak > allTimeBest) {
      this.storage.set("stats:allTimeBestStreak", this.currentStreak);
    }
    this.events.emit("stats:update", this.getSnapshot());
  }

  recordDeath(): void {
    this.deaths++;
    this.currentStreak = 0;
    this.events.emit("stats:update", this.getSnapshot());
  }

  recordDamageDealt(amount: number): void {
    if (amount > 0) {
      this.damageDealt += amount;
    }
  }

  getSnapshot(): StatsSnapshot {
    const kdRatio = this.deaths === 0 ? this.kills : Number((this.kills / this.deaths).toFixed(2));
    return {
      kills: this.kills,
      deaths: this.deaths,
      kdRatio,
      currentStreak: this.currentStreak,
      bestStreak: this.bestStreak,
      damageDealt: this.damageDealt,
      damageTaken: this.damageTaken,
      peakGold: this.peakGold,
      sessionStartedAt: this.sessionStartedAt,
      sessionDurationMs: Date.now() - this.sessionStartedAt,
      allTimeKills: this.storage.get<number>("stats:allTimeKills", 0),
      allTimeBestStreak: this.storage.get<number>("stats:allTimeBestStreak", 0),
      allTimePeakGold: this.storage.get<number>("stats:allTimePeakGold", 0),
    };
  }

  resetSession(): void {
    this.kills = 0;
    this.deaths = 0;
    this.currentStreak = 0;
    this.bestStreak = 0;
    this.damageDealt = 0;
    this.damageTaken = 0;
    this.peakGold = 0;
    this.sessionStartedAt = Date.now();
  }

  resetAllTime(): void {
    this.storage.remove("stats:allTimeKills");
    this.storage.remove("stats:allTimeBestStreak");
    this.storage.remove("stats:allTimePeakGold");
  }
}
