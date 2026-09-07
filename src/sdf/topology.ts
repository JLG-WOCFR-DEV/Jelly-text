import { MESH, SMOOTH } from "../constants.ts";
import { evalField, type BodySample, type Tether, NO_TETHERS } from "./field.ts";
import { clamp } from "./ops.ts";

export type Link = {
  a: number;
  b: number;
  rest: number;
  neckSteps: number;
};

export function pairDistance(a: BodySample, b: BodySample): number {
  return Math.hypot(a.px - b.px, a.py - b.py, a.pz - b.pz);
}

export function taffyRadius(a: BodySample, b: BodySample, rest: number): number {
  const dist = pairDistance(a, b);
  const r0 = Math.min(a.radius, b.radius) * 0.74;
  const stretch = dist / Math.max(rest, 1e-4);
  const floor = MESH.cell * 1.65;
  return clamp(r0 / stretch ** 0.48, floor, r0);
}

export function neckSdf(
  a: BodySample,
  b: BodySample,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
): number {
  let worst = -1e9;
  for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const x = a.px + (b.px - a.px) * t;
    const y = a.py + (b.py - a.py) * t;
    const z = a.pz + (b.pz - a.pz) * t;
    worst = Math.max(worst, evalField(x, y, z, bodies, tethers).d);
  }
  return worst;
}

export function shouldMerge(a: BodySample, b: BodySample): boolean {
  const dist = pairDistance(a, b);
  return dist < (a.radius + b.radius) * SMOOTH.mergeLock;
}

export function shouldBreak(
  a: BodySample,
  b: BodySample,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
): boolean {
  const dist = pairDistance(a, b);
  if (dist < (a.radius + b.radius) * SMOOTH.breakDistance * 0.92) {
    return false;
  }
  return neckSdf(a, b, bodies, tethers) > SMOOTH.neckBreak;
}

export function mergeImpulse(a: BodySample, b: BodySample): number {
  const dist = pairDistance(a, b);
  const reach = a.radius + b.radius;
  return Math.max(0, reach - dist);
}
