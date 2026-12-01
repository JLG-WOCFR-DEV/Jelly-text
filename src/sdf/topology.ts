import { LETTER, MESH, SMOOTH } from "../constants.ts";
import { bodyHalfHeight, bodySdf, evalDistance, type BodySample, type Tether, NO_TETHERS } from "./field.ts";
import { getGlyph } from "./glyphs.ts";
import { cageDisplacement, inverseCage } from "../physics/cage.ts";
import { dentDisplacement, inverseDents } from "../physics/dents.ts";
import { clamp } from "./ops.ts";
import { unyawWorldXZ, yawWorldXZ } from "./mascot-profile.ts";
import { mascotRestPoint, type MascotShape } from "./mascot-shapes.ts";

export type Point3 = [number, number, number];
export type Link = {
  a: number;
  b: number;
  rest: number;
  neckSteps: number;
  anchorA?: Point3;
  anchorB?: Point3;
  age?: number;
  growth?: number;
  damage?: number;
  state?: "adhesion" | "growing" | "stretched";
  /** Seconds the mascot and its guest have stayed stuck without strain. */
  adhered?: number;
  /** Chimera: the guest is carried in the host mascot's yaw frame, as a part of it. */
  graft?: Graft;
};
/** `lx/lz/yaw` is the current seat; `sx/sz/syaw` the seat it settles into, beside the face. */
export type Graft = {
  host: number;
  guest: number;
  lx: number;
  ly: number;
  lz: number;
  yaw: number;
  sx?: number;
  sz?: number;
  syaw?: number;
  /** A grafted mascot being embodied steers the whole chimera through its host. */
  relay?: boolean;
};
export type SurfaceContact = { anchorA: Point3; anchorB: Point3; gap: number; penetration: number };
export function pairDistance(a: BodySample, b: BodySample): number {
  return Math.hypot(a.px - b.px, a.py - b.py, a.pz - b.pz);
}
/** Any two jelly bodies may join, two mascots included: each face stays drawn on its own body,
 * so a two-mascot chimera keeps both faces. */
