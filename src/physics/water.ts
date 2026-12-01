import type { WaterField, WaterSample } from "./water-field.ts";
import { BLOB_RADIUS, LETTER, PHYS } from "../constants.ts";
import { bodyHalfHeight, type BodySample } from "../sdf/field.ts";
import { mascotShapeBounds, sdMascotUnit, type MascotShape } from "../sdf/mascot-shapes.ts";

/** Metres. Rendering and physics use the same bowl, waterline and clock. */
export const BASIN = Object.freeze({
  rx: 0.3,
  rz: 0.215,
  outer: 1.13,
  bottom: 0.012,
  rim: 0.096,
  level: 0.077,
  densityRatio: 0.32,
});
export function basinRadius(x: number, z: number): number {
  return Math.hypot(x / BASIN.rx, z / BASIN.rz);
}
export function inBasin(x: number, z: number): boolean {
  return basinRadius(x, z) < 1;
}

/** Shared surface for physics and rendering. Old callers without a field get still water. */
export function waterSample(
  x: number,
  z: number,
  _time: number,
  _reduced = false,
  field?: WaterField | null,
): WaterSample {
  return field?.sample(x, z) ?? { height: BASIN.level, dx: 0, dz: 0, vy: 0 };
}

type VolumeTable = { min: number; span: number; cumulative: number[] };
const volumes = new Map<MascotShape, VolumeTable>();
/** Rest-volume slices are measured once from the actual SDF, including thin ears. */
function mascotVolume(shape: MascotShape): VolumeTable {
  const cached = volumes.get(shape);
  if (cached) return cached;
  const { min, max } = mascotShapeBounds(shape),
    slices = 48,
    cumulative = [0];
  for (let y = 0; y < slices; y++) {
    let count = 0;
    for (let x = 0; x < 24; x++)
      for (let z = 0; z < 20; z++) {
        if (
          sdMascotUnit(
            min[0] + ((x + 0.5) / 24) * (max[0] - min[0]),
            min[1] + ((y + 0.5) / slices) * (max[1] - min[1]),
            min[2] + ((z + 0.5) / 20) * (max[2] - min[2]),
            shape,
          ) < 0
        )
          count++;
      }
    cumulative.push(cumulative[y]! + count);
  }
  const total = cumulative.at(-1)!;
  const table = {
    min: min[1],
    span: max[1] - min[1],
    cumulative: cumulative.map((value) => value / Math.max(1, total)),
  };
  volumes.set(shape, table);
  return table;
}

/** Displaced volume, with a sphere-cap approximation for letters and plain drops. */
export function submergedFraction(body: BodySample, level: number = BASIN.level): number {
  const half = bodyHalfHeight(body);
  const size = (body.geometry?.size ?? 1) * Math.max(0.04, body.scale * (1 - body.slurp * 0.88));
  if (body.mascot) {
    const table = mascotVolume(body.mascotShape ?? "drop");
    const local = (level - body.py) / (LETTER.height * size * Math.max(0.42, body.squash));
    const slice = Math.max(
      0,
      Math.min(table.cumulative.length - 1, ((local - table.min) / table.span) * (table.cumulative.length - 1)),
    );
    const index = Math.floor(slice),
      a = table.cumulative[index]!,
      b = table.cumulative[Math.min(index + 1, table.cumulative.length - 1)]!;
    return a + (b - a) * (slice - index);
  }
  const depth = Math.max(0, Math.min(1, (level - body.py + half) / Math.max(0.0001, half * 2)));
  return depth * depth * (3 - 2 * depth);
}

type FloatingBody = { px: number; py: number; pz: number; vx: number; vy: number; vz: number; toSample(): BodySample };
export function applyBuoyancy(
  body: FloatingBody,
  dt: number,
  time: number,
  reduced: boolean,
  field?: WaterField | null,
): number {
  if (!inBasin(body.px, body.pz)) return 0;
  const water = waterSample(body.px, body.pz, time, reduced, field);
  const fraction = submergedFraction(body.toSample(), water.height);
  if (fraction <= 0) return 0;
  body.vy += ((PHYS.gravity * fraction) / BASIN.densityRatio) * dt;
  const drag = Math.exp(-2.8 * fraction * dt),
    vertical = Math.exp(-7 * fraction * dt);
  // Pressure follows the local slope; travelling crests carry a small Stokes drift.
  const driftX = -water.dx * water.vy * 24,
    driftZ = -water.dz * water.vy * 24;
  body.vx = body.vx * drag + (-water.dx * 0.1 + driftX) * fraction * dt;
  body.vz = body.vz * drag + (-water.dz * 0.1 + driftZ) * fraction * dt;
  body.vy = water.vy * 0.35 + (body.vy - water.vy * 0.35) * vertical;
  return fraction;
}

export function basinFloor(x: number, z: number): number {
  return inBasin(x, z) ? BASIN.bottom : PHYS.floor;
}

/** Radius the basin wall keeps between itself and a body's centre. */
export function basinFootprint(sample: BodySample): number {
  const bounds = sample.mascot ? mascotShapeBounds(sample.mascotShape) : null;
  const restRadius = bounds ? Math.max(bounds.max[0], bounds.max[2]) * LETTER.height : BLOB_RADIUS;
  return (restRadius * (sample.geometry?.size ?? 1) * sample.scale) / Math.sqrt(Math.max(0.42, sample.squash));
}

/** The coping carries any body overlapping it, as the outer wall keeps that same footprint away. */
export function overCoping(x: number, z: number, footprint: number): boolean {
  return (
    basinRadius(x, z) >= 1 &&
    Math.hypot(x / (BASIN.rx * BASIN.outer + footprint), z / (BASIN.rz * BASIN.outer + footprint)) <= 1
  );
}

/** A submerged body meets the wall; lifting above the coping permits leaving. */
export function resolveBasin(body: FloatingBody, oldX: number, oldZ: number, oldBottom: number): void {
  const sample = body.toSample(),
    half = bodyHalfHeight(sample),
    radius = basinRadius(body.px, body.pz);
  if (body.py - half >= BASIN.rim) return;
  const footprint = basinFootprint(sample);
  if (overCoping(body.px, body.pz, footprint) && oldBottom >= BASIN.rim - 0.006) {
    body.py = BASIN.rim + half;
    if (body.vy < 0) body.vy = 0;
    return;
  }
  // Stepping off the coping towards the water drops in; it used to snap the body back outside the wall.
  if (radius < 1 && oldBottom >= BASIN.rim - 0.006) return;
  const wasInside = inBasin(oldX, oldZ);
  const rx = BASIN.rx * (wasInside ? 1 : BASIN.outer) + (wasInside ? -footprint : footprint);
  const rz = BASIN.rz * (wasInside ? 1 : BASIN.outer) + (wasInside ? -footprint : footprint);
  const distance = Math.hypot(body.px / Math.max(0.025, rx), body.pz / Math.max(0.025, rz));
  if (wasInside ? distance <= 1 : distance >= 1) return;
  const inv = 1 / Math.max(0.000001, distance);
  body.px *= inv;
  body.pz *= inv;
  const nx = body.px / (rx * rx),
    nz = body.pz / (rz * rz),
    normal = Math.hypot(nx, nz);
  const closing = (body.vx * nx + body.vz * nz) / Math.max(0.000001, normal);
  if (wasInside ? closing > 0 : closing < 0) {
    body.vx -= (nx / normal) * closing * 1.1;
    body.vz -= (nz / normal) * closing * 1.1;
  }
}
