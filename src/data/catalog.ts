export type ItemCategory = "weapon" | "food" | "building" | "utility";

export interface ResourceCost {
  food?: number;
  wood?: number;
  stone?: number;
  gold?: number;
}

export interface ItemDef {
  id: number;
  name: string;
  aliases?: string[];
  category: ItemCategory;
  damage?: number;
  heal?: number;
  range?: number;
  speed?: number;
  cost?: ResourceCost;
  slot?: number;
  description?: string;
}

export interface HatDef {
  id: number;
  name: string;
  aliases?: string[];
  cost: number;
  effects: string[];
  description?: string;
}

export interface MobDef {
  id: number;
  name: string;
  health: number;
  damage: number;
  hostile: boolean;
  boss?: boolean;
  goldReward: number;
}

export interface BiomeDef {
  id: string;
  name: string;
  color: string;
  speedMultiplier: number;
}

export interface RankDef {
  name: string;
  minGold: number;
  color: string;
}

/** Real Sploop.io hotbar slot indices used by `ClientPacket.SELECT_ITEM` (opcode 0). */
export const ItemSlot = {
  PRIMARY: 0,
  SECONDARY: 1,
  FOOD: 2,
  WALL: 3,
  SPIKE: 4,
  WINDMILL: 5,
  FARM: 6,
  TRAP: 7,
  PLATFORM: 8,
  SPAWN: 9,
  TURRET: 10,
} as const;

export type ItemSlotValue = (typeof ItemSlot)[keyof typeof ItemSlot];

/** Real Sploop.io hat IDs used by `ClientPacket.EQUIP_HAT` (opcode 5). */
export const Hats = {
  UNEQUIP: 0,
  BUSH: 1,
  BERSERKER: 2,
  JUNGLE: 3,
  CRYSTAL: 4,
  SPIKE_GEAR: 5,
  IMMUNITY: 6,
  BOOST: 7,
  APPLE: 8,
  SCUBA: 9,
  HOOD: 10,
  DEMOLIST: 11,
  PUMPKIN: 12,
} as const;

export type HatId = (typeof Hats)[keyof typeof Hats];

/** Sploop.io server-enforced hat equip cooldown in milliseconds. */
export const HAT_COOLDOWN_MS = 1500;

/** Real Sploop.io raw entity type bytes from binary `MOVE_UPDATE` frames. */
export const RawEntityType = {
  PLAYER: 0,
  SPIKE: 2,
  TRAP: 6,
  HARD_SPIKE: 7,
  WOOD_SPIKE: 17,
  FIREBALL: 29,
} as const;

/** Real Sploop.io primary weapon item IDs. */
export const PRIMARY_WEAPON_IDS = new Set<number>([0, 1, 2, 3, 13, 17, 28, 30, 31, 57]);

/** Real Sploop.io secondary weapon item IDs. */
export const SECONDARY_WEAPON_IDS = new Set<number>([4, 11, 15, 26, 27, 50]);

/** Curated Sploop.io age-by-age upgrade paths (weapons + utility buildings). */
export const UPGRADE_PATHS: Record<string, readonly number[]> = {
  none: [],
  katana_musket: [1, 17, 26, 27, 4, 9, 19, 8, 16],
  katana_hammer: [1, 17, 15, 9, 19, 8, 16],
  naginata_musket: [2, 28, 26, 27, 4, 9, 19, 8, 16],
  stick_shield: [3, 13, 11, 6, 19, 8, 16],
};

/**
 * Returns the Sploop.io biome name for a given Y coordinate on the 10,000x10,000 map:
 * Snow (`y < 2000`), Plains (`2000..8000`), River (`8000..9000`), Desert (`y >= 9000`).
 */
export function getBiomeAt(y: number): "snow" | "plains" | "river" | "desert" {
  if (y < 2000) return "snow";
  if (y > 8000 && y < 9000) return "river";
  if (y >= 9000) return "desert";
  return "plains";
}

/**
 * Real Sploop.io item catalog (weapons use exact server wire IDs; placeables carry their exact hotbar `slot`).
 */
