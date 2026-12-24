import type { PacketDirection, PacketRegistry, PacketType } from "../data/packets.js";

export type PacketFormat = "json" | "binary";

export interface DecodedPacket {
  type: PacketType | "UNKNOWN";
  opcode: number;
  direction: PacketDirection;
  payload: unknown;
  raw: string | Uint8Array;
}

export interface BinaryEntityUpdate {
  id: number;
  sid: number;
  rawType: number;
  type: "player" | "building" | "projectile" | "unknown";
  x: number;
  y: number;
  flags: number;
  removed: boolean;
  angle: number;
  itemId: number;
  hatId: number;
  team: number;
  clanId: string | null;
  health: number;
  maxHealth: number;
}

export type CustomEncoder = (opcode: number, payload: unknown) => string | Uint8Array;
export type CustomDecoder = (raw: Uint8Array | string, opcode: number) => unknown;

/** Encodes a radian angle (`-PI..PI`) into Sploop.io's 16-bit little-endian wire pair. */
export function encodeAngle16(rad: number): [number, number] {
  const norm = ((rad + Math.PI) * 65535) / (Math.PI * 2);
  const val = Math.round(norm) & 65535;
  return [val & 255, (val >> 8) & 255];
}

/** Decodes Sploop.io's 16-bit little-endian wire angle pair back into radians (`-PI..PI`). */
export function decodeAngle16(lo: number, hi: number): number {
  const val = (lo & 255) | ((hi & 255) << 8);
  return (val / 65535) * (Math.PI * 2) - Math.PI;
}

/** Decodes Sploop.io's 8-bit entity direction byte into radians (`-PI..PI`). */
export function decodeAngle8(byte: number): number {
  return ((byte & 255) / 255) * (Math.PI * 2) - Math.PI;
}

function mapRawEntityType(rawType: number): "player" | "building" | "projectile" | "unknown" {
  if (rawType === 0) return "player";
  if (rawType === 29) return "projectile";
  return "building";
}

export class PacketCodec {
  private readonly packets: PacketRegistry;
  private readonly encoders = new Map<PacketType, CustomEncoder>();
  private readonly decoders = new Map<PacketType, CustomDecoder>();
  private readonly textEncoder = new TextEncoder();
  private readonly textDecoder = new TextDecoder();

  constructor(packets: PacketRegistry) {
    this.packets = packets;
  }

  registerEncoder(type: PacketType, encoder: CustomEncoder): void {
    this.encoders.set(type, encoder);
  }

  registerDecoder(type: PacketType, decoder: CustomDecoder): void {
    this.decoders.set(type, decoder);
  }

  encode(type: PacketType, payload: unknown = {}, format: PacketFormat = "binary"): string | Uint8Array {
    const opcode = this.packets.getOpcode(type);
    const custom = this.encoders.get(type);
    if (custom) {
      return custom(opcode, payload);
    }
    if (format === "json") {
      return JSON.stringify([opcode, payload]);
    }
    return this.encodeBinaryDefault(type, opcode, payload);
  }

