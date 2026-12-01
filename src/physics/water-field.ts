import { PHYS } from "../constants.ts";
import { BASIN } from "./water.ts";

export type WaterSample = { height: number; dx: number; dz: number; vy: number };
export type WaterFieldSnapshot = {
  nx: number;
  nz: number;
  reflection: number;
  damping: number;
  ticks: number;
  height: number[];
  velocity: number[];
};
export const WATER_SPEED = 0.24; // 60 cm across in 2.5 seconds.
export const WATER_LIMIT = 0.014; // 5 mm below the coping even at constructive interference.

/** Damped shallow-water wave equation, kick/drift at PHYS.step. Metres, seconds.
 * A stair-step elliptical Neumann wall reflects; its impedance absorbs the
 * fraction (1-r)/(1+r). No wall clock, random source or renderer-owned state.
 */
export class WaterField {
  readonly nx: number;
  readonly nz: number;
  readonly sx: number;
  readonly sz: number;
  readonly reflection: number;
  readonly damping: number;
  readonly heights: Float64Array;
  readonly velocities: Float64Array;
  readonly mask: Uint8Array;
  readonly active: Int32Array;
  private readonly left: Int32Array;
  private readonly right: Int32Array;
  private readonly back: Int32Array;
  private readonly front: Int32Array;
  private readonly decay: Float64Array;
  ticks = 0;
  revision = 0;

  constructor(quality: "high" | "eco" = "high", reflection = 0.85, damping = 0.32) {
    if (!(reflection >= 0 && reflection <= 1) || !(damping >= 0 && Number.isFinite(damping)))
      throw new Error("Invalid water damping");
    this.nx = quality === "eco" ? 64 : 96;
    this.nz = quality === "eco" ? 46 : 70;
    this.sx = (2 * BASIN.rx) / (this.nx - 1);
    this.sz = (2 * BASIN.rz) / (this.nz - 1);
    this.reflection = reflection;
    this.damping = damping;
    if (this.cfl() >= 1) throw new Error("Water CFL condition violated");
    const count = this.nx * this.nz;
    this.heights = new Float64Array(count);
    this.velocities = new Float64Array(count);
    this.mask = new Uint8Array(count);
    this.decay = new Float64Array(count);
    this.left = new Int32Array(count);
    this.right = new Int32Array(count);
    this.back = new Int32Array(count);
    this.front = new Int32Array(count);
    const active: number[] = [];
    for (let z = 0; z < this.nz; z++)
      for (let x = 0; x < this.nx; x++) {
        const i = z * this.nx + x;
        if (((x * this.sx - BASIN.rx) / BASIN.rx) ** 2 + ((z * this.sz - BASIN.rz) / BASIN.rz) ** 2 <= 1) {
          this.mask[i] = 1;
          active.push(i);
        }
      }
    this.active = Int32Array.from(active);
    for (const i of this.active) {
      this.left[i] = this.mask[i - 1] ? i - 1 : i;
      this.right[i] = this.mask[i + 1] ? i + 1 : i;
      this.back[i] = this.mask[i - this.nx] ? i - this.nx : i;
      this.front[i] = this.mask[i + this.nx] ? i + this.nx : i;
      const boundary =
        ((this.left[i] === i ? 1 : 0) + (this.right[i] === i ? 1 : 0)) / this.sx +
        ((this.back[i] === i ? 1 : 0) + (this.front[i] === i ? 1 : 0)) / this.sz;
      this.decay[i] = Math.exp(-(damping + (WATER_SPEED * boundary * (1 - reflection)) / (1 + reflection)) * PHYS.step);
    }
  }

  cfl(): number {
    return WATER_SPEED * PHYS.step * Math.hypot(1 / this.sx, 1 / this.sz);
  }

  step(): void {
    const h = this.heights,
      v = this.velocities,
      dt = PHYS.step;
    const ax = (WATER_SPEED ** 2 * dt) / this.sx ** 2,
      az = (WATER_SPEED ** 2 * dt) / this.sz ** 2;
    for (let k = 0; k < this.active.length; k++) {
      const i = this.active[k]!;
      v[i] =
        (v[i]! +
          ax * (h[this.left[i]!]! + h[this.right[i]!]! - 2 * h[i]!) +
          az * (h[this.back[i]!]! + h[this.front[i]!]! - 2 * h[i]!)) *
        this.decay[i]!;
    }
    for (let k = 0; k < this.active.length; k++) {
      const i = this.active[k]!,
        next = h[i]! + v[i]! * dt;
      h[i] = Math.max(-WATER_LIMIT, Math.min(WATER_LIMIT, next));
      if (next !== h[i]) v[i] = 0;
    }
    this.ticks++;
    this.revision++;
  }

