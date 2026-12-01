import { BLOB_RADIUS, LETTER } from "../constants.ts";
import type { BodySample } from "../sdf/field.ts";
import { glyphAdvance } from "../sdf/glyphs.ts";
import { MASCOT_DROP, unyawWorldXZ } from "../sdf/mascot-profile.ts";
import { mascotRestPoint, mascotShapeBounds } from "../sdf/mascot-shapes.ts";
import { MAX_SURFACE_DENTS, type SurfaceDent } from "./dents.ts";
import type { SolidBody } from "./solids.ts";

export type SolidDent = SurfaceDent & { id: string; velocity: number };
type ContactBody = {
  px: number;
  py: number;
  pz: number;
  vx: number;
  vz: number;
  dents: SolidDent[];
  config: { softness: number };
  toSample(): BodySample;
};
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Side distance and outward normal, with a true circular footprint for posts. */
export function solidSide(solid: SolidBody, x: number, z: number): { distance: number; nx: number; nz: number } {
  const dx = x - solid.px,
    dz = z - solid.pz;
  if (solid.kind === "post") {
    const length = Math.hypot(dx, dz);
    return { distance: length - solid.hx, nx: length > 1e-8 ? dx / length : 1, nz: length > 1e-8 ? dz / length : 0 };
  }
  const qx = Math.abs(dx) - solid.hx,
    qz = Math.abs(dz) - solid.hz;
  if (qx > 0 || qz > 0) {
    const ax = Math.max(0, qx) * Math.sign(dx),
      az = Math.max(0, qz) * Math.sign(dz),
      length = Math.hypot(ax, az);
    return { distance: length, nx: ax / length, nz: az / length };
  }
  return qx > qz ? { distance: qx, nx: Math.sign(dx) || 1, nz: 0 } : { distance: qz, nx: 0, nz: Math.sign(dz) || 1 };
}

/** Rest-space radius in a horizontal direction; neither meshing padding nor
 * the broad collision sphere determines how wide the visible gel is. */
export function bodyFootprint(sample: BodySample, nx: number, nz: number): number {
  const size = (sample.geometry?.size ?? 1) * Math.max(0.04, sample.scale * (1 - sample.slurp * 0.88));
  const [lx, lz] = unyawWorldXZ(nx, nz, sample.yaw ?? 0);
  if (sample.mascot && sample.mascotShape && sample.mascotShape !== "drop") {
    const point = mascotRestPoint(lx, 0, lz, sample.mascotShape);
    return (Math.hypot(point[0], point[2]) * size) / Math.sqrt(Math.max(0.42, sample.squash));
  }
  const [rx, rz] = ellipseRadii(sample);
  return (Math.hypot(rx * lx, rz * lz) * size) / Math.sqrt(Math.max(0.42, sample.squash));
}

function ellipseRadii(sample: BodySample): [number, number] {
  const rx =
    sample.char === "blob"
      ? BLOB_RADIUS * (sample.mascot ? MASCOT_DROP.rx : 1)
      : LETTER.height * (glyphAdvance(sample.char) / 2 + 0.08);
  const rz =
    sample.char === "blob"
      ? rx
      : LETTER.thick * 0.5 * (sample.geometry?.thickness ?? 1) + LETTER.round * (sample.geometry?.roundness ?? 1);
  return [rx, rz];
}

/** Widest `bodyFootprint` in any direction. A shaped mascot's footprint is a
 * 24-step bisection; the town has some 240 solids, four substeps per frame. A
 * solid beyond this reach cannot overlap, so it never pays for the search. */
export function maxBodyFootprint(sample: BodySample): number {
  const size = (sample.geometry?.size ?? 1) * Math.max(0.04, sample.scale * (1 - sample.slurp * 0.88));
  let rest: number;
  if (sample.mascot && sample.mascotShape && sample.mascotShape !== "drop") {
    // The bisection stays inside the shape's conservative box (letter units).
    const { min, max } = mascotShapeBounds(sample.mascotShape);
    rest = Math.hypot(Math.max(-min[0], max[0]), Math.max(-min[2], max[2])) * LETTER.height;
  } else rest = Math.max(...ellipseRadii(sample));
  // A thousandth over, so rounding never makes the bound tighter than the footprint.
  return (rest * 1.001 * size) / Math.sqrt(Math.max(0.42, sample.squash));
}

export function updateSolidContacts(
  body: ContactBody,
  solids: readonly SolidBody[],
  dt: number,
  instant = false,
): void {
  if (!solids.length && !body.dents.length) return;
  const targets = new Map<string, SurfaceDent>();
  let sample = body.toSample(),
    reach = maxBodyFootprint(sample);
  for (const solid of solids) {
    const top = solid.py + solid.hy,
      bottom = solid.py - solid.hy;
    // Ramps retain their walkable slope; tops retain their support solver.
    if (solid.kind === "ramp" || sample.py > top + 0.002 || sample.py + sample.radius < bottom) continue;
    const contact = solidSide(solid, sample.px, sample.pz);
    if (reach - contact.distance <= 0.0001) continue;
    const extent = bodyFootprint(sample, contact.nx, contact.nz);
    const overlap = extent - contact.distance;
    if (overlap <= 0.0001) continue;
    const sy = Math.max(0.42, sample.squash),
      sxz = Math.sqrt(sy);
    const radius = Math.max(0.009, extent * sxz * 0.95);
    const maxDepth = radius * Math.min(0.42, 0.28 + body.config.softness * 0.19);
    // A genuinely impassable gap stops the centre. A passable one squeezes
    // the skin, rather than teleporting the entire body onto an obstacle.
    const permitted = maxDepth / sxz;
    if (overlap > permitted) {
      const push = overlap - permitted;
      body.px += contact.nx * push;
      body.pz += contact.nz * push;
      const into = body.vx * contact.nx + body.vz * contact.nz;
      if (into < 0) {
        body.vx -= contact.nx * into * 0.85;
        body.vz -= contact.nz * into * 0.85;
      }
      sample = body.toSample();
    }
    const [nx, nz] = unyawWorldXZ(contact.nx, contact.nz, sample.yaw ?? 0);
    targets.set(solid.id, {
      point: [-nx * extent * sxz, 0, -nz * extent * sxz],
      normal: [nx, 0, nz],
      radius,
      depth: Math.min(maxDepth, overlap * sxz * 1.06),
    });
  }
  // Strongest four contacts have a fixed GPU budget, independent of prop count.
  const active = [...targets].sort((a, b) => b[1].depth - a[1].depth).slice(0, MAX_SURFACE_DENTS);
  const retained = new Set(active.map(([id]) => id));
  const next: SolidDent[] = [];
  for (const [id, target] of active) {
    const old = body.dents.find((dent) => dent.id === id);
    next.push({ ...target, id, depth: old?.depth ?? 0, velocity: old?.velocity ?? 0 });
  }
  for (const old of body.dents) if (!retained.has(old.id) && next.length < MAX_SURFACE_DENTS) next.push({ ...old });
  for (const dent of next) {
    const target = retained.has(dent.id) ? targets.get(dent.id)!.depth : 0;
    if (instant) {
      dent.depth = target;
      dent.velocity = 0;
      continue;
    }
    dent.velocity += (target - dent.depth) * 900 * dt;
    dent.velocity *= Math.exp(-(target > 0 ? 26 : 16) * dt);
    dent.depth = clamp(dent.depth + dent.velocity * dt, 0, dent.radius * 0.42);
  }
  body.dents = next.filter((dent) => dent.depth > 0.00002 || Math.abs(dent.velocity) > 0.0005);
}
