import type { Entity, EntityType, WorldState } from "../ws/world-state.js";

export type TargetSortBy = "nearest" | "lowestHealth" | "highestHealth";

export interface TargetFilter {
  types?: EntityType[];
  excludeSelf?: boolean;
  excludeClan?: boolean;
  maxRange?: number;
  sortBy?: TargetSortBy;
  predicate?: (entity: Entity) => boolean;
  scorer?: (entity: Entity, distance: number) => number;
}

export class TargetSelector {
  private readonly world: WorldState;

  constructor(world: WorldState) {
    this.world = world;
  }

  selectAll(filter: TargetFilter = {}): Entity[] {
    const me = this.world.getLocalPlayer();
    const excludeSelf = filter.excludeSelf ?? true;
    const excludeClan = filter.excludeClan ?? true;
    const allowedTypes = filter.types ? new Set(filter.types) : null;

    const candidates = this.world.getEntities().filter((e) => {
      if (excludeSelf && me.id !== null && e.id === me.id) return false;
      if (excludeClan && me.clanId && e.clanId && e.clanId === me.clanId) return false;
      if (allowedTypes && !allowedTypes.has(e.type)) return false;
      if (filter.maxRange !== undefined) {
        const dist = Math.hypot(e.x - me.x, e.y - me.y);
        if (dist > filter.maxRange) return false;
      }
      if (filter.predicate && !filter.predicate(e)) return false;
      return true;
    });

    const scored = candidates.map((entity) => {
      const dist = Math.hypot(entity.x - me.x, entity.y - me.y);
      let score: number;
      if (filter.scorer) {
        score = filter.scorer(entity, dist);
      } else if (filter.sortBy === "lowestHealth") {
        score = entity.health ?? Infinity;
      } else if (filter.sortBy === "highestHealth") {
        score = -(entity.health ?? 0);
      } else {
        score = dist;
      }
      return { entity, score };
    });

    scored.sort((a, b) => a.score - b.score);
    return scored.map((s) => s.entity);
  }

  select(filter: TargetFilter = {}): Entity | undefined {
    return this.selectAll(filter)[0];
  }
}
