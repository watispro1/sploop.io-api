import type { EventBus } from "../core/events.js";
import type { DecodedPacket } from "./codec.js";

export type EntityType = "player" | "building" | "mob" | "projectile" | "resource" | "unknown";

export interface Resources {
  food: number;
  wood: number;
  stone: number;
  gold: number;
}

export interface Entity {
  id: number;
  type: EntityType;
  name?: string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  angle?: number;
  radius?: number;
  health?: number;
  maxHealth?: number;
  clanId?: string | null;
  itemId?: number;
  hatId?: number;
  ownerId?: number;
}

export interface PlayerState {
  id: number | null;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  health: number;
  maxHealth: number;
  alive: boolean;
  resources: Resources;
  activeItemId: number;
  activeHatId: number;
  clanId: string | null;
  kills: number;
}

export interface LeaderboardEntry {
  id: number;
  name: string;
  score: number;
  rank: number;
}

export interface ChatMessage {
  senderId: number;
  senderName: string;
  text: string;
  timestamp: number;
}

function createInitialPlayer(): PlayerState {
  return {
    id: null,
    name: "",
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    health: 100,
    maxHealth: 100,
    alive: false,
    resources: { food: 0, wood: 0, stone: 0, gold: 0 },
    activeItemId: 0,
    activeHatId: 0,
    clanId: null,
    kills: 0,
  };
}

export interface WorldStateOptions {
  maxChatHistory?: number;
  getLastPingSentAt?: () => number;
}

export class WorldState {
  private readonly events: EventBus<Record<string, unknown>>;
  private readonly entities = new Map<number, Entity>();
  private readonly maxChatHistory: number;
  private readonly getLastPingSentAt?: () => number;
  private localPlayer: PlayerState = createInitialPlayer();
  private leaderboard: LeaderboardEntry[] = [];
  private chatHistory: ChatMessage[] = [];
  private ping = 0;
  private connected = false;
  private serverUrl: string | null = null;
  private unsubs: Array<() => void> = [];

  constructor(events: EventBus<Record<string, unknown>>, optionsOrMaxChat: number | WorldStateOptions = 100) {
    this.events = events;
    if (typeof optionsOrMaxChat === "number") {
      this.maxChatHistory = optionsOrMaxChat;
    } else {
      this.maxChatHistory = optionsOrMaxChat.maxChatHistory ?? 100;
      this.getLastPingSentAt = optionsOrMaxChat.getLastPingSentAt;
    }
    this.attach();
  }

  attach(): void {
    if (this.unsubs.length > 0) return;
    this.unsubs.push(
      this.events.on("packet:in", (pkt) => {
        if (pkt && typeof pkt === "object" && "type" in pkt) {
          this.applyPacket(pkt as DecodedPacket);
        }
      }),
      this.events.on("socket:open", (info) => {
        this.connected = true;
        this.serverUrl = (info as { url?: string })?.url ?? null;
      }),
      this.events.on("socket:close", () => {
        this.connected = false;
      }),
    );
  }

  destroy(): void {
    for (const off of this.unsubs) off();
    this.unsubs = [];
  }

  reset(): void {
    this.entities.clear();
    this.localPlayer = createInitialPlayer();
    this.leaderboard = [];
    this.chatHistory = [];
    this.ping = 0;
  }

  isConnected(): boolean {
    return this.connected;
  }

  getServerUrl(): string | null {
    return this.serverUrl;
  }

  getPing(): number {
    return this.ping;
  }

  setPing(ms: number): void {
    this.ping = Math.max(0, Math.round(ms));
  }

  getLocalPlayer(): PlayerState {
    return {
      ...this.localPlayer,
      resources: { ...this.localPlayer.resources },
    };
  }

  setLocalPlayer(patch: Partial<PlayerState>): void {
    this.localPlayer = {
      ...this.localPlayer,
      ...patch,
      resources: patch.resources
        ? { ...this.localPlayer.resources, ...patch.resources }
        : this.localPlayer.resources,
    };
  }

