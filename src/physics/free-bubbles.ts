import { BASIN } from "./water.ts";
import type { WaterField } from "./water-field.ts";

export const MAX_FREE_BUBBLES = 12;
export type FreeBubble = {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  rise: number;
  age: number;
  popping: number;
};
export type FreeBubbleSnapshot = { serial: number; pops: number; bubbles: FreeBubble[] };
const POP_SECONDS = 0.12;
export function freeBubbleScale(bubble: Readonly<FreeBubble>): number {
  return bubble.popping < 0 ? 1 : Math.max(0, 1 - bubble.popping / POP_SECONDS);
}

/** Bounded cosmetic physics on PHYS.step. Snapshots include both active slots and the next seed. */
export class FreeBubblePool {
  private bubbles: FreeBubble[] = [];
  private serial = 0;
  pops = 0;
  get states(): readonly FreeBubble[] {
    return this.bubbles;
  }
  clear(): void {
    this.bubbles.length = 0;
  }
  reset(): void {
    this.clear();
    this.serial = 0;
    this.pops = 0;
  }
  emit(
    origin: { x: number; y: number; z: number; radius: number; yaw: number; id: number },
    level: number,
    intensity: number,
  ): void {
    const count = 1 + Math.floor(Math.max(0, Math.min(1, intensity)) * 2.99);
    for (let i = 0; i < count; i++) {
      const id = ++this.serial,
        seed = ((Math.imul(id ^ origin.id, 1664525) + 1013904223) >>> 0) / 4294967296;
      const radius = 0.0014 + seed * 0.0012,
        angle = origin.yaw + (i - (count - 1) / 2) * 0.6;
      let x = origin.x + Math.sin(angle) * (origin.radius + radius * 1.3),
        z = origin.z + Math.cos(angle) * (origin.radius + radius * 1.3);
      const edge = Math.hypot(x / BASIN.rx, z / BASIN.rz);
      if (edge > 0.96) {
        x *= 0.96 / edge;
        z *= 0.96 / edge;
      }
      const y = Math.max(BASIN.bottom + radius * 2, Math.min(level - 0.02, origin.y + origin.radius * 0.2));
      if (this.bubbles.length === MAX_FREE_BUBBLES) this.bubbles.shift();
      this.bubbles.push({ id, x, y, z, radius, rise: 0.025 + seed * 0.008, age: 0, popping: -1 });
    }
  }
  step(water: WaterField, dt: number, enabled: boolean): void {
    if (!enabled) {
      this.clear();
      return;
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i]!;
      b.age += dt;
      if (b.popping >= 0) {
        b.popping += dt;
        if (b.popping >= POP_SECONDS) this.bubbles.splice(i, 1);
        continue;
      }
      b.y += b.rise * dt;
      b.x += Math.sin(b.id * 2.3 + b.age * 3) * 0.0005 * dt;
      b.z += Math.cos(b.id * 1.7 + b.age * 2) * 0.0005 * dt;
      const level = water.sample(b.x, b.z).height;
      if (b.y + b.radius >= level) {
        b.y = level - b.radius;
        b.popping = 0;
        this.pops++;
        water.addImpulse(b.x, b.z, 0.024, 0.000002);
      }
    }
  }
  snapshot(): FreeBubbleSnapshot {
    return structuredClone({ serial: this.serial, pops: this.pops, bubbles: this.bubbles });
  }
  restore(snapshot?: FreeBubbleSnapshot): void {
    if (!snapshot) {
      this.reset();
      return;
    }
    if (
      !Number.isSafeInteger(snapshot.serial) ||
      snapshot.serial < 0 ||
      !Number.isSafeInteger(snapshot.pops) ||
      snapshot.pops < 0 ||
      !Array.isArray(snapshot.bubbles) ||
      snapshot.bubbles.length > MAX_FREE_BUBBLES ||
      snapshot.bubbles.some(
        (b) =>
          !Number.isSafeInteger(b.id) ||
          b.id <= 0 ||
          b.id > snapshot.serial ||
          ![b.x, b.y, b.z, b.radius, b.rise, b.age, b.popping].every(Number.isFinite) ||
          b.radius <= 0 ||
          b.radius > 0.005 ||
          b.age < 0 ||
          b.popping < -1 ||
          b.popping > POP_SECONDS,
      )
    )
      throw new Error("Instantané de bulles invalide.");
    this.serial = snapshot.serial;
    this.pops = snapshot.pops;
    this.bubbles = structuredClone(snapshot.bubbles);
  }
}
