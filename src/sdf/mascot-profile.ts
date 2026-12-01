import { BLOB_RADIUS, LETTER } from "../constants.ts";
import { sdEllipsoid } from "./ops.ts";

/** Shared mascot silhouette: one drop, flattened base, soft tip. Units: letter height. */
export const MASCOT_DROP = {
  radius: BLOB_RADIUS / LETTER.height,
  rx: 1.28,
  ry: 1.04,
  lift: 0.22,
  taper: 0.34,
  taperMin: 0.38,
} as const;

export function mascotDropTaper(ny: number): number {
  return Math.max(MASCOT_DROP.taperMin, 1 - MASCOT_DROP.taper * (0.5 * (ny + Math.sqrt(ny * ny + 0.04))));
}

export function sdMascotDrop(x: number, y: number, z: number): number {
  const r = MASCOT_DROP.radius;
  const taper = mascotDropTaper(y / r);
  return sdEllipsoid(
    x / taper,
    y - MASCOT_DROP.lift * r,
    z / taper,
    r * MASCOT_DROP.rx,
    r * MASCOT_DROP.ry,
    r * MASCOT_DROP.rx,
  );
}

export function mascotDropBounds(): readonly [number, number] {
  const r = MASCOT_DROP.radius;
  const halfY = r * MASCOT_DROP.ry;
  const lift = MASCOT_DROP.lift * r;
  return [-(halfY - lift), halfY + lift];
}

export function mascotDropRadius(): number {
  return MASCOT_DROP.radius * MASCOT_DROP.rx;
}

/** Right-handed yaw around Y: local +Z (the face) turns toward +X at +π/2. */
export function yawWorldXZ(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [x * c + z * s, -x * s + z * c];
}

export function unyawWorldXZ(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [x * c - z * s, x * s + z * c];
}

/** Rest-space front of the drop, in metres at size 1, same xy convention as the face. */
export function mascotRestFront(x: number, y: number, depth = 0): [number, number, number] {
  const r = BLOB_RADIUS;
  const taper = mascotDropTaper(y / r);
  const rx = r * MASCOT_DROP.rx;
  const ry = r * MASCOT_DROP.ry;
  const lift = MASCOT_DROP.lift * r;
  const ex = x / taper / rx;
  const ey = (y - lift) / ry;
  const inside = Math.max(0, 1 - ex * ex - ey * ey);
  const z = Math.sqrt(inside) * rx * taper + depth;
  return [x, y, z];
}