export function canFuseIdentities(_a: { mascot?: boolean }, _b: { mascot?: boolean }): boolean {
  return true;
}
/** Standing on a body, not walking through its volume. */
export function perchedAbove(upper: BodySample, lower: BodySample): boolean {
  if (upper.py <= lower.py + 0.004) return false;
  const span = bodyHalfHeight(upper) + bodyHalfHeight(lower);
  if (upper.py - lower.py < span * 0.42) return false;
  return Math.hypot(upper.px - lower.px, upper.pz - lower.pz) < (upper.radius + lower.radius) * 1.35;
}
export function physicalNeckRadius(a: BodySample, b: BodySample, rest: number): number {
  const stretch = Math.max(1, pairDistance(a, b) / Math.max(rest, 1e-4));
  return (Math.min(a.radius, b.radius) * 0.2) / (stretch * stretch);
}
/** Display floor only; rupture never reads this visual radius. */
export function taffyRadius(a: BodySample, b: BodySample, rest: number): number {
  const r0 = Math.min(a.radius, b.radius) * 0.74;
  return clamp(r0 / Math.max(1, pairDistance(a, b) / Math.max(rest, 1e-4)) ** 0.48, MESH.cell * 1.65, r0);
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
    worst = Math.max(
      worst,
      evalDistance(a.px + (b.px - a.px) * t, a.py + (b.py - a.py) * t, a.pz + (b.pz - a.pz) * t, bodies, tethers),
    );
  }
  return worst;
}
export function shouldMerge(a: BodySample, b: BodySample): boolean {
  return pairDistance(a, b) < (a.radius + b.radius) * SMOOTH.mergeLock;
}
export function shouldBreak(
  a: BodySample,
  b: BodySample,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
): boolean {
  if (pairDistance(a, b) < (a.radius + b.radius) * SMOOTH.breakDistance * 0.92) return false;
  // Exclude only this pair's bridge: it cannot prove its own physical integrity.
  const others = tethers.filter((t) => !((t.a === a.id && t.b === b.id) || (t.a === b.id && t.b === a.id)));
  return neckSdf(a, b, bodies, others) > SMOOTH.neckBreak;
}
export function mergeImpulse(a: BodySample, b: BodySample): number {
  return Math.max(0, a.radius + b.radius - pairDistance(a, b));
}
export function localAnchor(body: BodySample, p: Point3): Point3 {
  const sy = Math.max(0.42, body.squash),
    sxz = Math.sqrt(sy);
  let dx = p[0] - body.px,
    dz = p[2] - body.pz;
  if (body.yaw && Math.abs(body.yaw) > 1e-4) [dx, dz] = unyawWorldXZ(dx, dz, body.yaw);
  let local: Point3 = [dx * sxz, (p[1] - body.py) / sy, dz * sxz];
  if (body.dents?.length) local = inverseDents(body.dents, ...local);
  return body.cage ? inverseCage(body.cage, ...local) : local;
}
export function worldAnchor(body: BodySample, p: Point3): Point3 {
  const sy = Math.max(0.42, body.squash),
    sxz = Math.sqrt(sy),
    d = body.cage ? cageDisplacement(body.cage, ...p) : [0, 0, 0];
  const local: Point3 = [p[0] + d[0]!, p[1] + d[1]!, p[2] + d[2]!];
  if (body.dents?.length) {
    const dent = dentDisplacement(body.dents, ...local);
    for (let i = 0; i < 3; i++) local[i]! += dent[i]!;
  }
  let wx = local[0] / sxz,
    wz = local[2] / sxz;
  if (body.yaw && Math.abs(body.yaw) > 1e-4) [wx, wz] = yawWorldXZ(wx, wz, body.yaw);
  return [body.px + wx, body.py + local[1] * sy, body.pz + wz];
}
const sampleCache = new Map<string, Point3[]>();
/** Rest-space samples on the mascot drop, not the narrower sphere used for plain blobs. */
function mascotUnitSeeds(shape: MascotShape = "drop"): Point3[] {
  const key = `mascot-${shape}`,
    existing = sampleCache.get(key);
  if (existing) return existing;
  const seeds: Point3[] = [];
  for (let i = 0; i < 64; i++) {
    const ny = 1 - (2 * (i + 0.5)) / 64,
      theta = i * 2.399963229728653,
      ring = Math.sqrt(Math.max(0, 1 - ny * ny));
    seeds.push(
      mascotRestPoint(Math.cos(theta) * ring, ny, Math.sin(theta) * ring, shape).map(
        (value) => value / LETTER.height,
      ) as Point3,
    );
  }
  sampleCache.set(key, seeds);
  return seeds;
}
function unitSeeds(char: string): Point3[] {
  const existing = sampleCache.get(char);
  if (existing) return existing;
  const glyph = getGlyph(char),
    seeds: Point3[] = [];
  if (glyph.kind === "blob") {
    for (let i = 0; i < 64; i++) {
      const y = 1 - (2 * (i + 0.5)) / 64,
        theta = i * 2.399963229728653,
        r = Math.sqrt(1 - y * y);
      seeds.push([r * Math.cos(theta) * 0.405, y * 0.405, r * Math.sin(theta) * 0.405]);
    }
  } else {
    for (const cap of glyph.capsules)
      for (const t of [0.15, 0.5, 0.85])
        for (let j = 0; j < 8; j++) {
          const angle = (j * Math.PI) / 4;
          seeds.push([
            cap.ax + (cap.bx - cap.ax) * t - glyph.width / 2 + Math.cos(angle) * (cap.r + 0.052),
            cap.ay + (cap.by - cap.ay) * t - 0.5 + Math.sin(angle) * (cap.r + 0.052),
            0,
          ]);
        }
    for (const dot of glyph.dots)
      for (let j = 0; j < 16; j++) {
        const angle = (j * Math.PI) / 8;
        seeds.push([
          dot.x - glyph.width / 2 + Math.cos(angle) * (dot.r + 0.052),
          dot.y - 0.5 + Math.sin(angle) * (dot.r + 0.052),
          0,
        ]);
      }
  }
  // Uniformly bounded reference samples, refined against the actual deformed SDF.
  const samples =
    seeds.length <= 80 ? seeds : Array.from({ length: 80 }, (_, i) => seeds[Math.floor((i * seeds.length) / 80)]!);
  sampleCache.set(char, samples);
  return samples;
}
function project(body: BodySample, p: Point3): Point3 {
  const out: Point3 = [...p];
  const eps = 0.0003;
  for (let i = 0; i < 3; i++) {
    const d = bodySdf(...out, body);
    if (Math.abs(d) < 0.0001) break;
    const g = [
      bodySdf(out[0] + eps, out[1], out[2], body) - bodySdf(out[0] - eps, out[1], out[2], body),
      bodySdf(out[0], out[1] + eps, out[2], body) - bodySdf(out[0], out[1] - eps, out[2], body),
      bodySdf(out[0], out[1], out[2] + eps, body) - bodySdf(out[0], out[1], out[2] - eps, body),
    ];
    const len = Math.hypot(...g);
    if (len < 1e-9) break;
    for (let k = 0; k < 3; k++) out[k]! -= (g[k]! * clamp(d, -0.03, 0.03)) / len;
  }
  return out;
}
/** Bounded approximate closest-surface query, never an anchor at a glyph's centre. */
export function surfaceContact(a: BodySample, b: BodySample): SurfaceContact {
  const sample = (body: BodySample) =>
    (body.mascot ? mascotUnitSeeds(body.mascotShape) : unitSeeds(body.char)).map((p) => {
      const h = LETTER.height * (body.geometry?.size ?? 1) * Math.max(0.04, body.scale * (1 - body.slurp * 0.88));
      return worldAnchor(body, [p[0] * h, p[1] * h, p[2] * h]);
    });
  const pa = sample(a),
    pb = sample(b);
  let best = Infinity,
    anchorA: Point3 = pa[0]!,
    anchorB: Point3 = pb[0]!;
  for (const x of pa)
    for (const y of pb) {
      const d = (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2;
      if (d < best) {
        best = d;
        anchorA = x;
        anchorB = y;
      }
    }
  anchorA = project(a, anchorA);
  anchorB = project(b, anchorB);
  for (let i = 0; i < 4; i++) {
    anchorA = project(a, anchorB);
    anchorB = project(b, anchorA);
  }
  let penetration = 0;
  for (const p of pa) penetration = Math.max(penetration, -bodySdf(...p, b));
  for (const p of pb) penetration = Math.max(penetration, -bodySdf(...p, a));
  const gap = Math.hypot(anchorA[0] - anchorB[0], anchorA[1] - anchorB[1], anchorA[2] - anchorB[2]);
  return { anchorA, anchorB, gap: penetration > 0 ? -penetration : gap, penetration };
}
