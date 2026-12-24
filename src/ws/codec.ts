import type { PacketDirection, PacketRegistry, PacketType } from "../data/packets.js";

export type PacketFormat = "json" | "binary";

export interface DecodedPacket {
  type: PacketType | "UNKNOWN";
  opcode: number;
  direction: PacketDirection;
  payload: unknown;
  raw: string | Uint8Array;
}

export type CustomEncoder = (opcode: number, payload: unknown) => string | Uint8Array;
export type CustomDecoder = (raw: Uint8Array | string, opcode: number) => unknown;

export class PacketCodec {
  private readonly packets: PacketRegistry;
  private readonly encoders = new Map<PacketType, CustomEncoder>();
  private readonly decoders = new Map<PacketType, CustomDecoder>();

  constructor(packets: PacketRegistry) {
    this.packets = packets;
  }

  registerEncoder(type: PacketType, encoder: CustomEncoder): void {
    this.encoders.set(type, encoder);
  }

  registerDecoder(type: PacketType, decoder: CustomDecoder): void {
    this.decoders.set(type, decoder);
  }

  encode(type: PacketType, payload: unknown = {}, format: PacketFormat = "json"): string | Uint8Array {
    const opcode = this.packets.getOpcode(type);
    const custom = this.encoders.get(type);
    if (custom) {
      return custom(opcode, payload);
    }
    if (format === "binary") {
      return this.encodeBinaryDefault(type, opcode, payload);
    }
    return JSON.stringify([opcode, payload]);
  }

  decode(raw: string | ArrayBuffer | ArrayBufferView | unknown, direction: PacketDirection): DecodedPacket {
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && typeof parsed[0] === "number") {
          const opcode = parsed[0];
          const type = this.packets.getType(opcode, direction) ?? "UNKNOWN";
          const custom = type !== "UNKNOWN" ? this.decoders.get(type) : undefined;
          const payload = custom ? custom(raw, opcode) : (parsed.length > 2 ? parsed.slice(1) : parsed[1]);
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
      const payload = custom ? custom(bytes, opcode) : this.decodeBinaryDefault(type, bytes);
      return { type, opcode, direction, payload, raw: bytes };
    } catch {
      return { type: "UNKNOWN", opcode, direction, payload: bytes, raw: bytes };
    }
  }

  private encodeBinaryDefault(type: PacketType, opcode: number, payload: unknown): Uint8Array {
    if (type === "ANGLE" && payload && typeof payload === "object" && "angle" in payload) {
      const angle = Number((payload as { angle: number }).angle) || 0;
      const buf = new ArrayBuffer(5);
      const view = new DataView(buf);
      view.setUint8(0, opcode & 0xff);
      view.setFloat32(1, angle, true);
      return new Uint8Array(buf);
    }
    const jsonBytes = new TextEncoder().encode(JSON.stringify(payload ?? {}));
    const out = new Uint8Array(1 + jsonBytes.byteLength);
    out[0] = opcode & 0xff;
    out.set(jsonBytes, 1);
    return out;
  }

  private decodeBinaryDefault(type: PacketType | "UNKNOWN", bytes: Uint8Array): unknown {
    if (type === "ANGLE" && bytes.byteLength >= 5) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      return { angle: view.getFloat32(1, true) };
    }
    if (bytes.byteLength === 1) return {};
    try {
      const text = new TextDecoder().decode(bytes.subarray(1));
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