  upsertEntity(entity: Entity): void {
    const isNew = !this.entities.has(entity.id);
    const prev = this.entities.get(entity.id);
    const cleaned: Partial<Entity> = {};
    for (const [k, v] of Object.entries(entity)) {
      if (v !== undefined) {
        (cleaned as Record<string, unknown>)[k] = v;
      }
    }
    const merged: Entity = prev
      ? { ...prev, ...cleaned, id: entity.id, x: entity.x, y: entity.y }
      : ({ ...cleaned, id: entity.id, type: entity.type ?? "unknown", x: entity.x, y: entity.y } as Entity);
    this.entities.set(entity.id, merged);

    if (this.localPlayer.id !== null && entity.id === this.localPlayer.id) {
      const prevHp = this.localPlayer.health;
      this.localPlayer.x = merged.x;
      this.localPlayer.y = merged.y;
      if (merged.vx !== undefined) this.localPlayer.vx = merged.vx;
      if (merged.vy !== undefined) this.localPlayer.vy = merged.vy;
      if (merged.angle !== undefined) this.localPlayer.angle = merged.angle;
      if (merged.health !== undefined) {
        this.localPlayer.health = merged.health;
        if (this.localPlayer.alive && merged.health < prevHp - 0.5) {
          this.events.emit("player:damage", {
            previous: prevHp,
            current: merged.health,
            delta: prevHp - merged.health,
          });
        }
      }
      if (merged.maxHealth !== undefined) this.localPlayer.maxHealth = merged.maxHealth;
      if (merged.clanId !== undefined) this.localPlayer.clanId = merged.clanId;
      if (merged.itemId !== undefined) this.localPlayer.activeItemId = merged.itemId;
      if (merged.hatId !== undefined) this.localPlayer.activeHatId = merged.hatId;
    }

    if (isNew) {
      this.events.emit("entity:add", merged);
    }
  }

  removeEntity(id: number): void {
    const existing = this.entities.get(id);
    if (!existing) return;
    this.entities.delete(id);
    this.events.emit("entity:remove", existing);
  }

  getEntity(id: number): Entity | undefined {
    return this.entities.get(id);
  }

  getEntities(): Entity[] {
    return Array.from(this.entities.values());
  }

  getPlayers(): Entity[] {
    return this.getEntities().filter((e) => e.type === "player");
  }

  getEnemies(): Entity[] {
    return this.getPlayers().filter((e) => {
      if (this.localPlayer.id !== null && e.id === this.localPlayer.id) return false;
      if (this.localPlayer.clanId && e.clanId && e.clanId === this.localPlayer.clanId) return false;
      return true;
    });
  }

  getBuildings(): Entity[] {
    return this.getEntities().filter((e) => e.type === "building");
  }

  getTeammates(): Entity[] {
    if (!this.localPlayer.clanId) return [];
    return this.getPlayers().filter(
      (e) => e.id !== this.localPlayer.id && e.clanId === this.localPlayer.clanId,
    );
  }

  getMobs(): Entity[] {
    return this.getEntities().filter((e) => e.type === "mob");
  }

  getProjectiles(): Entity[] {
    return this.getEntities().filter((e) => e.type === "projectile");
  }

  getDistanceTo(target: { x: number; y: number }): number {
    return Math.hypot(target.x - this.localPlayer.x, target.y - this.localPlayer.y);
  }

  getAngleTo(target: { x: number; y: number }): number {
    return Math.atan2(target.y - this.localPlayer.y, target.x - this.localPlayer.x);
  }

