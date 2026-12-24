import type { EventBus } from "../core/events.js";
import type { PacketDirection, PacketType } from "../data/packets.js";
import type { DecodedPacket } from "./codec.js";

export interface RecordedPacket {
  timestamp: number;
  direction: PacketDirection;
  type: PacketType | "UNKNOWN";
  opcode: number;
  payload: unknown;
}

export interface PacketFilter {
  direction?: PacketDirection;
  types?: Array<PacketType | "UNKNOWN">;
  opcodes?: number[];
  limit?: number;
}

export interface PacketDebuggerStats {
  totalIn: number;
  totalOut: number;
  byOpcode: Record<number, number>;
}

export interface PacketDebuggerOptions {
  events: EventBus<Record<string, unknown>>;
  maxEntries?: number;
}

/**
 * Records, filters, summarizes, and exports live WebSocket packets so modders
 * and AI assistants can inspect or update Sploop.io opcodes quickly.
 *
 * @example
 * ```ts
 * api.debugger.start();
 * api.debugger.enableConsoleLog({ direction: "in" });
 * console.log(api.debugger.getStats());
 * ```
 */
export class PacketDebugger {
  private readonly events: EventBus<Record<string, unknown>>;
  private readonly maxEntries: number;
  private readonly entries: RecordedPacket[] = [];
  private totalIn = 0;
  private totalOut = 0;
  private readonly byOpcode = new Map<number, number>();
  private unsubs: Array<() => void> = [];
  private consoleFilter: PacketFilter | null = null;

  constructor(options: PacketDebuggerOptions) {
    this.events = options.events;
    this.maxEntries = options.maxEntries ?? 300;
  }

  start(): void {
    if (this.unsubs.length > 0) return;
    this.unsubs.push(
      this.events.on("packet:in", (pkt) => this.record(pkt as DecodedPacket, "in")),
      this.events.on("packet:out", (pkt) => this.record(pkt as DecodedPacket, "out")),
    );
  }

  stop(): void {
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.consoleFilter = null;
  }

  isRunning(): boolean {
    return this.unsubs.length > 0;
  }

  enableConsoleLog(filter: PacketFilter = {}): void {
    this.consoleFilter = filter;
    this.start();
  }

  disableConsoleLog(): void {
    this.consoleFilter = null;
  }

  getHistory(filter: PacketFilter = {}): RecordedPacket[] {
    let result = this.entries.filter((entry) => this.matches(entry, filter));
    if (filter.limit !== undefined && filter.limit > 0) {
      result = result.slice(-filter.limit);
    }
    return result.map((e) => ({ ...e }));
  }

  getStats(): PacketDebuggerStats {
    const byOpcode: Record<number, number> = {};
    for (const [op, count] of this.byOpcode.entries()) {
      byOpcode[op] = count;
    }
    return {
      totalIn: this.totalIn,
      totalOut: this.totalOut,
      byOpcode,
    };
  }

  exportJSON(filter: PacketFilter = {}): string {
    return JSON.stringify(this.getHistory(filter), null, 2);
  }

  clear(): void {
    this.entries.length = 0;
    this.totalIn = 0;
    this.totalOut = 0;
    this.byOpcode.clear();
  }

  private record(pkt: DecodedPacket, fallbackDirection: PacketDirection): void {
    if (!pkt || typeof pkt !== "object") return;
    const entry: RecordedPacket = {
      timestamp: Date.now(),
      direction: pkt.direction ?? fallbackDirection,
      type: pkt.type ?? "UNKNOWN",
      opcode: typeof pkt.opcode === "number" ? pkt.opcode : -1,
      payload: pkt.payload,
    };
    if (entry.direction === "in") this.totalIn++;
    else this.totalOut++;
    this.byOpcode.set(entry.opcode, (this.byOpcode.get(entry.opcode) ?? 0) + 1);

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }
    if (this.consoleFilter && this.matches(entry, this.consoleFilter)) {
      console.log(`[SploopAPI:${entry.direction}] #${entry.opcode} ${entry.type}`, entry.payload);
    }
  }

  private matches(entry: RecordedPacket, filter: PacketFilter): boolean {
    if (filter.direction && entry.direction !== filter.direction) return false;
    if (filter.types && !filter.types.includes(entry.type)) return false;
    if (filter.opcodes && !filter.opcodes.includes(entry.opcode)) return false;
    return true;
  }
}