export const DEFAULT_ITEMS: readonly ItemDef[] = [
  // Primary Weapons (exact Sploop.io wire IDs)
  { id: 0, name: "Tool Hammer", category: "weapon", damage: 25, range: 65, speed: 300, slot: ItemSlot.PRIMARY },
  { id: 1, name: "Stone Sword", aliases: ["Sword"], category: "weapon", damage: 35, range: 95, speed: 300, slot: ItemSlot.PRIMARY },
  { id: 2, name: "Stone Spear", aliases: ["Spear"], category: "weapon", damage: 44, range: 135, speed: 420, slot: ItemSlot.PRIMARY },
  { id: 3, name: "Stone Axe", aliases: ["Axe"], category: "weapon", damage: 30, range: 80, speed: 320, slot: ItemSlot.PRIMARY },
  { id: 13, name: "Stick", category: "weapon", damage: 10, range: 70, speed: 300, slot: ItemSlot.PRIMARY },
  { id: 17, name: "Katana", category: "weapon", damage: 40, range: 115, speed: 280, slot: ItemSlot.PRIMARY },
  { id: 28, name: "Naginata", category: "weapon", damage: 46, range: 140, speed: 390, slot: ItemSlot.PRIMARY },
  { id: 30, name: "Great Axe", category: "weapon", damage: 35, range: 85, speed: 340, slot: ItemSlot.PRIMARY },
  { id: 31, name: "Bat", category: "weapon", damage: 32, range: 90, speed: 310, slot: ItemSlot.PRIMARY },
  { id: 57, name: "Scythe", category: "weapon", damage: 48, range: 120, speed: 360, slot: ItemSlot.PRIMARY },

  // Secondary Weapons & Utilities (exact Sploop.io wire IDs)
  { id: 4, name: "Musket", category: "weapon", damage: 50, range: 600, speed: 1200, slot: ItemSlot.SECONDARY, cost: { stone: 10 } },
  { id: 11, name: "Shield", category: "utility", damage: 0, range: 60, speed: 200, slot: ItemSlot.SECONDARY },
  { id: 15, name: "Hammer", aliases: ["Great Hammer"], category: "weapon", damage: 25, range: 75, speed: 320, slot: ItemSlot.SECONDARY },
  { id: 26, name: "Bow", category: "weapon", damage: 25, range: 450, speed: 500, slot: ItemSlot.SECONDARY, cost: { wood: 4 } },
  { id: 27, name: "Crossbow", category: "weapon", damage: 35, range: 520, speed: 650, slot: ItemSlot.SECONDARY, cost: { wood: 5 } },
  { id: 50, name: "Pearl", category: "utility", damage: 0, range: 500, speed: 800, slot: ItemSlot.SECONDARY },

  // Food & Placeables (carry exact hotbar `slot` for SELECT_ITEM)
  { id: 10, name: "Apple", category: "food", heal: 20, slot: ItemSlot.FOOD, cost: { food: 10 } },
  { id: 12, name: "Cookie", category: "food", heal: 40, slot: ItemSlot.FOOD, cost: { food: 15 } },
  { id: 5, name: "Wood Wall", aliases: ["Wall"], category: "building", slot: ItemSlot.WALL, cost: { wood: 10 } },
  { id: 7, name: "Castle Wall", category: "building", slot: ItemSlot.WALL, cost: { stone: 25 } },
  { id: 18, name: "Spike", category: "building", damage: 20, slot: ItemSlot.SPIKE, cost: { wood: 20, stone: 5 } },
  { id: 20, name: "Hard Spike", category: "building", damage: 35, slot: ItemSlot.SPIKE, cost: { wood: 30, stone: 10 } },
  { id: 14, name: "Windmill", category: "building", slot: ItemSlot.WINDMILL, cost: { wood: 50, stone: 10 } },
  { id: 19, name: "Power Mill", aliases: ["Powermill"], category: "building", slot: ItemSlot.WINDMILL, cost: { wood: 100, stone: 20 } },
  { id: 9, name: "Trap", category: "building", slot: ItemSlot.TRAP, cost: { wood: 30, stone: 30 } },
  { id: 6, name: "Boost Pad", aliases: ["Boost"], category: "building", slot: ItemSlot.TRAP, cost: { wood: 5, stone: 20 } },
  { id: 8, name: "Platform", category: "building", slot: ItemSlot.PLATFORM, cost: { wood: 20 } },
  { id: 16, name: "Cosy Bed", aliases: ["Bed", "Spawn Pad"], category: "building", slot: ItemSlot.SPAWN, cost: { wood: 50, stone: 50 } },
  { id: 22, name: "Turret", category: "building", damage: 25, slot: ItemSlot.TURRET, cost: { wood: 200, stone: 150 } },
  { id: 48, name: "Roof", category: "building", slot: ItemSlot.PLATFORM, cost: { wood: 30, stone: 15 } },
];

