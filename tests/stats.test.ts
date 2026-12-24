import { describe, it, expect } from "vitest";
import { EventBus, StorageManager, StatsTracker } from "../src/core/index.js";

describe("StatsTracker", () => {
  it("tracks kills, deaths, K/D ratio, streaks, damage, peak gold, and persists all-time bests", () => {
    const events = new EventBus<Record<string, unknown>>();
    const storage = new StorageManager("stats-test");
    const stats = new StatsTracker({ events, storage });

    stats.recordKill();
    stats.recordKill();
    stats.recordDamageDealt(120);
    events.emit("player:damage", { previous: 100, current: 65, delta: 35 });
    events.emit("player:resources", { food: 10, wood: 20, stone: 30, gold: 4500 });

    let snap = stats.getSnapshot();
    expect(snap.kills).toBe(2);
    expect(snap.deaths).toBe(0);
    expect(snap.kdRatio).toBe(2);
    expect(snap.currentStreak).toBe(2);
    expect(snap.bestStreak).toBe(2);
    expect(snap.damageDealt).toBe(120);
    expect(snap.damageTaken).toBe(35);
    expect(snap.peakGold).toBe(4500);
    expect(snap.allTimeBestStreak).toBe(2);
    expect(snap.allTimePeakGold).toBe(4500);

    events.emit("player:death", {});
    snap = stats.getSnapshot();
    expect(snap.deaths).toBe(1);
    expect(snap.currentStreak).toBe(0);
    expect(snap.kdRatio).toBe(2);

    stats.resetSession();
    snap = stats.getSnapshot();
    expect(snap.kills).toBe(0);
    expect(snap.allTimeBestStreak).toBe(2);

    stats.destroy();
  });
});
