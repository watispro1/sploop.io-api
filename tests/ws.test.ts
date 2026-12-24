import { describe, it, expect } from "vitest";
import { EventBus } from "../src/core/index.js";
import { PacketRegistry } from "../src/data/index.js";
import { PacketCodec, SocketHook, WorldState, GameActions } from "../src/ws/index.js";

class MockWebSocket {
  static OPEN = 1;
  readyState = 1;
  url: string;
  sent: Array<string | Uint8Array | ArrayBuffer> = [];
  private listeners = new Map<string, Set<(ev: unknown) => void>>();
  onmessage: ((ev: unknown) => void) | null = null;
  onopen: ((ev: unknown) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;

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

  emitMessage(data: unknown): void {
    const ev = { data };
    this.onmessage?.(ev);
    this.listeners.get("message")?.forEach((fn) => fn(ev));
  }
}

describe("ws", () => {
  it("PacketCodec round-trips JSON and binary packets and handles malformed frames safely", () => {
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);

    const jsonFrame = codec.encode("CHAT", { message: "gg" }, "json");
    const decodedJson = codec.decode(jsonFrame, "out");
    expect(decodedJson.type).toBe("CHAT");
    expect((decodedJson.payload as { message: string }).message).toBe("gg");

    const binFrame = codec.encode("ANGLE", { angle: 1.5 }, "binary");
    const decodedBin = codec.decode(binFrame, "out");
    expect(decodedBin.type).toBe("ANGLE");
    expect((decodedBin.payload as { angle: number }).angle).toBeCloseTo(1.5, 4);

    const malformed = codec.decode("{not-valid-json", "in");
    expect(malformed.type).toBe("UNKNOWN");
  });

  it("SocketHook is idempotent, supports packet interception/cancellation, and restores WebSocket on unhook", () => {
    const target: Record<string, unknown> = { WebSocket: MockWebSocket };
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const hook = new SocketHook({ globalObject: target, events, codec, packets });

    hook.hook();
    hook.hook(); // idempotent
    expect(target.WebSocket).not.toBe(MockWebSocket);

    hook.addOutgoingInterceptor((pkt) => (pkt.type === "CHAT" ? null : pkt));

    const WS = target.WebSocket as typeof MockWebSocket;
    const ws = new WS("wss://example.sploop.io");
    const actions = new GameActions(hook, packets);
    actions.sendChat("blocked");
    actions.equipHat(3);
    expect(ws.sent.length).toBe(1);

    hook.unhook();
    expect(target.WebSocket).toBe(MockWebSocket);
  });

  it("WorldState tracks player, entities, resources, leaderboard, and chat from decoded packets", () => {
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const state = new WorldState(events);

    state.applyPacket(
      codec.decode(JSON.stringify([packets.getOpcode("SPAWN_ACK"), { id: 1, name: "Hero", x: 100, y: 200 }]), "in"),
    );
    state.applyPacket(
      codec.decode(
        JSON.stringify([packets.getOpcode("UPDATE_RESOURCES"), { food: 50, wood: 30, stone: 20, gold: 100 }]),
        "in",
      ),
    );
    state.applyPacket(
      codec.decode(
        JSON.stringify([
          packets.getOpcode("UPDATE_ENTITIES"),
          [
            { id: 1, type: "player", name: "Hero", x: 100, y: 200, health: 100, maxHealth: 100 },
            { id: 2, type: "player", name: "Rival", x: 150, y: 200, health: 80, maxHealth: 100 },
          ],
        ]),
        "in",
      ),
    );
    // Malformed payload should not crash WorldState
    state.applyPacket({
      type: "UPDATE_ENTITIES",
      opcode: packets.getOpcode("UPDATE_ENTITIES"),
      direction: "in",
      payload: null,
      raw: "",
    });

    expect(state.getLocalPlayer().name).toBe("Hero");
    expect(state.getLocalPlayer().resources.gold).toBe(100);
    expect(state.getEnemies().length).toBe(1);
    expect(state.getNearestEntity((e) => e.id !== 1)?.id).toBe(2);
  });

  it("SocketHook.unhook() restores active socket send() and stops emitting events", () => {
    const target: Record<string, unknown> = { WebSocket: MockWebSocket };
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const hook = new SocketHook({ globalObject: target, events, codec, packets });

    const seenIn: unknown[] = [];
    const seenOut: unknown[] = [];
    events.on("packet:in", (p) => seenIn.push(p));
    events.on("packet:out", (p) => seenOut.push(p));

    hook.hook();
    const WS = target.WebSocket as typeof MockWebSocket;
    const ws = new WS("wss://example.sploop.io");
    hook.unhook();

    ws.send(JSON.stringify([packets.getOpcode("CHAT"), { message: "after-unhook" }]));
    ws.emitMessage(JSON.stringify([packets.getOpcode("PONG"), { rtt: 10 }]));
    expect(seenOut.length).toBe(0);
    expect(seenIn.length).toBe(0);
  });

  it("SocketHook applies outgoing interceptor payload edits and preserves untouched ArrayBuffer frames", () => {
    const target: Record<string, unknown> = { WebSocket: MockWebSocket };
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const hook = new SocketHook({ globalObject: target, events, codec, packets });

    hook.addOutgoingInterceptor((pkt) =>
      pkt.type === "CHAT" ? { ...pkt, payload: { message: "edited" } } : pkt,
    );

    hook.hook();
    const WS = target.WebSocket as typeof MockWebSocket;
    const ws = new WS("wss://example.sploop.io");
    const actions = new GameActions(hook, packets);
    actions.sendChat("original");
    expect(ws.sent[0]).toBeInstanceOf(Uint8Array);
    expect(Array.from(ws.sent[0] as Uint8Array)).toEqual([
      packets.getOpcode("CHAT"),
      ...new TextEncoder().encode("edited"),
    ]);

    const rawBin = new Uint8Array([packets.getOpcode("ANGLE"), 0, 0, 0, 0]).buffer;
    ws.send(rawBin);
    expect(ws.sent[1]).toBe(rawBin);

    hook.unhook();
  });

  it("WorldState preserves existing entity fields on partial UPDATE_ENTITIES packets", () => {
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const state = new WorldState(events);

    state.applyPacket(
      codec.decode(
        JSON.stringify([
          packets.getOpcode("UPDATE_ENTITIES"),
          [{ id: 10, type: "player", name: "Alice", x: 10, y: 20, health: 90, clanId: "C1" }],
        ]),
        "in",
      ),
    );
    state.applyPacket(
      codec.decode(
        JSON.stringify([packets.getOpcode("UPDATE_ENTITIES"), [{ id: 10, x: 50, y: 60 }]]),
        "in",
      ),
    );

    const alice = state.getEntity(10);
    expect(alice?.type).toBe("player");
    expect(alice?.name).toBe("Alice");
    expect(alice?.health).toBe(90);
    expect(alice?.clanId).toBe("C1");
    expect(alice?.x).toBe(50);
  });

  it("PacketCodec catches throwing binary custom decoders without crashing", () => {
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    codec.registerDecoder("UPDATE_ENTITIES", () => {
      throw new Error("corrupt binary");
    });
    const decoded = codec.decode(new Uint8Array([packets.getOpcode("UPDATE_ENTITIES"), 1, 2]), "in");
    expect(decoded.type).toBe("UNKNOWN");
  });

  it("WorldState computes PONG RTT from ping timestamp fallback and exposes mob/teammate/distance helpers", () => {
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const state = new WorldState(events, { getLastPingSentAt: () => Date.now() - 42 });

    state.applyPacket(codec.decode(JSON.stringify([packets.getOpcode("PONG"), {}]), "in"));
    expect(state.getPing()).toBeGreaterThanOrEqual(35);

    state.setLocalPlayer({ id: 1, x: 0, y: 0, clanId: "C1" });
    state.upsertEntity({ id: 2, type: "player", x: 30, y: 40, clanId: "C1" });
    state.upsertEntity({ id: 3, type: "mob", name: "Wolf", x: 100, y: 0 });
    expect(state.getTeammates().map((e) => e.id)).toEqual([2]);
    expect(state.getMobs().map((e) => e.id)).toEqual([3]);
    expect(state.getDistanceTo(state.getEntity(2)!)).toBeCloseTo(50, 5);
    expect(state.getAngleTo(state.getEntity(3)!)).toBeCloseTo(0, 5);
  });
});
