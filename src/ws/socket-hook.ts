import type { EventBus } from "../core/events.js";
import type { PacketRegistry, PacketType } from "../data/packets.js";
import type { DecodedPacket, PacketCodec, PacketFormat } from "./codec.js";

export type PacketInterceptor = (packet: DecodedPacket) => DecodedPacket | null | void;

export interface WebSocketLike {
  readonly readyState: number;
  readonly url: string;
  send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void;
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener?(type: string, listener: (event: unknown) => void): void;
}

export interface SocketHookOptions {
  events: EventBus<Record<string, unknown>>;
  codec: PacketCodec;
  packets: PacketRegistry;
  globalObject?: Record<string, unknown>;
  defaultFormat?: PacketFormat;
  /** Filter deciding which WebSocket URLs are treated as Sploop.io game sockets (default: `isSploopGameSocketUrl`). */
  urlFilter?: (url: string) => boolean;
  /** Max outgoing SDK packets per second before throttling (default: 60; set 0 to disable). */
  maxPps?: number;
}

/**
 * Returns true if `url` is a Sploop.io WebSocket (`ws:`/`wss:` on `sploop.io` or `*.sploop.io`).
 */
export function isSploopGameSocketUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "ws:" && parsed.protocol !== "wss:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "sploop.io" || host.endsWith(".sploop.io");
  } catch {
    return false;
  }
}

export class SocketHook {
  private readonly events: EventBus<Record<string, unknown>>;
  private readonly codec: PacketCodec;
  private readonly globalObject: Record<string, unknown>;
  private readonly defaultFormat: PacketFormat;
  private readonly urlFilter: (url: string) => boolean;
  private maxPps: number;
  private readonly incomingInterceptors = new Set<PacketInterceptor>();
  private readonly outgoingInterceptors = new Set<PacketInterceptor>();
  private readonly ppsTimestamps: number[] = [];

  private originalWebSocket: (new (url: string, protocols?: string | string[]) => WebSocketLike) | null = null;
  private originalProtoSend: ((data: string | ArrayBufferLike | Blob | ArrayBufferView) => void) | null = null;
  private activeSocket: WebSocketLike | null = null;
  private readonly attachedSockets = new Map<WebSocketLike, () => void>();
  private hooked = false;
  private lastPingSentAt = 0;

  constructor(options: SocketHookOptions) {
    this.events = options.events;
    this.codec = options.codec;
    this.globalObject = options.globalObject ?? (globalThis as unknown as Record<string, unknown>);
    this.defaultFormat = options.defaultFormat ?? "binary";
    this.urlFilter = options.urlFilter ?? isSploopGameSocketUrl;
    this.maxPps = options.maxPps ?? 60;
  }

  hook(): void {
    if (this.hooked) return;
    const NativeWS = this.globalObject.WebSocket as
      | (new (url: string, protocols?: string | string[]) => WebSocketLike)
      | undefined;
    if (typeof NativeWS !== "function") return;

    this.originalWebSocket = NativeWS;
    const proto = NativeWS.prototype as WebSocketLike | undefined;
    const origProtoSend = proto?.send ?? null;
    this.originalProtoSend = origProtoSend;
    const self = this;

    // 1. Hook WebSocket.prototype.send so sockets created BEFORE hook() are still captured
    //    and auxiliary/ping sockets never disconnect the active game socket.
    if (proto && origProtoSend) {
      proto.send = function (
        this: WebSocketLike,
        data: string | ArrayBufferLike | Blob | ArrayBufferView,
      ): void {
        if (!self.urlFilter(this.url)) {
          return origProtoSend.call(this, data);
        }
        self.ensureAttached(this);
        if (this.readyState === 1) {
          self.activeSocket = this;
        }
        const outData = self.processOutgoing(data);
        if (outData === null) return;
        return origProtoSend.call(this, outData);
      };
    }

    // 2. Proxy constructor so freshly opened Sploop sockets are attached before their first send.
    const ProxiedWebSocket = new Proxy(NativeWS, {
      construct(target, args: [string, (string | string[])?], newTarget) {
        const instance = Reflect.construct(target, args, newTarget) as WebSocketLike;
        if (self.urlFilter(instance.url)) {
          self.ensureAttached(instance);
          if (instance.readyState === 1) {
            self.activeSocket = instance;
          }
        }
        return instance;
      },
    });

    this.globalObject.WebSocket = ProxiedWebSocket;
    this.hooked = true;
  }

  unhook(): void {
    if (!this.hooked) return;
    for (const detach of this.attachedSockets.values()) {
      detach();
    }
    this.attachedSockets.clear();
    if (this.originalWebSocket) {
      if (this.originalProtoSend && this.originalWebSocket.prototype) {
        (this.originalWebSocket.prototype as WebSocketLike).send = this.originalProtoSend;
      }
      this.globalObject.WebSocket = this.originalWebSocket;
      this.originalWebSocket = null;
      this.originalProtoSend = null;
    }
    this.activeSocket = null;
    this.hooked = false;
  }