  decode(raw: string | ArrayBuffer | ArrayBufferView | unknown, direction: PacketDirection): DecodedPacket {
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && typeof parsed[0] === "number") {
          const opcode = parsed[0];
          const type = this.packets.getType(opcode, direction) ?? "UNKNOWN";
          const custom = type !== "UNKNOWN" ? this.decoders.get(type) : undefined;
          const payload = custom ? custom(raw, opcode) : parsed.length > 2 ? parsed.slice(1) : parsed[1];
          return { type, opcode, direction, payload, raw };
        }
      } catch {
        // Malformed JSON frame falls through to UNKNOWN safely.
      }
      return { type: "UNKNOWN", opcode: -1, direction, payload: raw, raw };
    }

    const bytes = this.toUint8Array(raw);
    if (!bytes || bytes.byteLength === 0) {
      return { type: "UNKNOWN", opcode: -1, direction, payload: raw, raw: new Uint8Array(0) };
    }

    const opcode = bytes[0]!;
    const type = this.packets.getType(opcode, direction) ?? "UNKNOWN";
    const custom = type !== "UNKNOWN" ? this.decoders.get(type) : undefined;
    try {
      const payload = custom
        ? custom(bytes, opcode)
        : direction === "out"
          ? this.decodeBinaryOutgoing(type, bytes)
          : this.decodeBinaryIncoming(type, bytes);
      return { type, opcode, direction, payload, raw: bytes };
    } catch {
      return { type: "UNKNOWN", opcode, direction, payload: bytes, raw: bytes };
    }
  }

  private encodeBinaryDefault(type: PacketType, opcode: number, payload: unknown): Uint8Array {
    const p = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
    switch (type) {
      case "ANGLE":
      case "ATTACK":
      case "PLACE":
      case "MOVE_ANGLE": {
        const angle = Number(p.angle ?? p.direction) || 0;
        const [lo, hi] = encodeAngle16(angle);
        return new Uint8Array([opcode & 0xff, lo, hi]);
      }
      case "STOP_ATTACK":
      case "CLAN_LEAVE":
        return new Uint8Array([opcode & 0xff]);
      case "SELECT_ITEM":
      case "SELECT_BY_ID":
      case "UPGRADE": {
        const id = Number(p.itemId ?? p.slot ?? 0) || 0;
        return new Uint8Array([opcode & 0xff, id & 0xff]);
      }
      case "EQUIP_HAT":
      case "BUY_HAT": {
        const id = Number(p.hatId ?? 0) || 0;
        return new Uint8Array([opcode & 0xff, id & 0xff]);
      }
      case "MOVE": {
        const dir = p.direction === null || p.direction === undefined ? 0 : Number(p.direction) || 0;
        return new Uint8Array([opcode & 0xff, dir & 0xff]);
      }
      case "AUTO_ATTACK":
      case "ACCEPT_DECLINE": {
        const flag = Boolean(p.active ?? p.enable ?? p.accept) ? 1 : 0;
        return new Uint8Array([opcode & 0xff, flag]);
      }
      case "KICK": {
        const id = Number(p.id ?? p.playerId ?? 0) || 0;
        return new Uint8Array([opcode & 0xff, id & 0xff]);
      }
      case "CHAT": {
        const msg = String(p.message ?? "").slice(0, 35);
        const encoded = this.textEncoder.encode(msg);
        const out = new Uint8Array(1 + encoded.byteLength);
        out[0] = opcode & 0xff;
        out.set(encoded, 1);
        return out;
      }
      case "CLAN_CREATE":
      case "CLAN_JOIN": {
        const text = String(p.name ?? p.clanId ?? "");
        const encoded = this.textEncoder.encode(text);
        const out = new Uint8Array(1 + encoded.byteLength);
        out[0] = opcode & 0xff;
        out.set(encoded, 1);
        return out;
      }
      default: {
        const jsonBytes = this.textEncoder.encode(JSON.stringify(payload ?? {}));
        const out = new Uint8Array(1 + jsonBytes.byteLength);
        out[0] = opcode & 0xff;
        out.set(jsonBytes, 1);
        return out;
      }
    }
  }

  private decodeBinaryOutgoing(type: PacketType | "UNKNOWN", bytes: Uint8Array): unknown {
    switch (type) {
      case "ANGLE":
      case "ATTACK":
      case "PLACE":
      case "MOVE_ANGLE":
        return bytes.byteLength >= 3 ? { angle: decodeAngle16(bytes[1]!, bytes[2]!) } : { angle: 0 };
      case "STOP_ATTACK":
      case "CLAN_LEAVE":
        return {};
      case "SELECT_ITEM":
      case "SELECT_BY_ID":
      case "UPGRADE":
        return { itemId: bytes[1] ?? 0 };
      case "EQUIP_HAT":
      case "BUY_HAT":
        return { hatId: bytes[1] ?? 0 };
      case "MOVE":
        return { direction: bytes[1] ?? 0 };
      case "AUTO_ATTACK":
        return { active: (bytes[1] ?? 0) !== 0 };
      case "ACCEPT_DECLINE":
        return { accept: (bytes[1] ?? 0) !== 0 };
      case "KICK":
        return { id: bytes[1] ?? 0 };
      case "CHAT": {
        const message = this.textDecoder.decode(bytes.subarray(1)).replace(/\0+$/g, "");
        return { message };
      }
      case "CLAN_CREATE":
        return { name: this.textDecoder.decode(bytes.subarray(1)).replace(/\0+$/g, "") };
      case "CLAN_JOIN":
        return { clanId: this.textDecoder.decode(bytes.subarray(1)).replace(/\0+$/g, "") };
      default:
        return this.decodeFallbackBinary(bytes);
    }
  }

  private decodeBinaryIncoming(type: PacketType | "UNKNOWN", bytes: Uint8Array): unknown {
    switch (type) {
      case "UPDATE_ENTITIES": {
        const entities: BinaryEntityUpdate[] = [];
        for (let i = 1; i + 18 < bytes.byteLength; i += 19) {
          const rawType = bytes[i]!;
          const sid = bytes[i + 1]!;
          const id = bytes[i + 2]! | (bytes[i + 3]! << 8);
          const x = bytes[i + 4]! | (bytes[i + 5]! << 8);
          const y = bytes[i + 6]! | (bytes[i + 7]! << 8);
          const flags = bytes[i + 8]!;
          const angle = decodeAngle8(bytes[i + 9]!);
          const itemId = bytes[i + 10]!;
          const hatId = bytes[i + 11]!;
          const team = bytes[i + 12]!;
          const health = (bytes[i + 13]! / 255) * 100;
          entities.push({
            id,
            sid,
            rawType,
            type: mapRawEntityType(rawType),
            x,
            y,
            flags,
            removed: (flags & 2) !== 0,
            angle,
            itemId,
            hatId,
            team,
            clanId: team ? String(team) : null,
            health,
            maxHealth: 100,
          });
        }
        return entities;
      }
      case "PONG": {
        if (bytes.byteLength >= 3) {
          return { rtt: bytes[1]! | (bytes[2]! << 8) };
        }
        if (bytes.byteLength >= 2) {
          return { rtt: bytes[1]! };
        }
        return {};
      }
      case "DEATH":
        return {};
      case "SPAWN_ACK": {
        if (bytes.byteLength >= 2) {
          return { id: bytes[1]! };
        }
        return {};
      }
      case "PLAYER_STATS": {
        if (bytes.byteLength >= 5) {
          const xp = Math.max(
            0,
            (bytes[1]! | (bytes[2]! << 8) | (bytes[3]! << 16) | (bytes[4]! << 24)) >>> 0,
          );
          const age = Math.floor(Math.pow(Math.log(1 + xp), 2.4) / 13);
          return { xp, age };
        }
        return {};
      }
      case "CHAT_BROADCAST": {
        if (bytes.byteLength >= 3) {
          const b2 = bytes[2]!;
          const is16BitId = bytes.byteLength >= 4 && b2 < 32;
          const senderId = is16BitId ? bytes[1]! | (b2 << 8) : bytes[1]!;
          const text = this.textDecoder
            .decode(bytes.subarray(is16BitId ? 3 : 2))
            .replace(/\0+$/g, "");
          return { senderId, text };
        }
        return { senderId: -1, text: "" };
      }
      case "CLAN_UPDATE":
      case "CLAN_JOIN_CREATE": {
        const clanId = bytes.byteLength >= 2 ? String(bytes[1]!) : null;
        const members: number[] = [];
        for (let i = 2; i < bytes.byteLength; i++) {
          members.push(bytes[i]!);
        }
        return { clanId, members };
      }
      case "CLAN_DELETE":
        return { clanId: null, members: [] };
      case "UPGRADE_OFFER": {
        const items: number[] = [];
        for (let i = 1; i < bytes.byteLength; i++) {
          items.push(bytes[i]!);
        }
        return { items };
      }
      case "UPDATE_HEALTH": {
        if (bytes.byteLength >= 4) {
          const id = bytes[1]! | (bytes[2]! << 8);
          const health = (bytes[3]! / 255) * 100;
          return { id, health, maxHealth: 100 };
        }
        if (bytes.byteLength >= 2) {
          return { health: (bytes[1]! / 255) * 100, maxHealth: 100 };
        }
        return {};
      }
      default:
        return this.decodeFallbackBinary(bytes);
    }
  }

  private decodeFallbackBinary(bytes: Uint8Array): unknown {
    if (bytes.byteLength <= 1) return {};
    try {
      const text = this.textDecoder.decode(bytes.subarray(1));
      return JSON.parse(text) as unknown;
    } catch {
      return bytes.subarray(1);
    }
  }

  private toUint8Array(raw: unknown): Uint8Array | null {
    if (raw instanceof Uint8Array) return raw;
    if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
    if (ArrayBuffer.isView(raw)) {
      return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    }
    return null;
  }
}
