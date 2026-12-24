export type PacketDirection = "in" | "out";

export type OutgoingPacketType =
  | "SPAWN"
  | "MOVE"
  | "ANGLE"
  | "ATTACK"
  | "STOP_ATTACK"
  | "SELECT_ITEM"
  | "PLACE"
  | "EQUIP_HAT"
  | "BUY_HAT"
  | "UPGRADE"
  | "CHAT"
  | "CLAN_CREATE"
  | "CLAN_JOIN"
  | "CLAN_LEAVE"
  | "PING";

export type IncomingPacketType =
  | "SPAWN_ACK"
  | "DEATH"
  | "UPDATE_ENTITIES"
  | "REMOVE_ENTITY"
  | "UPDATE_HEALTH"
  | "UPDATE_RESOURCES"
  | "LEADERBOARD"
  | "CHAT_BROADCAST"
  | "CLAN_UPDATE"
  | "PONG";

export type PacketType = OutgoingPacketType | IncomingPacketType;

export const DEFAULT_OUTGOING_OPCODES: Record<OutgoingPacketType, number> = {
  SPAWN: 1,
  MOVE: 2,
  ANGLE: 3,
  ATTACK: 4,
  STOP_ATTACK: 5,
  SELECT_ITEM: 6,
  PLACE: 7,
  EQUIP_HAT: 8,
  BUY_HAT: 9,
  UPGRADE: 10,
  CHAT: 11,
  CLAN_CREATE: 12,
  CLAN_JOIN: 13,
  CLAN_LEAVE: 14,
  PING: 15,
};

export const DEFAULT_INCOMING_OPCODES: Record<IncomingPacketType, number> = {
  SPAWN_ACK: 101,
  DEATH: 102,
  UPDATE_ENTITIES: 103,
  REMOVE_ENTITY: 104,
  UPDATE_HEALTH: 105,
  UPDATE_RESOURCES: 106,
  LEADERBOARD: 107,
  CHAT_BROADCAST: 108,
  CLAN_UPDATE: 109,
  PONG: 110,
};

const OUTGOING_KEYS = new Set<string>(Object.keys(DEFAULT_OUTGOING_OPCODES));

export class PacketRegistry {
  private readonly outMap = new Map<OutgoingPacketType, number>();
  private readonly inMap = new Map<IncomingPacketType, number>();

  constructor(initialOverrides?: Partial<Record<PacketType, number>>) {
    this.reset();
    if (initialOverrides) {
      this.override(initialOverrides);
    }
  }

  reset(): void {
    this.outMap.clear();
    this.inMap.clear();
    for (const [k, v] of Object.entries(DEFAULT_OUTGOING_OPCODES)) {
      this.outMap.set(k as OutgoingPacketType, v);
    }
    for (const [k, v] of Object.entries(DEFAULT_INCOMING_OPCODES)) {
      this.inMap.set(k as IncomingPacketType, v);
    }
  }

  override(overrides: Partial<Record<PacketType, number>>): void {
    for (const [k, v] of Object.entries(overrides)) {
      if (typeof v !== "number") continue;
      if (OUTGOING_KEYS.has(k)) {
        this.outMap.set(k as OutgoingPacketType, v);
      } else {
        this.inMap.set(k as IncomingPacketType, v);
      }
    }
  }

  getOpcode(type: PacketType): number {
    if (OUTGOING_KEYS.has(type)) {
      const op = this.outMap.get(type as OutgoingPacketType);
      if (op === undefined) throw new Error(`Unknown outgoing packet type: ${type}`);
      return op;
    }
    const op = this.inMap.get(type as IncomingPacketType);
    if (op === undefined) throw new Error(`Unknown incoming packet type: ${type}`);
    return op;
  }

  getType(opcode: number, direction?: PacketDirection): PacketType | undefined {
    if (!direction || direction === "out") {
      for (const [type, op] of this.outMap.entries()) {
        if (op === opcode) return type;
      }
    }
    if (!direction || direction === "in") {
      for (const [type, op] of this.inMap.entries()) {
        if (op === opcode) return type;
      }
    }
    return undefined;
  }

  entries(): Record<PacketType, number> {
    const out: Partial<Record<PacketType, number>> = {};
    for (const [k, v] of this.outMap.entries()) out[k] = v;
    for (const [k, v] of this.inMap.entries()) out[k] = v;
    return out as Record<PacketType, number>;
  }
}
