import { HAT_COOLDOWN_MS, ItemSlot } from "../data/catalog.js";
import type { PacketRegistry } from "../data/packets.js";
import type { SocketHook } from "./socket-hook.js";
import type { WorldState } from "./world-state.js";

export interface EquipHatOptions {
  /** Send even if the 1.5s server hat cooldown has not elapsed (default: false when `respectCooldown` is true). */
  force?: boolean;
  /** Respect Sploop.io's 1.5s hat equip cooldown (default: false for backward compatibility). */
  respectCooldown?: boolean;
  /** Send `[5, hatId]` twice when the hat is not yet confirmed owned in `WorldState` (buy + equip). */
  buyIfUnowned?: boolean;
}

export class GameActions {
  private readonly socket: SocketHook;
  private readonly world?: WorldState;
  private lastHatEquipAt = -HAT_COOLDOWN_MS;

  constructor(socket: SocketHook, _packets: PacketRegistry, world?: WorldState) {
    this.socket = socket;
    this.world = world;
  }

  spawn(name: string, skin = 0): boolean {
    return this.socket.sendPacket("SPAWN", { name, skin });
  }

  move(angleOrMask: number): boolean {
    return this.socket.sendPacket("MOVE", { direction: angleOrMask });
  }

  moveAngle(angle: number): boolean {
    return this.socket.sendPacket("MOVE_ANGLE", { angle });
  }

  stopMove(): boolean {
    return this.socket.sendPacket("MOVE", { direction: 0 });
  }

  aim(angle: number): boolean {
    return this.socket.sendPacket("ANGLE", { angle });
  }

  attack(angle?: number): boolean {
    if (angle !== undefined) {
      return this.socket.sendPacket("ATTACK", { active: true, angle });
    }
    const fallbackAngle = this.world?.getLocalPlayer().angle ?? 0;
    return this.socket.sendPacket("ATTACK", { active: true, angle: fallbackAngle });
  }

  stopAttack(): boolean {
    return this.socket.sendPacket("STOP_ATTACK", { active: false });
  }

  hit(angle?: number): boolean {
    const a = this.attack(angle);
    const b = this.stopAttack();
    return a && b;
  }

  autoAttack(active: boolean): boolean {
    return this.socket.sendPacket("AUTO_ATTACK", { active });
  }

  selectItem(itemId: number): boolean {
    return this.socket.sendPacket("SELECT_ITEM", { itemId });
  }

  selectById(itemId: number): boolean {
    return this.socket.sendPacket("SELECT_BY_ID", { itemId });
  }

  /**
   * Selects a hotbar slot (`ItemSlot.PRIMARY`, `ItemSlot.SPIKE`, etc.).
   * For weapons, sends both `SELECT_BY_ID` and `SELECT_ITEM` so the active slot never desyncs.
   */
  selectSlot(slot: number): boolean {
    if (this.world) {
      const bar = this.world.getItemBar();
      if (slot === ItemSlot.SECONDARY && bar.secondary < 0) {
        slot = ItemSlot.PRIMARY;
      }
      if (slot === ItemSlot.PRIMARY && bar.primary >= 0) {
        this.selectById(bar.primary);
        return this.selectItem(ItemSlot.PRIMARY);
      }
      if (slot === ItemSlot.SECONDARY && bar.secondary >= 0) {
        this.selectById(bar.secondary);
        return this.selectItem(ItemSlot.SECONDARY);
      }
    }
    return this.selectItem(slot);
  }

  /** Restores the player's main weapon slot after placing a structure or eating food. */
  restoreWeapon(): boolean {
    const slot = this.world?.getMainWeapon() ?? ItemSlot.PRIMARY;
    return this.selectSlot(slot);
  }

  /**
   * Clean Sploop.io insta-place sequence for a hotbar slot (`ItemSlot.SPIKE`, `ItemSlot.TRAP`, `ItemSlot.FOOD`, etc.):
   * `SELECT_ITEM(slot) -> ATTACK(angle) -> STOP_ATTACK -> restoreWeapon()`.
   */
  placeSlot(slot: number, angle?: number): boolean {
    const ok1 = this.selectItem(slot);
    const ok2 = this.hit(angle);
    this.restoreWeapon();
    return ok1 && ok2;
  }

  placeItem(itemId: number, angle?: number): boolean {
    this.selectItem(itemId);
    if (angle !== undefined) {
      this.aim(angle);
    }
    return this.socket.sendPacket("PLACE", { itemId, angle });
  }

  /** Returns true when Sploop.io's 1.5s hat equip cooldown has elapsed. */
  hatReady(): boolean {
    return Date.now() - this.lastHatEquipAt >= HAT_COOLDOWN_MS;
  }

  /** Returns `0..1` progress toward the 1.5s hat equip cooldown completing. */
  hatCooldownProgress(): number {
    const elapsed = Date.now() - this.lastHatEquipAt;
    return Math.max(0, Math.min(1, elapsed / HAT_COOLDOWN_MS));
  }

  equipHat(hatId: number, options: EquipHatOptions = {}): boolean {
    if (options.respectCooldown && !options.force && !this.hatReady()) {
      return false;
    }
    if (this.world && !options.force && this.world.getLocalPlayer().activeHatId === hatId && hatId !== 0) {
      return false;
    }
    const sent1 = this.socket.sendPacket("EQUIP_HAT", { hatId });
    let sent2 = false;
    if (options.buyIfUnowned && hatId !== 0 && (!this.world || !this.world.isOwnedHat(hatId))) {
      sent2 = this.socket.sendPacket("EQUIP_HAT", { hatId });
    }
    if (!sent1 && !sent2) return false;
    this.lastHatEquipAt = Date.now();
    return true;
  }

  buyHat(hatId: number): boolean {
    return this.socket.sendPacket("BUY_HAT", { hatId });
  }

  upgrade(itemId: number): boolean {
    this.world?.recordOwnedWeapon(itemId);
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

  acceptClanRequest(accept = true): boolean {
    return this.socket.sendPacket("ACCEPT_DECLINE", { accept });
  }

  ping(): boolean {
    return this.socket.sendPacket("PING", { t: Date.now() });
  }
}