  getNearestEntity(filter?: (entity: Entity) => boolean): Entity | undefined {
    let best: Entity | undefined;
    let bestDistSq = Infinity;
    for (const entity of this.entities.values()) {
      if (filter && !filter(entity)) continue;
      const dx = entity.x - this.localPlayer.x;
      const dy = entity.y - this.localPlayer.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = entity;
      }
    }
    return best;
  }

  getLeaderboard(): LeaderboardEntry[] {
    return this.leaderboard.map((e) => ({ ...e }));
  }

  getChatHistory(): ChatMessage[] {
    return this.chatHistory.map((m) => ({ ...m }));
  }

  applyPacket(packet: DecodedPacket): void {
    const payload = packet.payload;
    switch (packet.type) {
      case "SPAWN_ACK": {
        if (Array.isArray(payload)) {
          const id = Number(payload[0]);
          if (!Number.isNaN(id)) this.localPlayer.id = id;
          if (typeof payload[1] === "string") this.localPlayer.name = payload[1];
          this.localPlayer.health = 100;
          this.localPlayer.maxHealth = 100;
          this.localPlayer.alive = true;
          this.events.emit("player:spawn", this.getLocalPlayer());
          break;
        }
        if (!payload || typeof payload !== "object") return;
        const p = payload as Record<string, unknown>;
        this.localPlayer.id = typeof p.id === "number" ? p.id : this.localPlayer.id;
        this.localPlayer.name = typeof p.name === "string" ? p.name : this.localPlayer.name;
        this.localPlayer.x = typeof p.x === "number" ? p.x : this.localPlayer.x;
        this.localPlayer.y = typeof p.y === "number" ? p.y : this.localPlayer.y;
        this.localPlayer.health = 100;
        this.localPlayer.alive = true;
        this.events.emit("player:spawn", this.getLocalPlayer());
        break;
      }
      case "DEATH": {
        this.localPlayer.alive = false;
        this.localPlayer.health = 0;
        this.events.emit("player:death", this.getLocalPlayer());
        break;
      }
      case "UPDATE_ENTITIES": {
        if (!Array.isArray(payload)) return;
        for (const raw of payload) {
          if (!raw || typeof raw !== "object") continue;
          const e = raw as Record<string, unknown>;
          if (typeof e.id !== "number") continue;
          if (e.removed === true) {
            this.removeEntity(e.id);
            continue;
          }
          if (typeof e.x !== "number" || typeof e.y !== "number") continue;
          const existing = this.entities.get(e.id);
          this.upsertEntity({
            id: e.id,
            type: (typeof e.type === "string" ? e.type : existing?.type ?? "unknown") as EntityType,
            name: typeof e.name === "string" ? e.name : undefined,
            x: e.x,
            y: e.y,
            vx: typeof e.vx === "number" ? e.vx : undefined,
            vy: typeof e.vy === "number" ? e.vy : undefined,
            angle: typeof e.angle === "number" ? e.angle : undefined,
            radius: typeof e.radius === "number" ? e.radius : undefined,
            health: typeof e.health === "number" ? e.health : undefined,
            maxHealth: typeof e.maxHealth === "number" ? e.maxHealth : undefined,
            clanId: typeof e.clanId === "string" || e.clanId === null ? e.clanId : undefined,
            itemId: typeof e.itemId === "number" ? e.itemId : undefined,
            hatId: typeof e.hatId === "number" ? e.hatId : undefined,
            ownerId: typeof e.ownerId === "number" ? e.ownerId : undefined,
          });
        }
        break;
      }
      case "REMOVE_ENTITY": {
        const id =
          typeof payload === "number"
            ? payload
            : payload && typeof payload === "object" && typeof (payload as { id?: unknown }).id === "number"
              ? (payload as { id: number }).id
              : null;
        if (id !== null) this.removeEntity(id);
        break;
      }
      case "UPDATE_HEALTH": {
        if (!payload || typeof payload !== "object") return;
        const p = payload as Record<string, unknown>;
        const targetId = typeof p.id === "number" ? p.id : this.localPlayer.id;
        const nextHp = typeof p.health === "number" ? p.health : null;
        if (nextHp === null) return;
        if (targetId === this.localPlayer.id) {
          const prevHp = this.localPlayer.health;
          this.localPlayer.health = nextHp;
          if (typeof p.maxHealth === "number") this.localPlayer.maxHealth = p.maxHealth;
          if (nextHp < prevHp) {
            this.events.emit("player:damage", {
              previous: prevHp,
              current: nextHp,
              delta: prevHp - nextHp,
            });
          }
        }
        if (targetId !== null && this.entities.has(targetId)) {
          this.entities.get(targetId)!.health = nextHp;
        }
        break;
      }
      case "UPDATE_RESOURCES": {
        if (!payload || typeof payload !== "object") return;
        const r = payload as Partial<Resources>;
        if (typeof r.food === "number") this.localPlayer.resources.food = r.food;
        if (typeof r.wood === "number") this.localPlayer.resources.wood = r.wood;
        if (typeof r.stone === "number") this.localPlayer.resources.stone = r.stone;
        if (typeof r.gold === "number") this.localPlayer.resources.gold = r.gold;
        this.events.emit("player:resources", { ...this.localPlayer.resources });
        break;
      }
      case "LEADERBOARD": {
        if (!Array.isArray(payload)) return;
        this.leaderboard = payload
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
          .map((item, idx) => ({
            id: typeof item.id === "number" ? item.id : idx,
            name: typeof item.name === "string" ? item.name : "Unknown",
            score: typeof item.score === "number" ? item.score : 0,
            rank: typeof item.rank === "number" ? item.rank : idx + 1,
          }));
        this.events.emit("leaderboard:update", this.getLeaderboard());
        break;
      }
      case "CHAT_BROADCAST": {
        let senderId = -1;
        let senderName: string | undefined;
        let text: string | undefined;
        let timestamp = Date.now();

        if (Array.isArray(payload)) {
          if (typeof payload[1] === "string") {
            senderId = Number(payload[0]) || -1;
            text = payload[1];
          } else if (Array.isArray(payload[0]) && typeof payload[0][1] === "string") {
            senderId = Number(payload[0][0]) || -1;
            text = String(payload[0][1]);
          } else if (typeof payload[0] === "string") {
            text = payload[0];
          }
        } else if (typeof payload === "string") {
          text = payload;
        } else if (payload && typeof payload === "object") {
          const m = payload as Record<string, unknown>;
          if (typeof m.text === "string") text = m.text;
          if (typeof m.senderId === "number") senderId = m.senderId;
          if (typeof m.senderName === "string") senderName = m.senderName;
          if (typeof m.timestamp === "number") timestamp = m.timestamp;
        }

        if (!text) return;
        const resolvedName =
          senderName ??
          (senderId === this.localPlayer.id && this.localPlayer.name
            ? this.localPlayer.name
            : this.entities.get(senderId)?.name ?? "Unknown");

        const msg: ChatMessage = { senderId, senderName: resolvedName, text, timestamp };
        this.chatHistory.push(msg);
        if (this.chatHistory.length > this.maxChatHistory) {
          this.chatHistory.shift();
        }
        this.events.emit("chat:message", msg);
        break;
      }
      case "CLAN_UPDATE":
      case "CLAN_JOIN_CREATE": {
        if (!payload || typeof payload !== "object") return;
        const c = payload as Record<string, unknown>;
        if (typeof c.clanId === "string" || c.clanId === null) {
          this.localPlayer.clanId = c.clanId;
        }
        break;
      }
      case "CLAN_DELETE": {
        this.localPlayer.clanId = null;
        break;
      }
      case "KILL_UPDATE": {
        if (Array.isArray(payload) && typeof payload[0] === "number") {
          this.localPlayer.kills = payload[0];
        } else if (payload && typeof payload === "object" && typeof (payload as { kills?: unknown }).kills === "number") {
          this.localPlayer.kills = (payload as { kills: number }).kills;
        }
        break;
      }
      case "KILLED": {
        this.localPlayer.kills++;
        this.events.emit("stats:kill", { victim: typeof payload === "string" ? payload : undefined });
        break;
      }
      case "PONG": {
        if (typeof payload === "number" && !Number.isNaN(payload)) {
          this.setPing(payload);
        } else if (payload && typeof payload === "object" && typeof (payload as { rtt?: unknown }).rtt === "number") {
          this.setPing((payload as { rtt: number }).rtt);
        } else if (this.getLastPingSentAt) {
          const sentAt = this.getLastPingSentAt();
          if (sentAt > 0) {
            this.setPing(Date.now() - sentAt);
          }
        }
        break;
      }
      default:
        break;
    }
  }
}