  /** Compact, zero-net-volume pressure pulse, not a decorative ring. amount is m/s. */
  addImpulse(x: number, z: number, radius: number, amount: number): void {
    if (![x, z, radius, amount].every(Number.isFinite) || radius <= 0) throw new Error("Invalid water impulse");
    if (amount === 0) return;
    const x0 = Math.max(0, Math.floor((x - radius + BASIN.rx) / this.sx)),
      x1 = Math.min(this.nx - 1, Math.ceil((x + radius + BASIN.rx) / this.sx));
    const z0 = Math.max(0, Math.floor((z - radius + BASIN.rz) / this.sz)),
      z1 = Math.min(this.nz - 1, Math.ceil((z + radius + BASIN.rz) / this.sz));
    let sum = 0,
      weight = 0;
    for (let iz = z0; iz <= z1; iz++)
      for (let ix = x0; ix <= x1; ix++) {
        const i = iz * this.nx + ix;
        const q = ((ix * this.sx - BASIN.rx - x) ** 2 + (iz * this.sz - BASIN.rz - z) ** 2) / radius ** 2;
        if (!this.mask[i] || q >= 1) continue;
        const w = (1 - q) ** 2;
        sum += w * (1 - 4 * q);
        weight += w;
      }
    if (!weight) return;
    const mean = sum / weight;
    for (let iz = z0; iz <= z1; iz++)
      for (let ix = x0; ix <= x1; ix++) {
        const i = iz * this.nx + ix;
        const q = ((ix * this.sx - BASIN.rx - x) ** 2 + (iz * this.sz - BASIN.rz - z) ** 2) / radius ** 2;
        if (this.mask[i] && q < 1) this.velocities[i] += amount * (1 - q) ** 2 * (1 - 4 * q - mean);
      }
    this.revision++;
  }

  /** Bilinear, including mask-normalized shoreline cells; optional output avoids allocations. */
  sample(x: number, z: number, out: WaterSample = { height: 0, dx: 0, dz: 0, vy: 0 }): WaterSample {
    // Bring the shoreline sample slightly inside so all boundary vertices have water.
    const radius = Math.hypot(x / BASIN.rx, z / BASIN.rz);
    if (radius > 0.985) {
      x *= 0.985 / radius;
      z *= 0.985 / radius;
    }
    const gx = Math.max(0, Math.min(this.nx - 1.000001, (x + BASIN.rx) / this.sx));
    const gz = Math.max(0, Math.min(this.nz - 1.000001, (z + BASIN.rz) / this.sz));
    const ix = Math.floor(gx),
      iz = Math.floor(gz),
      tx = gx - ix,
      tz = gz - iz,
      i = iz * this.nx + ix;
    let height = 0,
      velocity = 0,
      dx = 0,
      dz = 0,
      weight = 0;
    for (let c = 0; c < 4; c++) {
      const index = i + (c & 1) + (c >> 1) * this.nx;
      if (!this.mask[index]) continue;
      const w = (c & 1 ? tx : 1 - tx) * (c >> 1 ? tz : 1 - tz);
      weight += w;
      height += this.heights[index]! * w;
      velocity += this.velocities[index]! * w;
      dx += ((this.heights[this.right[index]!]! - this.heights[this.left[index]!]!) / (2 * this.sx)) * w;
      dz += ((this.heights[this.front[index]!]! - this.heights[this.back[index]!]!) / (2 * this.sz)) * w;
    }
    const inv = weight > 0 ? 1 / weight : 0;
    out.height = BASIN.level + height * inv;
    out.dx = dx * inv;
    out.dz = dz * inv;
    out.vy = velocity * inv;
    return out;
  }

  /** Modified discrete wave energy conserved by the undamped kick/drift scheme. */
  energy(): number {
    let energy = 0;
    const h = this.heights,
      v = this.velocities;
    for (const i of this.active) {
      energy += v[i]! ** 2;
      const right = this.right[i]!,
        front = this.front[i]!;
      const hx = h[i]! - h[right]!,
        hz = h[i]! - h[front]!;
      energy += (WATER_SPEED ** 2 / this.sx ** 2) * hx * (hx - PHYS.step * (v[i]! - v[right]!));
      energy += (WATER_SPEED ** 2 / this.sz ** 2) * hz * (hz - PHYS.step * (v[i]! - v[front]!));
    }
    return 0.5 * energy * this.sx * this.sz;
  }

  snapshot(): WaterFieldSnapshot {
    return {
      nx: this.nx,
      nz: this.nz,
      reflection: this.reflection,
      damping: this.damping,
      ticks: this.ticks,
      height: Array.from(this.heights),
      velocity: Array.from(this.velocities),
    };
  }
  restore(snapshot: WaterFieldSnapshot): void {
    if (
      snapshot.nx !== this.nx ||
      snapshot.nz !== this.nz ||
      snapshot.reflection !== this.reflection ||
      snapshot.damping !== this.damping ||
      snapshot.height.length !== this.heights.length ||
      snapshot.velocity.length !== this.velocities.length ||
      !Number.isInteger(snapshot.ticks) ||
      snapshot.ticks < 0 ||
      !snapshot.height.every(Number.isFinite) ||
      !snapshot.velocity.every(Number.isFinite)
    )
      throw new Error("Invalid water checkpoint");
    this.heights.set(snapshot.height);
    this.velocities.set(snapshot.velocity);
    this.ticks = snapshot.ticks;
    this.revision++;
  }
}
