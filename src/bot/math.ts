export interface CircleObstacle {
  x: number;
  y: number;
  radius: number;
}

export class Vec2 {
  readonly x: number;
  readonly y: number;

  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  static fromAngle(radians: number, length = 1): Vec2 {
    return new Vec2(Math.cos(radians) * length, Math.sin(radians) * length);
  }

  add(other: { x: number; y: number }): Vec2 {
    return new Vec2(this.x + other.x, this.y + other.y);
  }

  sub(other: { x: number; y: number }): Vec2 {
    return new Vec2(this.x - other.x, this.y - other.y);
  }

  scale(scalar: number): Vec2 {
    return new Vec2(this.x * scalar, this.y * scalar);
  }

  length(): number {
    return Math.hypot(this.x, this.y);
  }

  normalize(): Vec2 {
    const len = this.length();
    return len === 0 ? new Vec2(0, 0) : new Vec2(this.x / len, this.y / len);
  }

  distanceTo(other: { x: number; y: number }): number {
    return Math.hypot(other.x - this.x, other.y - this.y);
  }

  angleTo(other: { x: number; y: number }): number {
    return Math.atan2(other.y - this.y, other.x - this.x);
  }

  dot(other: { x: number; y: number }): number {
    return this.x * other.x + this.y * other.y;
  }

  lerp(other: { x: number; y: number }, t: number): Vec2 {
    return new Vec2(this.x + (other.x - this.x) * t, this.y + (other.y - this.y) * t);
  }

  clone(): Vec2 {
    return new Vec2(this.x, this.y);
  }
}

export const GameMath = {
  normalizeAngle(angle: number): number {
    let a = angle % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a <= -Math.PI) a += Math.PI * 2;
    return a;
  },

  angleDiff(from: number, to: number): number {
    return GameMath.normalizeAngle(to - from);
  },

  predictPosition(
    targetPos: Vec2,
    targetVel: Vec2,
    projectileSpeed: number,
    origin: Vec2,
  ): Vec2 {
    if (projectileSpeed <= 0) return targetPos.clone();
    const dist = origin.distanceTo(targetPos);
    const travelTime = dist / projectileSpeed;
    return targetPos.add(targetVel.scale(travelTime));
  },

  circlesOverlap(a: CircleObstacle, b: CircleObstacle): boolean {
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    return dist < a.radius + b.radius;
  },

  computeAvoidanceVector(
    position: Vec2,
    obstacles: CircleObstacle[],
    selfRadius = 25,
    margin = 20,
  ): Vec2 {
    let avoidX = 0;
    let avoidY = 0;
    for (const obs of obstacles) {
      const dx = position.x - obs.x;
      const dy = position.y - obs.y;
      const dist = Math.hypot(dx, dy);
      const minClearance = obs.radius + selfRadius + margin;
      if (dist < minClearance) {
        const push = (minClearance - dist) / Math.max(minClearance, 1);
        const nx = dist === 0 ? 1 : dx / dist;
        const ny = dist === 0 ? 0 : dy / dist;
        avoidX += nx * push;
        avoidY += ny * push;
      }
    }
    return new Vec2(avoidX, avoidY);
  },
};
