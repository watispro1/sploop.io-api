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
});