export const DEFAULT_HATS: readonly HatDef[] = [
  { id: Hats.UNEQUIP, name: "None", aliases: ["Unequip"], cost: 0, effects: [] },
  { id: Hats.BUSH, name: "Bush Hat", aliases: ["Bush"], cost: 1000, effects: ["camouflage"] },
  { id: Hats.BERSERKER, name: "Berserker", aliases: ["Bull", "Bull Helmet"], cost: 5000, effects: ["damage_boost", "self_damage"] },
  { id: Hats.JUNGLE, name: "Jungle Gear", aliases: ["Jungle"], cost: 3000, effects: ["water_speed", "regen"] },
  { id: Hats.CRYSTAL, name: "Crystal Gear", aliases: ["Crystal"], cost: 8000, effects: ["armor", "damage_reduction"] },
  { id: Hats.SPIKE_GEAR, name: "Spike Gear", aliases: ["Spike"], cost: 4000, effects: ["reflect_damage"] },
  { id: Hats.IMMUNITY, name: "Immunity Gear", aliases: ["Immunity"], cost: 6000, effects: ["poison_immune", "trap_resist"] },
  { id: Hats.BOOST, name: "Boost Hat", aliases: ["Boost"], cost: 4500, effects: ["move_speed"] },
  { id: Hats.APPLE, name: "Apple Hat", aliases: ["Apple"], cost: 2000, effects: ["passive_heal"] },
  { id: Hats.SCUBA, name: "Scuba Gear", aliases: ["Scuba"], cost: 3500, effects: ["river_speed"] },
  { id: Hats.HOOD, name: "Hood", aliases: ["Shadow Hat"], cost: 6500, effects: ["stealth", "speed"] },
  { id: Hats.DEMOLIST, name: "Demolist", aliases: ["Tank", "Demolisher"], cost: 7000, effects: ["building_damage"] },
  { id: Hats.PUMPKIN, name: "Pumpkin Hat", aliases: ["Pumpkin"], cost: 5000, effects: ["seasonal"] },
];

export const DEFAULT_MOBS: readonly MobDef[] = [
  { id: 0, name: "Cow", health: 120, damage: 0, hostile: false, goldReward: 50 },
  { id: 1, name: "Duck", health: 80, damage: 0, hostile: false, goldReward: 40 },
  { id: 2, name: "Wolf", health: 160, damage: 20, hostile: true, goldReward: 120 },
  { id: 3, name: "Shark", health: 260, damage: 30, hostile: true, goldReward: 250 },
  { id: 4, name: "Mammoth", health: 1200, damage: 45, hostile: true, boss: true, goldReward: 2000 },
  { id: 5, name: "Dragon", health: 2000, damage: 55, hostile: true, boss: true, goldReward: 4000 },
];

export const DEFAULT_BIOMES: readonly BiomeDef[] = [
  { id: "plains", name: "Plains", color: "#788f57", speedMultiplier: 1.0 },
  { id: "snow", name: "Snow", color: "#ece5db", speedMultiplier: 0.85 },
  { id: "desert", name: "Desert", color: "#b38354", speedMultiplier: 0.95 },
  { id: "river", name: "River", color: "#2a8b9b", speedMultiplier: 0.7 },
  { id: "beach", name: "Beach", color: "#fcefbb", speedMultiplier: 0.95 },
];

