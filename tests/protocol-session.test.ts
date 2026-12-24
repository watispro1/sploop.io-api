import { describe, it, expect, vi } from "vitest";
import { EventBus } from "../src/core/index.js";
import { PacketRegistry, DEFAULT_OUTGOING_OPCODES, DEFAULT_INCOMING_OPCODES } from "../src/data/index.js";
import {
  PacketCodec,
  SocketHook,
  WorldState,
  GameActions,
  encodeAngle16,
  decodeAngle16,
  decodeAngle8,
} from "../src/ws/index.js";

class MockWebSocket {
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
  emitMessage(data: unknown): void {
    const ev = { data };
    this.listeners.get("message")?.forEach((fn) => fn(ev));
  }
}

describe("Sploop.io real binary protocol session", () => {
  it("uses Thalor/Sploop.io opcodes and encodes outgoing binary packets by default", () => {
    const packets = new PacketRegistry();
    expect(DEFAULT_OUTGOING_OPCODES.SELECT_ITEM).toBe(0);
    expect(DEFAULT_OUTGOING_OPCODES.SELECT_BY_ID).toBe(2);
    expect(DEFAULT_OUTGOING_OPCODES.EQUIP_HAT).toBe(5);
    expect(DEFAULT_OUTGOING_OPCODES.MOVE).toBe(6);
    expect(DEFAULT_OUTGOING_OPCODES.CHAT).toBe(7);
    expect(DEFAULT_OUTGOING_OPCODES.ANGLE).toBe(13);
    expect(DEFAULT_OUTGOING_OPCODES.UPGRADE).toBe(14);
    expect(DEFAULT_OUTGOING_OPCODES.STOP_ATTACK).toBe(18);
    expect(DEFAULT_OUTGOING_OPCODES.ATTACK).toBe(19);
    expect(DEFAULT_INCOMING_OPCODES.UPDATE_ENTITIES).toBe(20);
    expect(DEFAULT_INCOMING_OPCODES.SPAWN_ACK).toBe(35);
    expect(DEFAULT_INCOMING_OPCODES.DEATH).toBe(19);
    expect(DEFAULT_INCOMING_OPCODES.PONG).toBe(15);
    expect(DEFAULT_INCOMING_OPCODES.CHAT_BROADCAST).toBe(30);

    const codec = new PacketCodec(packets);

    // Binary is now the default format
    const selectSpike = codec.encode("SELECT_ITEM", { itemId: 4 });
    expect(selectSpike).toBeInstanceOf(Uint8Array);
    expect(Array.from(selectSpike as Uint8Array)).toEqual([0, 4]);

    const equipBerserker = codec.encode("EQUIP_HAT", { hatId: 2 });
    expect(Array.from(equipBerserker as Uint8Array)).toEqual([5, 2]);

    const stopAtk = codec.encode("STOP_ATTACK");
    expect(Array.from(stopAtk as Uint8Array)).toEqual([18]);

    const [lo, hi] = encodeAngle16(Math.PI / 2);
    const atk = codec.encode("ATTACK", { angle: Math.PI / 2 });
    expect(Array.from(atk as Uint8Array)).toEqual([19, lo, hi]);
    expect(decodeAngle16(lo, hi)).toBeCloseTo(Math.PI / 2, 3);

    const chat = codec.encode("CHAT", { message: "gg" });
    expect(Array.from(chat as Uint8Array)).toEqual([7, 0x67, 0x67]);
    expect((codec.decode(chat, "out").payload as { message: string }).message).toBe("gg");
  });

  it("decodes real Sploop.io binary session frames and populates WorldState end-to-end", () => {
    const target: Record<string, unknown> = { WebSocket: MockWebSocket };
    const events = new EventBus<Record<string, unknown>>();
    const packets = new PacketRegistry();
    const codec = new PacketCodec(packets);
    const hook = new SocketHook({ globalObject: target, events, codec, packets });
    const world = new WorldState(events);
    const onDamage = vi.fn();
    events.on("player:damage", onDamage);

    hook.hook();
    const WS = target.WebSocket as typeof MockWebSocket;
    const ws = new WS("wss://na1.sploop.io/ws");

    // 1. Server SPAWN frame (JSON array [35, id=42, name="Hero", 0, [17, 10]])
    ws.emitMessage(JSON.stringify([35, 42, "Hero", 0, [17, 10]]));
    expect(world.getLocalPlayer().id).toBe(42);
    expect(world.getLocalPlayer().name).toBe("Hero");
    expect(world.getLocalPlayer().alive).toBe(true);

    // 2. Server binary PING frame: [15, 28] (28 ms)
    ws.emitMessage(new Uint8Array([0x0f, 0x1c]).buffer);
    expect(world.getPing()).toBe(28);

    // 3. Server binary MOVE_UPDATE frame (opcode 20 = 0x14) with 3 x 19-byte entities:
    //    - Entity 0: local player id=42 (0x2a,0x00), x=1000 (0xe8,0x03), y=5000 (0x88,0x13),
    //      flags=0, dir=128 (~0 rad), weapon=17 (Katana), hat=4 (Crystal), team=3, hp=255 (100%)
    //    - Entity 1: enemy player id=99 (0x63,0x00), x=1120 (0x60,0x04), y=5000 (0x88,0x13),
    //      flags=0, dir=0 (-PI rad), weapon=28 (Naginata), hat=2 (Berserker), team=0, hp=153 (~60%)
    //    - Entity 2: spike building rawType=2, id=300 (0x2c,0x01), x=1060 (0x24,0x04), y=5000 (0x88,0x13),
    //      flags=0, dir=0, weapon=0, hat=0, team=3, hp=255 (100%)
    const moveFrame1 = new Uint8Array([
      0x14,
      // Local player (19 bytes)
      0x00, 0x07, 0x2a, 0x00, 0xe8, 0x03, 0x88, 0x13, 0x00, 0x80, 0x11, 0x04, 0x03, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00,
      // Enemy player (19 bytes)
      0x00, 0x09, 0x63, 0x00, 0x60, 0x04, 0x88, 0x13, 0x00, 0x00, 0x1c, 0x02, 0x00, 0x99, 0x00, 0x00, 0x00, 0x00, 0x00,
      // Spike building (19 bytes)
      0x02, 0x07, 0x2c, 0x01, 0x24, 0x04, 0x88, 0x13, 0x00, 0x00, 0x00, 0x00, 0x03, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]);
    ws.emitMessage(moveFrame1.buffer);

    const me = world.getLocalPlayer();
    expect(me.x).toBe(1000);
    expect(me.y).toBe(5000);
    expect(me.angle).toBeCloseTo(decodeAngle8(0x80), 4);
    expect(me.activeItemId).toBe(17);
    expect(me.activeHatId).toBe(4);
    expect(me.clanId).toBe("3");
    expect(me.health).toBeCloseTo(100, 1);

    const enemies = world.getEnemies();
    expect(enemies.length).toBe(1);
    expect(enemies[0]!.id).toBe(99);
    expect(enemies[0]!.x).toBe(1120);
    expect(enemies[0]!.hatId).toBe(2);
    expect(enemies[0]!.health).toBeCloseTo((0x99 / 255) * 100, 1);
    expect(world.getBuildings().map((b) => b.id)).toEqual([300]);

    // 4. Second MOVE_UPDATE: local player takes damage (hp drops to 128 ~ 50.2%) & spike id=300 removed (flags=2)
    const moveFrame2 = new Uint8Array([
      0x14,
      0x00, 0x07, 0x2a, 0x00, 0xe8, 0x03, 0x88, 0x13, 0x00, 0x80, 0x11, 0x04, 0x03, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x02, 0x07, 0x2c, 0x01, 0x24, 0x04, 0x88, 0x13, 0x02, 0x00, 0x00, 0x00, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]);
    ws.emitMessage(moveFrame2.buffer);

    expect(world.getLocalPlayer().health).toBeCloseTo((0x80 / 255) * 100, 1);
    expect(onDamage).toHaveBeenCalledTimes(1);
    expect(world.getEntity(300)).toBeUndefined();

    // 5. Server binary ENTITY_CHAT frame: [30, 0x63, 0x00, 'g', 'g', '!']
    ws.emitMessage(new Uint8Array([0x1e, 0x63, 0x00, 0x67, 0x67, 0x21]).buffer);
    const chat = world.getChatHistory();
    expect(chat.length).toBe(1);
    expect(chat[0]!.senderId).toBe(99);
    expect(chat[0]!.text).toBe("gg!");

    // 6. Server binary DIED frame: [19]
    ws.emitMessage(new Uint8Array([0x13]).buffer);
    expect(world.getLocalPlayer().alive).toBe(false);
    expect(world.getLocalPlayer().health).toBe(0);

    // 7. Outgoing GameActions send compact binary wire bytes by default
    const actions = new GameActions(hook, packets);
    actions.equipHat(4);
    actions.stopAttack();
    expect(Array.from(ws.sent[0] as Uint8Array)).toEqual([5, 4]);
    expect(Array.from(ws.sent[1] as Uint8Array)).toEqual([18]);

    hook.unhook();
  });
});