  isHooked(): boolean {
    return this.hooked;
  }

  isConnected(): boolean {
    return this.activeSocket !== null && this.activeSocket.readyState === 1;
  }

  getServerUrl(): string | null {
    return this.activeSocket?.url ?? null;
  }

  getActiveSocket(): WebSocketLike | null {
    return this.activeSocket;
  }

  setMaxPps(maxPps: number): void {
    this.maxPps = Math.max(0, maxPps);
  }

  getPps(): number {
    this.prunePps();
    return this.ppsTimestamps.length;
  }

  isRateLimited(): boolean {
    return this.maxPps > 0 && this.getPps() >= this.maxPps;
  }

  addIncomingInterceptor(interceptor: PacketInterceptor): () => void {
    this.incomingInterceptors.add(interceptor);
    return () => this.incomingInterceptors.delete(interceptor);
  }

  addOutgoingInterceptor(interceptor: PacketInterceptor): () => void {
    this.outgoingInterceptors.add(interceptor);
    return () => this.outgoingInterceptors.delete(interceptor);
  }

  sendPacket(type: PacketType, payload: unknown = {}, format: PacketFormat = this.defaultFormat): boolean {
    if (!this.activeSocket || this.activeSocket.readyState !== 1) return false;
    if (!this.checkAndRecordPps()) return false;
    if (type === "PING") {
      this.lastPingSentAt = Date.now();
    }
    const raw = this.codec.encode(type, payload, format);
    this.activeSocket.send(raw);
    return true;
  }

  sendRaw(data: string | Uint8Array | ArrayBuffer): boolean {
    if (!this.activeSocket || this.activeSocket.readyState !== 1) return false;
    if (!this.checkAndRecordPps()) return false;
    this.activeSocket.send(data);
    return true;
  }

  getLastPingSentAt(): number {
    return this.lastPingSentAt;
  }

  private prunePps(): void {
    const cutoff = Date.now() - 1000;
    while (this.ppsTimestamps.length > 0 && this.ppsTimestamps[0]! < cutoff) {
      this.ppsTimestamps.shift();
    }
  }

  private checkAndRecordPps(): boolean {
    if (this.maxPps <= 0) return true;
    this.prunePps();
    if (this.ppsTimestamps.length >= this.maxPps) {
      this.events.emit("socket:rate-limited", { pps: this.ppsTimestamps.length, maxPps: this.maxPps });
      return false;
    }
    this.ppsTimestamps.push(Date.now());
    return true;
  }

  private processOutgoing(
    data: string | ArrayBufferLike | Blob | ArrayBufferView,
  ): string | ArrayBufferLike | Blob | ArrayBufferView | null {
    let modified = false;
    let decoded = this.codec.decode(data, "out");
    try {
      for (const interceptor of [...this.outgoingInterceptors]) {
        const result = interceptor(decoded);
        if (result === null) {
          return null;
        }
        if (result !== undefined && result !== decoded) {
          decoded = result;
          modified = true;
        }
      }
      this.events.emit("packet:out", decoded);
    } catch {
      // Never break game send on interceptor error
    }
    if (modified && decoded.type !== "UNKNOWN") {
      return this.codec.encode(
        decoded.type,
        decoded.payload,
        typeof data === "string" ? "json" : "binary",
      );
    }
    return data;
  }

  private handleIncomingData(data: unknown): void {
    try {
      let decoded = this.codec.decode(data, "in");
      for (const interceptor of [...this.incomingInterceptors]) {
        const result = interceptor(decoded);
        if (result === null) {
          return;
        }
        if (result !== undefined) {
          decoded = result;
        }
      }
      this.events.emit("packet:in", decoded);
    } catch {
      // Never crash WebSocket message listener on malformed data or interceptor error
    }
  }

  private ensureAttached(socket: WebSocketLike): void {
    if (this.attachedSockets.has(socket)) return;

    const onOpen = () => {
      this.activeSocket = socket;
      this.events.emit("socket:open", { url: socket.url });
    };

    const onClose = (ev: unknown) => {
      if (this.activeSocket === socket) {
        this.activeSocket = null;
      }
      this.events.emit("socket:close", { url: socket.url, event: ev });
    };

    const onMessage = (ev: unknown) => {
      const data = (ev as { data?: unknown })?.data;
      if (typeof Blob !== "undefined" && data instanceof Blob) {
        void data.arrayBuffer().then((ab) => this.handleIncomingData(new Uint8Array(ab)));
        return;
      }
      this.handleIncomingData(data);
    };

    socket.addEventListener("open", onOpen);
    socket.addEventListener("close", onClose);
    socket.addEventListener("message", onMessage);

    this.attachedSockets.set(socket, () => {
      socket.removeEventListener?.("open", onOpen);
      socket.removeEventListener?.("close", onClose);
      socket.removeEventListener?.("message", onMessage);
    });
  }
}
