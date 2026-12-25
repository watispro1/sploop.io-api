import { describe, it, expect, vi } from "vitest";
import { EventBus } from "../src/core/index.js";
import { PacketRegistry, ItemSlot, Hats, HAT_COOLDOWN_MS } from "../src/data/index.js";
import {
  PacketCodec,
  SocketHook,
  WorldState,
  GameActions,
  isSploopGameSocketUrl,
} from "../src/ws/index.js";

class ProtoMockWebSocket {
  static OPEN = 1;
  readyState = 1;
  url: string;
  sent: Array<string | Uint8Array | ArrayBuffer> = [];
  private listeners = new Map<string, Set<(ev: unknown) => void>>();

  constructor(url: string) {
    this.url = url;
  }

  send(data: string | Uint8Array | ArrayBuffer): void {
    this.sent.push(data);
  }

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }

  removeEventListener(type: string, fn: (ev: unknown) => void): void {
    this.listeners.get(type)?.delete(fn);
  }

  emit(type: string, ev: unknown = {}): void {
    this.listeners.get(type)?.forEach((fn) => fn(ev));
  }
}

describe("v3 official-grade socket, state, and actions", () => {
  it("isSploopGameSocketUrl matches sploop.io game sockets and rejects unrelated URLs", () => {
    expect(isSploopGameSocketUrl("wss://na1.sploop.io/ws")).toBe(true);
    expect(isSploopGameSocketUrl("wss://sploop.io")).toBe(true);
    expect(isSploopGameSocketUrl("wss://analytics.example.com/ws")).toBe(false);
    expect(isSploopGameSocketUrl("https://sploop.io")).toBe(false);
  });

  it("SocketHook captures sockets created BEFORE hook() via prototype.send, ignores non-sploop sockets, and enforces maxPps", () => {
    const target: Record<string, unknown> = { WebSocket: ProtoMockWebSocket };
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const onRateLimit = vi.fn();
    events.on("socket:rate-limited", onRateLimit);

    // Pre-existing game socket created BEFORE hook()
    const preExisting = new ProtoMockWebSocket("wss://na1.sploop.io/ws");
    const auxSocket = new ProtoMockWebSocket("wss://telemetry.other.com/ws");

    const hook = new SocketHook({ globalObject: target, events, codec, packets, maxPps: 2 });
    hook.hook();

    // Sending on auxSocket should NOT hijack activeSocket
    auxSocket.send(new Uint8Array([1, 2]));
    expect(hook.getActiveSocket()).toBeNull();

    // Sending on preExisting Sploop socket captures it via prototype.send
    preExisting.send(new Uint8Array([18]));
    expect(hook.getActiveSocket()).toBe(preExisting);

    // Closing auxSocket does NOT drop activeSocket
    auxSocket.emit("close");
    expect(hook.isConnected()).toBe(true);

    // PPS guard throttles beyond maxPps=2
    expect(hook.sendRaw(new Uint8Array([18]))).toBe(true);
    expect(hook.sendRaw(new Uint8Array([18]))).toBe(true);
    expect(hook.sendRaw(new Uint8Array([18]))).toBe(false);
    expect(onRateLimit).toHaveBeenCalledTimes(1);
    expect(hook.getPps()).toBe(2);

    hook.unhook();
  });

  it("WorldState computes smoothed velocity, tracks itemBar/clanMembers/ownedHats, and checks building ownership in isAlly()", () => {
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const world = new WorldState(events);

    world.applyPacket(codec.decode(JSON.stringify([35, 42, "Hero", 0, [17, 4]]), "in"));
    expect(world.getItemBar()).toEqual({ primary: 17, secondary: 4 });

    // Frame 1: local player sid=7 id=42 at (1000, 1500 snow), enemy id=99 at (1100, 1500), own trap sid=7 id=301
    const frame1 = new Uint8Array([
      0x14,
      0x00, 0x07, 0x2a, 0x00, 0xe8, 0x03, 0xdc, 0x05, 0x00, 0x80, 0x11, 0x04, 0x00, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x09, 0x63, 0x00, 0x4c, 0x04, 0xdc, 0x05, 0x00, 0x00, 0x1c, 0x02, 0x00, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x06, 0x07, 0x2d, 0x01, 0x10, 0x04, 0xdc, 0x05, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]);
    world.applyPacket(codec.decode(frame1, "in"));

    // Frame 2: enemy moves +50 on X -> smoothed vx > 0
    const frame2 = new Uint8Array([
      0x14,
      0x00, 0x09, 0x63, 0x00, 0x7e, 0x04, 0xdc, 0x05, 0x00, 0x00, 0x1c, 0x02, 0x00, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]);
    world.applyPacket(codec.decode(frame2, "in"));

    expect(world.getBiome()).toBe("snow");
    expect(world.getEntity(99)?.vx).toBeGreaterThan(0);
    expect(world.isOwnedHat(Hats.CRYSTAL)).toBe(true);
    expect(world.isAlly(world.getEntity(301)!)).toBe(true); // own trap by sid=7
    expect(world.isAlly(world.getEntity(99)!)).toBe(false);
  });

  it("GameActions handles hat cooldown + buy-then-equip and clean placeSlot -> restoreWeapon sequence", () => {
    vi.useFakeTimers();
    const target: Record<string, unknown> = { WebSocket: ProtoMockWebSocket };
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const hook = new SocketHook({ globalObject: target, events, codec, packets, maxPps: 0 });
    const world = new WorldState(events);
    const actions = new GameActions(hook, packets, world);

    hook.hook();
    const ws = new (target.WebSocket as typeof ProtoMockWebSocket)("wss://na1.sploop.io/ws");
    world.applyPacket(codec.decode(JSON.stringify([35, 42, "Hero", 0, [17, 4]]), "in"));

    // 1. Unowned hat sends [5, id] twice (buy + equip), then enforces 1.5s cooldown
    expect(actions.hatReady()).toBe(true);
    expect(actions.equipHat(Hats.BERSERKER, { buyIfUnowned: true })).toBe(true);
    expect(ws.sent.map((b) => Array.from(b as Uint8Array))).toEqual([
      [5, Hats.BERSERKER],
      [5, Hats.BERSERKER],
    ]);
    expect(actions.hatReady()).toBe(false);
    expect(actions.equipHat(Hats.CRYSTAL, { respectCooldown: true })).toBe(false);

    vi.advanceTimersByTime(HAT_COOLDOWN_MS + 10);
    expect(actions.hatReady()).toBe(true);

    // 2. placeSlot sends SELECT_ITEM(slot) -> ATTACK -> STOP_ATTACK -> SELECT_BY_ID(17) -> SELECT_ITEM(0)
    ws.sent.length = 0;
    actions.placeSlot(ItemSlot.SPIKE, 0);
    const opcodes = ws.sent.map((b) => (b as Uint8Array)[0]);
    expect(opcodes).toEqual([0, 19, 18, 2, 0]);
    expect(Array.from(ws.sent[0] as Uint8Array)).toEqual([0, ItemSlot.SPIKE]);
    expect(Array.from(ws.sent[3] as Uint8Array)).toEqual([2, 17]);

    hook.unhook();
    vi.useRealTimers();
  });
});
