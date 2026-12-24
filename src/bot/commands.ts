import type { ChatMessage } from "../ws/world-state.js";

export type CommandPermission = "all" | "self" | "clan" | "whitelist";

export interface CommandDefinition {
  name: string;
  aliases?: string[];
  description?: string;
  permission?: CommandPermission;
  cooldownMs?: number;
  handler: (args: string[], message: ChatMessage) => void;
}

export interface CommandRouterOptions {
  prefix?: string;
  getLocalPlayerId?: () => number | null;
  isClanMate?: (senderId: number) => boolean;
  whitelistIds?: number[];
}

export class CommandRouter {
  private readonly prefix: string;
  private readonly getLocalPlayerId: () => number | null;
  private readonly isClanMate: (senderId: number) => boolean;
  private readonly whitelist: Set<number>;
  private readonly commands = new Map<string, CommandDefinition>();
  private readonly aliases = new Map<string, string>();
  private readonly lastUsed = new Map<string, number>();

  constructor(options: CommandRouterOptions = {}) {
    this.prefix = options.prefix ?? "!";
    this.getLocalPlayerId = options.getLocalPlayerId ?? (() => null);
    this.isClanMate = options.isClanMate ?? (() => false);
    this.whitelist = new Set(options.whitelistIds ?? []);
  }

  register(def: CommandDefinition): void {
    const key = def.name.toLowerCase();
    this.commands.set(key, def);
    for (const alias of def.aliases ?? []) {
      this.aliases.set(alias.toLowerCase(), key);
    }
  }

  unregister(name: string): void {
    const key = name.toLowerCase();
    const existing = this.commands.get(key);
    if (!existing) return;
    this.commands.delete(key);
    for (const alias of existing.aliases ?? []) {
      this.aliases.delete(alias.toLowerCase());
    }
  }

  addToWhitelist(playerId: number): void {
    this.whitelist.add(playerId);
  }

  handleMessage(message: ChatMessage): boolean {
    const text = message.text.trim();
    if (!text.startsWith(this.prefix)) return false;

    const parts = text.slice(this.prefix.length).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return false;

    const rawCmd = parts[0]!.toLowerCase();
    const resolved = this.commands.has(rawCmd) ? rawCmd : this.aliases.get(rawCmd);
    if (!resolved) return false;

    const def = this.commands.get(resolved)!;
    if (!this.isAuthorized(def.permission ?? "all", message.senderId)) {
      return false;
    }

    const now = Date.now();
    const cooldown = def.cooldownMs ?? 0;
    const prev = this.lastUsed.get(resolved) ?? 0;
    if (cooldown > 0 && now - prev < cooldown) {
      return false;
    }
    this.lastUsed.set(resolved, now);

    def.handler(parts.slice(1), message);
    return true;
  }

  getHelpText(): string {
    return Array.from(this.commands.values())
      .map((c) => `${this.prefix}${c.name}${c.description ? ` - ${c.description}` : ""}`)
      .join("\n");
  }

  private isAuthorized(permission: CommandPermission, senderId: number): boolean {
    if (permission === "all") return true;
    const localId = this.getLocalPlayerId();
    if (permission === "self") return localId !== null && senderId === localId;
    if (permission === "clan") {
      return (localId !== null && senderId === localId) || this.isClanMate(senderId);
    }
    if (permission === "whitelist") {
      return (localId !== null && senderId === localId) || this.whitelist.has(senderId);
    }
    return false;
  }
}
