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

export const DEFAULT_ITEMS: readonly ItemDef[] = [
  // Weapons
  { id: 0, name: "Tool Hammer", category: "weapon", damage: 25, range: 65, speed: 300, slot: 0 },
  { id: 1, name: "Sword", category: "weapon", damage: 35, range: 95, speed: 300, slot: 0 },
  { id: 2, name: "Spear", category: "weapon", damage: 44, range: 135, speed: 420, slot: 0 },
  { id: 3, name: "Katana", category: "weapon", damage: 40, range: 115, speed: 280, slot: 0 },
  { id: 4, name: "Great Axe", category: "weapon", damage: 35, range: 85, speed: 340, slot: 0 },
  { id: 5, name: "Stick", category: "weapon", damage: 10, range: 70, speed: 300, slot: 0 },
  { id: 6, name: "Bow", category: "weapon", damage: 25, range: 450, speed: 500, slot: 1, cost: { wood: 4 } },
  { id: 7, name: "Crossbow", category: "weapon", damage: 35, range: 520, speed: 650, slot: 1, cost: { wood: 5 } },
  { id: 8, name: "Musket", category: "weapon", damage: 50, range: 600, speed: 1200, slot: 1, cost: { stone: 10 } },
  { id: 9, name: "Shield", category: "utility", damage: 0, range: 60, speed: 200, slot: 1 },
  // Food
  { id: 10, name: "Apple", category: "food", heal: 20, slot: 2, cost: { food: 10 } },
  { id: 11, name: "Cookie", category: "food", heal: 40, slot: 2, cost: { food: 15 } },
  // Buildings
  { id: 12, name: "Wood Wall", category: "building", slot: 3, cost: { wood: 10 } },
  { id: 13, name: "Castle Wall", category: "building", slot: 3, cost: { stone: 25 } },
  { id: 14, name: "Spike", category: "building", damage: 20, slot: 4, cost: { wood: 20, stone: 5 } },
  { id: 15, name: "Hard Spike", category: "building", damage: 35, slot: 4, cost: { wood: 30, stone: 10 } },
  { id: 16, name: "Windmill", category: "building", slot: 5, cost: { wood: 50, stone: 10 } },
  { id: 17, name: "Power Mill", category: "building", slot: 5, cost: { wood: 100, stone: 20 } },
  { id: 18, name: "Trap", category: "building", slot: 6, cost: { wood: 30, stone: 30 } },
  { id: 19, name: "Boost Pad", category: "building", slot: 6, cost: { wood: 5, stone: 20 } },
  { id: 20, name: "Turret", category: "building", damage: 25, slot: 7, cost: { wood: 200, stone: 150 } },
  { id: 21, name: "Platform", category: "building", slot: 7, cost: { wood: 20 } },
  { id: 22, name: "Teleporter", category: "building", slot: 7, cost: { wood: 60, stone: 60 } },
];

export const DEFAULT_HATS: readonly HatDef[] = [
  { id: 0, name: "None", cost: 0, effects: [] },
  { id: 1, name: "Bush Hat", cost: 1000, effects: ["camouflage"] },
  { id: 2, name: "Berserker", cost: 5000, effects: ["damage_boost", "self_damage"] },
  { id: 3, name: "Jungle Gear", cost: 3000, effects: ["water_speed", "regen"] },
  { id: 4, name: "Crystal Gear", cost: 8000, effects: ["armor", "damage_reduction"] },
  { id: 5, name: "Spike Gear", cost: 4000, effects: ["reflect_damage"] },
  { id: 6, name: "Immunity Gear", cost: 6000, effects: ["poison_immune", "trap_resist"] },
  { id: 7, name: "Boost Hat", cost: 4500, effects: ["move_speed"] },
  { id: 8, name: "Apple Hat", cost: 2000, effects: ["passive_heal"] },
  { id: 9, name: "Demolist", cost: 7000, effects: ["building_damage"] },
  { id: 10, name: "Shadow Hat", cost: 6500, effects: ["stealth", "speed"] },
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
  { id: "grass", name: "Grassland", color: "#788f57", speedMultiplier: 1.0 },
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
    for (const item of DEFAULT_ITEMS) this.items.set(item.id, { ...item });
    for (const hat of DEFAULT_HATS) this.hats.set(hat.id, { ...hat, effects: [...hat.effects] });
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
    }
    return undefined;
  }

  getItemsByCategory(category: ItemCategory): ItemDef[] {
    return Array.from(this.items.values()).filter((i) => i.category === category);
  }

  registerItem(item: ItemDef): void {
    this.items.set(item.id, { ...item });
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
    }
    return undefined;
  }

  registerHat(hat: HatDef): void {
    this.hats.set(hat.id, { ...hat, effects: [...hat.effects] });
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