export const DEFAULT_RANKS: readonly RankDef[] = [
  { name: "Bronze", minGold: 0, color: "#cd7f32" },
  { name: "Silver", minGold: 1000, color: "#c0c0c0" },
  { name: "Gold", minGold: 5000, color: "#ffd700" },
  { name: "Platinum", minGold: 15000, color: "#66e0ff" },
  { name: "Diamond", minGold: 35000, color: "#4da6ff" },
  { name: "Master", minGold: 75000, color: "#c066ff" },
  { name: "Legend", minGold: 150000, color: "#ff4d6d" },
];

export class GameData {
  private readonly items = new Map<number, ItemDef>();
  private readonly hats = new Map<number, HatDef>();
  private readonly mobs = new Map<number, MobDef>();
  private readonly biomes = new Map<string, BiomeDef>();
  private readonly ranks: RankDef[];

  constructor() {
    for (const item of DEFAULT_ITEMS) {
      this.items.set(item.id, { ...item, aliases: item.aliases ? [...item.aliases] : undefined });
    }
    for (const hat of DEFAULT_HATS) {
      this.hats.set(hat.id, {
        ...hat,
        effects: [...hat.effects],
        aliases: hat.aliases ? [...hat.aliases] : undefined,
      });
    }
    for (const mob of DEFAULT_MOBS) this.mobs.set(mob.id, { ...mob });
    for (const biome of DEFAULT_BIOMES) this.biomes.set(biome.id, { ...biome });
    this.ranks = DEFAULT_RANKS.map((r) => ({ ...r })).sort((a, b) => a.minGold - b.minGold);
  }

  getItemById(id: number): ItemDef | undefined {
    return this.items.get(id);
  }

  getItemByName(name: string): ItemDef | undefined {
    const needle = name.trim().toLowerCase();
    for (const item of this.items.values()) {
      if (item.name.toLowerCase() === needle) return item;
      if (item.aliases?.some((a) => a.toLowerCase() === needle)) return item;
    }
    return undefined;
  }

  getItemsByCategory(category: ItemCategory): ItemDef[] {
    return Array.from(this.items.values()).filter((i) => i.category === category);
  }

  registerItem(item: ItemDef): void {
    this.items.set(item.id, { ...item, aliases: item.aliases ? [...item.aliases] : undefined });
  }

  listItems(): ItemDef[] {
    return Array.from(this.items.values());
  }

  getHatById(id: number): HatDef | undefined {
    return this.hats.get(id);
  }

  getHatByName(name: string): HatDef | undefined {
    const needle = name.trim().toLowerCase();
    for (const hat of this.hats.values()) {
      if (hat.name.toLowerCase() === needle) return hat;
      if (hat.aliases?.some((a) => a.toLowerCase() === needle)) return hat;
    }
    return undefined;
  }

  registerHat(hat: HatDef): void {
    this.hats.set(hat.id, {
      ...hat,
      effects: [...hat.effects],
      aliases: hat.aliases ? [...hat.aliases] : undefined,
    });
  }

  listHats(): HatDef[] {
    return Array.from(this.hats.values());
  }

  getMobById(id: number): MobDef | undefined {
    return this.mobs.get(id);
  }

  listMobs(): MobDef[] {
    return Array.from(this.mobs.values());
  }

  getBiomeById(id: string): BiomeDef | undefined {
    return this.biomes.get(id);
  }

  getBiomeAt(y: number): "snow" | "plains" | "river" | "desert" {
    return getBiomeAt(y);
  }

  listBiomes(): BiomeDef[] {
    return Array.from(this.biomes.values());
  }

  getRankForGold(gold: number): RankDef {
    let matched = this.ranks[0]!;
    for (const rank of this.ranks) {
      if (gold >= rank.minGold) {
        matched = rank;
      }
    }
    return matched;
  }

  listRanks(): RankDef[] {
    return this.ranks.map((r) => ({ ...r }));
  }
}
