export type PacketDirection = "in" | "out";

export type OutgoingPacketType =
  | "SELECT_ITEM"
  | "MOVE_ANGLE"
  | "SELECT_BY_ID"
  | "EQUIP_HAT"
  | "BUY_HAT"
  | "MOVE"
  | "CHAT"
  | "SPAWN"
  | "ANGLE"
  | "UPGRADE"
  | "PING"
  | "ACCEPT_DECLINE"
  | "STOP_ATTACK"
  | "ATTACK"
  | "PLACE"
  | "SCYTHE"
  | "CLAN_JOIN"
  | "CLAN_CREATE"
  | "AUTO_ATTACK"
  | "CLAN_LEAVE"
  | "KICK";

export type IncomingPacketType =
  | "LEADERBOARD"
  | "UPDATE_HEALTH"
  | "PLAYER_STATS"
  | "CONNECT"
  | "UPGRADE_OFFER"
  | "PONG"
  | "CLAN_UPDATE"
  | "CLAN_REQUEST"
  | "DEATH"
  | "UPDATE_ENTITIES"
  | "KILL_UPDATE"
  | "CLAN_JOIN_CREATE"
  | "CLAN_DELETE"
  | "KILLED"
  | "ATTACK_ANIMATION"
  | "CHAT_BROADCAST"
  | "PLAYER_SPAWNED"
  | "UPDATE_RESOURCES"
  | "SPAWN_ACK"
  | "REMOVE_ENTITY";

export type PacketType = OutgoingPacketType | IncomingPacketType;

/**
 * Default Sploop.io client-to-server opcodes (matching the live binary protocol).
 * Canonical types (`EQUIP_HAT`, `ATTACK`) appear before aliases (`BUY_HAT`, `PLACE`)
 * so reverse lookups via `getType(opcode, "out")` resolve to the canonical name.
 */
export const DEFAULT_OUTGOING_OPCODES: Record<OutgoingPacketType, number> = {
  SELECT_ITEM: 0,
  MOVE_ANGLE: 1,
  SELECT_BY_ID: 2,
  EQUIP_HAT: 5,
  BUY_HAT: 5,
  MOVE: 6,
  CHAT: 7,
  SPAWN: 10,
  ANGLE: 13,
  UPGRADE: 14,
  PING: 15,
  ACCEPT_DECLINE: 17,
  STOP_ATTACK: 18,
  ATTACK: 19,
  PLACE: 19,
  SCYTHE: 20,
  CLAN_JOIN: 21,
  CLAN_CREATE: 22,
  AUTO_ATTACK: 23,
  CLAN_LEAVE: 24,
  KICK: 25,
};

/**
 * Default Sploop.io server-to-client opcodes (matching the live binary/JSON protocol).
 */
export const DEFAULT_INCOMING_OPCODES: Record<IncomingPacketType, number> = {
  LEADERBOARD: 3,
  UPDATE_HEALTH: 6,
  PLAYER_STATS: 8,
  CONNECT: 12,
  UPGRADE_OFFER: 14,
  PONG: 15,
  CLAN_UPDATE: 16,
  CLAN_REQUEST: 17,
  DEATH: 19,
  UPDATE_ENTITIES: 20,
  KILL_UPDATE: 22,
  CLAN_JOIN_CREATE: 24,
  CLAN_DELETE: 27,
  KILLED: 28,
  ATTACK_ANIMATION: 29,
  CHAT_BROADCAST: 30,
  PLAYER_SPAWNED: 32,
  UPDATE_RESOURCES: 33,
  SPAWN_ACK: 35,
  REMOVE_ENTITY: 104,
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
