import type { PacketRegistry } from "../data/packets.js";
import type { SocketHook } from "./socket-hook.js";

export class GameActions {
  private readonly socket: SocketHook;

  constructor(socket: SocketHook, _packets: PacketRegistry) {
    this.socket = socket;
  }

  spawn(name: string, skin = 0): boolean {
    return this.socket.sendPacket("SPAWN", { name, skin });
  }

  move(angleOrMask: number): boolean {
    return this.socket.sendPacket("MOVE", { direction: angleOrMask });
  }

  stopMove(): boolean {
    return this.socket.sendPacket("MOVE", { direction: null });
  }

  aim(angle: number): boolean {
    return this.socket.sendPacket("ANGLE", { angle });
  }

  attack(angle?: number): boolean {
    if (angle !== undefined) {
      this.aim(angle);
    }
    return this.socket.sendPacket("ATTACK", { active: true, angle });
  }

  stopAttack(): boolean {
    return this.socket.sendPacket("STOP_ATTACK", { active: false });
  }

  selectItem(itemId: number): boolean {
    return this.socket.sendPacket("SELECT_ITEM", { itemId });
  }

  placeItem(itemId: number, angle?: number): boolean {
    this.selectItem(itemId);
    if (angle !== undefined) {
      this.aim(angle);
    }
    return this.socket.sendPacket("PLACE", { itemId, angle });
  }

  equipHat(hatId: number): boolean {
    return this.socket.sendPacket("EQUIP_HAT", { hatId });
  }

  buyHat(hatId: number): boolean {
    return this.socket.sendPacket("BUY_HAT", { hatId });
  }

  upgrade(itemId: number): boolean {
    return this.socket.sendPacket("UPGRADE", { itemId });
  }

  sendChat(message: string): boolean {
    return this.socket.sendPacket("CHAT", { message });
  }

  createClan(name: string): boolean {
    return this.socket.sendPacket("CLAN_CREATE", { name });
  }

  joinClan(clanId: string): boolean {
    return this.socket.sendPacket("CLAN_JOIN", { clanId });
  }

  leaveClan(): boolean {
    return this.socket.sendPacket("CLAN_LEAVE", {});
  }

  ping(): boolean {
    return this.socket.sendPacket("PING", { t: Date.now() });
  }
}
