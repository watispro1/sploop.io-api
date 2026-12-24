import { describe, it, expect, vi } from "vitest";
import { EventBus } from "../src/core/index.js";
import { WorldState } from "../src/ws/index.js";
import { Vec2, GameMath, TargetSelector, StateMachine, CommandRouter } from "../src/bot/index.js";

describe("bot", () => {
  it("Vec2 and GameMath compute distances, angle diffs, lead prediction, and obstacle avoidance", () => {
    const a = new Vec2(0, 0);
    const b = new Vec2(3, 4);
    expect(a.distanceTo(b)).toBe(5);
    expect(GameMath.angleDiff(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);

    const predicted = GameMath.predictPosition(new Vec2(100, 0), new Vec2(0, 10), 100, new Vec2(0, 0));
    expect(predicted.y).toBeGreaterThan(0);

    const avoid = GameMath.computeAvoidanceVector(new Vec2(0, 0), [{ x: 10, y: 0, radius: 15 }], 5);
    expect(avoid.x).toBeLessThan(0);
  });

  it("TargetSelector filters clanmates/range and sorts by nearest or lowestHealth", () => {
    const world = new WorldState(new EventBus());
    world.setLocalPlayer({ id: 1, x: 0, y: 0, clanId: "ally" });
    world.upsertEntity({ id: 2, type: "player", x: 50, y: 0, health: 100, maxHealth: 100, clanId: "ally" });
    world.upsertEntity({ id: 3, type: "player", x: 120, y: 0, health: 30, maxHealth: 100, clanId: "foe" });
    world.upsertEntity({ id: 4, type: "player", x: 80, y: 0, health: 90, maxHealth: 100 });

    const selector = new TargetSelector(world);
    expect(selector.select({ excludeClan: true, sortBy: "nearest" })?.id).toBe(4);
    expect(selector.select({ excludeClan: true, sortBy: "lowestHealth" })?.id).toBe(3);
  });

  it("StateMachine transitions cleanly with onEnter/onTick/onExit", () => {
    const trace: string[] = [];
    const fsm = new StateMachine<{ hp: number }>();
    fsm.addState({
      name: "combat",
      onEnter: () => trace.push("enter:combat"),
      onTick: (_dt, ctx) => (ctx.hp < 40 ? "heal" : undefined),
      onExit: () => trace.push("exit:combat"),
    });
    fsm.addState({
      name: "heal",
      onEnter: () => trace.push("enter:heal"),
      onTick: () => undefined,
    });
    fsm.setState("combat", { hp: 100 });
    fsm.tick(16, { hp: 30 });
    expect(fsm.getCurrentState()).toBe("heal");
    expect(trace).toEqual(["enter:combat", "exit:combat", "enter:heal"]);
  });

  it("CommandRouter parses prefixed chat commands and enforces sender permissions", () => {
    const handler = vi.fn();
    const router = new CommandRouter({ prefix: "!", getLocalPlayerId: () => 1 });
    router.register({ name: "follow", permission: "self", description: "Follow target", handler });

    router.handleMessage({ senderId: 2, senderName: "Stranger", text: "!follow me", timestamp: Date.now() });
    expect(handler).not.toHaveBeenCalled();

    router.handleMessage({ senderId: 1, senderName: "Hero", text: "!follow Rival", timestamp: Date.now() });
    expect(handler).toHaveBeenCalledWith(["Rival"], expect.objectContaining({ senderId: 1 }));
    expect(router.getHelpText()).toContain("!follow");
  });
});
