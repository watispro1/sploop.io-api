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
}

export class SocketHook {
  private readonly events: EventBus<Record<string, unknown>>;
  private readonly codec: PacketCodec;
  private readonly globalObject: Record<string, unknown>;
  private readonly defaultFormat: PacketFormat;
  private readonly incomingInterceptors = new Set<PacketInterceptor>();
  private readonly outgoingInterceptors = new Set<PacketInterceptor>();

  private originalWebSocket: unknown = null;
  private activeSocket: WebSocketLike | null = null;
  private hooked = false;
  private lastPingSentAt = 0;

  constructor(options: SocketHookOptions) {
    this.events = options.events;
    this.codec = options.codec;
    this.globalObject = options.globalObject ?? (globalThis as unknown as Record<string, unknown>);
    this.defaultFormat = options.defaultFormat ?? "json";
  }

  hook(): void {
    if (this.hooked) return;
    const NativeWS = this.globalObject.WebSocket as (new (url: string, protocols?: string | string[]) => WebSocketLike) | undefined;
    if (typeof NativeWS !== "function") return;

    this.originalWebSocket = NativeWS;
    const self = this;

    const ProxiedWebSocket = new Proxy(NativeWS, {
      construct(target, args: [string, (string | string[])?], newTarget) {
        const instance = Reflect.construct(target, args, newTarget) as WebSocketLike;
        self.attachSocket(instance);
        return instance;
      },
    });

    this.globalObject.WebSocket = ProxiedWebSocket;
    this.hooked = true;
  }

  unhook(): void {
    if (!this.hooked) return;
    if (this.originalWebSocket) {
      this.globalObject.WebSocket = this.originalWebSocket;
      this.originalWebSocket = null;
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
    if (type === "PING") {
      this.lastPingSentAt = Date.now();
    }
    const raw = this.codec.encode(type, payload, format);
    this.activeSocket.send(raw);
    return true;
  }

  sendRaw(data: string | Uint8Array | ArrayBuffer): boolean {
    if (!this.activeSocket || this.activeSocket.readyState !== 1) return false;
    this.activeSocket.send(data);
    return true;
  }

  getLastPingSentAt(): number {
    return this.lastPingSentAt;
  }

  private attachSocket(socket: WebSocketLike): void {
    this.activeSocket = socket;
    const nativeSend = socket.send.bind(socket);

    socket.send = (data: string | ArrayBufferLike | Blob | ArrayBufferView): void => {
      let decoded = this.codec.decode(data, "out");
      for (const interceptor of [...this.outgoingInterceptors]) {
        const result = interceptor(decoded);
        if (result === null) {
          return;
        }
        if (result !== undefined) {
          decoded = result;
        }
      }
      this.events.emit("packet:out", decoded);
      const outData =
        decoded.type !== "UNKNOWN" && decoded.raw !== data
          ? this.codec.encode(decoded.type, decoded.payload, this.defaultFormat)
          : data;
      nativeSend(outData);
    };

    socket.addEventListener("open", () => {
      this.events.emit("socket:open", { url: socket.url });
    });

    socket.addEventListener("close", (ev) => {
      if (this.activeSocket === socket) {
        this.activeSocket = null;
      }
      this.events.emit("socket:close", { url: socket.url, event: ev });
    });

    socket.addEventListener("message", (ev) => {
      const data = (ev as { data?: unknown })?.data;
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
    });
  }
}
