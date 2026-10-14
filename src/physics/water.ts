import { BLOB_RADIUS, LETTER, PHYS } from "../constants.ts";
import { bodyHalfHeight, type BodySample } from "../sdf/field.ts";
import { mascotShapeBounds, sdMascotUnit, type MascotShape } from "../sdf/mascot-shapes.ts";

/** Metres. Rendering and physics use the same bowl, waterline and clock. */
export const BASIN = Object.freeze({ rx: .30, rz: .215, outer: 1.13, bottom: .012, rim: .096, level: .077, densityRatio: .32 });
const WAVES = [
  { x: 47, z: 22, speed: 1.25, amplitude: .0011 },
  { x: -31, z: 68, speed: 1.65, amplitude: .0007 },
  { x: 93, z: -54, speed: 2.1, amplitude: .00025 },
] as const;
export function basinRadius(x: number, z: number): number { return Math.hypot(x / BASIN.rx, z / BASIN.rz); }
export function inBasin(x: number, z: number): boolean { return basinRadius(x, z) < 1; }

/** Height and analytic slope; finite at the centre and pinned to the inner wall. */
export function waterSample(x: number, z: number, time: number, reduced = false): { height: number; dx: number; dz: number } {
  const radius = basinRadius(x, z), u = Math.max(0, Math.min(1, (radius - .90) / .10));
  const edge = 1 - u * u * (3 - 2 * u);
  let h = 0, dx = 0, dz = 0;
  if (!reduced) for (const wave of WAVES) {
    const phase = x * wave.x + z * wave.z - time * wave.speed;
    h += Math.sin(phase) * wave.amplitude;
    dx += Math.cos(phase) * wave.amplitude * wave.x;
    dz += Math.cos(phase) * wave.amplitude * wave.z;
  }
  const derivative = -6 * u * (1 - u) / .10;
  const inv = radius > 1e-8 ? 1 / radius : 0;
  return { height: BASIN.level + h * edge, dx: dx * edge + h * derivative * x / (BASIN.rx ** 2) * inv, dz: dz * edge + h * derivative * z / (BASIN.rz ** 2) * inv };
}

type VolumeTable = { min: number; span: number; cumulative: number[] };
const volumes = new Map<MascotShape, VolumeTable>();
/** Rest-volume slices are measured once from the actual SDF, including thin ears. */
function mascotVolume(shape: MascotShape): VolumeTable {
  const cached = volumes.get(shape); if (cached) return cached;
  const { min, max } = mascotShapeBounds(shape), slices = 48, cumulative = [0];
  for (let y = 0; y < slices; y++) {
    let count = 0;
    for (let x = 0; x < 24; x++) for (let z = 0; z < 20; z++) {
      if (sdMascotUnit(min[0] + (x + .5) / 24 * (max[0] - min[0]), min[1] + (y + .5) / slices * (max[1] - min[1]), min[2] + (z + .5) / 20 * (max[2] - min[2]), shape) < 0) count++;
    }
    cumulative.push(cumulative[y]! + count);
  }
  const total = cumulative.at(-1)!;
  const table = { min: min[1], span: max[1] - min[1], cumulative: cumulative.map(value => value / Math.max(1,total)) };
  volumes.set(shape, table); return table;
}

/** Displaced volume, with a sphere-cap approximation for letters and plain drops. */
export function submergedFraction(body: BodySample, level: number = BASIN.level): number {
  const half = bodyHalfHeight(body);
  const size = (body.geometry?.size ?? 1) * Math.max(.04, body.scale * (1 - body.slurp * .88));
  if (body.mascot) {
    const table = mascotVolume(body.mascotShape ?? "drop");
    const local = (level - body.py) / (LETTER.height * size * Math.max(.42,body.squash));
    const slice = Math.max(0, Math.min(table.cumulative.length - 1, (local - table.min) / table.span * (table.cumulative.length - 1)));
    const index = Math.floor(slice), a = table.cumulative[index]!, b = table.cumulative[Math.min(index + 1, table.cumulative.length - 1)]!;
    return a + (b - a) * (slice - index);
  }
  const depth = Math.max(0, Math.min(1, (level - body.py + half) / Math.max(.0001, half * 2)));
  return depth * depth * (3 - 2 * depth);
}

type FloatingBody = { px: number; py: number; pz: number; vx: number; vy: number; vz: number; toSample(): BodySample };
export function applyBuoyancy(body: FloatingBody, dt: number, time: number, reduced: boolean): number {
  if (!inBasin(body.px, body.pz)) return 0;
  const fraction = submergedFraction(body.toSample(), waterSample(body.px, body.pz, time, reduced).height);
  if (fraction <= 0) return 0;
  body.vy += PHYS.gravity * fraction / BASIN.densityRatio * dt;
  const drag = Math.exp(-2.8 * fraction * dt), vertical = Math.exp(-7 * fraction * dt);
  body.vx *= drag; body.vz *= drag; body.vy *= vertical;
  return fraction;
}

export function basinFloor(x: number, z: number): number { return inBasin(x, z) ? BASIN.bottom : PHYS.floor; }

/** A submerged body meets the wall; lifting above the coping permits leaving. */
export function resolveBasin(body: FloatingBody, oldX: number, oldZ: number, oldBottom: number): void {
  const sample = body.toSample(), half = bodyHalfHeight(sample), radius = basinRadius(body.px, body.pz);
  if (body.py - half >= BASIN.rim) return;
  if (radius >= 1 && radius <= BASIN.outer && oldBottom >= BASIN.rim - .006) {
    body.py = BASIN.rim + half; if (body.vy < 0) body.vy = 0; return;
  }
  const bounds = sample.mascot ? mascotShapeBounds(sample.mascotShape) : null;
  const restRadius = bounds ? Math.max(bounds.max[0],bounds.max[2]) * LETTER.height : BLOB_RADIUS;
  const footprint = restRadius * (sample.geometry?.size ?? 1) * sample.scale / Math.sqrt(Math.max(.42, sample.squash));
  const wasInside = inBasin(oldX, oldZ);
  const rx = BASIN.rx * (wasInside ? 1 : BASIN.outer) + (wasInside ? -footprint : footprint);
  const rz = BASIN.rz * (wasInside ? 1 : BASIN.outer) + (wasInside ? -footprint : footprint);
  const distance = Math.hypot(body.px / Math.max(.025, rx), body.pz / Math.max(.025, rz));
  if (wasInside ? distance <= 1 : distance >= 1) return;
  const inv = 1 / Math.max(.000001, distance);
  body.px *= inv; body.pz *= inv;
  const nx = body.px / (rx * rx), nz = body.pz / (rz * rz), normal = Math.hypot(nx, nz);
  const closing = (body.vx * nx + body.vz * nz) / Math.max(.000001, normal);
  if (wasInside ? closing > 0 : closing < 0) {
    body.vx -= nx / normal * closing * 1.1; body.vz -= nz / normal * closing * 1.1;
  }
}
