import type { PropKind } from "../app/types.ts";

export type SolidBody = {
  id: string;
  kind: PropKind;
  px: number;
  py: number;
  pz: number;
  hx: number;
  hy: number;
  hz: number;
  /** Room surfaces: walls can be climbed but never crested; furniture is hopped onto, not climbed. */
  surface?: "wall" | "furniture";
  /** Ramp only: -1 rises towards -x instead of +x. */
  slope?: -1;
  /** Ramp only: a deck this thick, with open space below it (a bridge), instead of a solid wedge. */
  thickness?: number;
};

/** 0 at a ramp's low end, 1 at its high end. */
function rampRise(solid: SolidBody, dx: number): number {
  const u = Math.min(1, Math.max(0, (dx + solid.hx) / Math.max(1e-6, 2 * solid.hx)));
  return solid.slope === -1 ? 1 - u : u;
}

export function solidExtents(kind: PropKind, size = 1): { hx: number; hy: number; hz: number } {
  if (kind === "post") return { hx: 0.018 * size, hy: 0.06 * size, hz: 0.018 * size };
  if (kind === "ramp") return { hx: 0.07 * size, hy: 0.028 * size, hz: 0.05 * size };
  return { hx: 0.045 * size, hy: 0.032 * size, hz: 0.045 * size };
}

export function solidFromPosition(
  id: string,
  kind: PropKind,
  position: readonly [number, number, number],
  size = 1,
): SolidBody {
  const extents = solidExtents(kind, size);
  return { id, kind, px: position[0], py: Math.max(extents.hy, position[1]), pz: position[2], ...extents };
}

export function heightOnSolid(solid: SolidBody, x: number, z: number): number | null {
  const dx = x - solid.px,
    dz = z - solid.pz;
  if (solid.kind === "post" && Math.hypot(dx, dz) > solid.hx + 0.001) return null;
  if (Math.abs(dx) > solid.hx + 0.004 || Math.abs(dz) > solid.hz + 0.004) return null;
  if (solid.kind === "ramp") return solid.py - solid.hy + rampRise(solid, dx) * 2 * solid.hy;
  return solid.py + solid.hy;
}

export function resolveSolid(
  body: { px: number; py: number; pz: number; vx: number; vy: number; vz: number },
  half: number,
  solid: SolidBody,
  previousBottom = body.py - half,
): boolean {
  const top = heightOnSolid(solid, body.px, body.pz);
  if (top === null) {
    const dx = body.px - solid.px,
      dz = body.pz - solid.pz;
    const px = Math.min(solid.hx, Math.max(-solid.hx, dx));
    const pz = Math.min(solid.hz, Math.max(-solid.hz, dz));
    const qx = dx - px,
      qz = dz - pz;
    let yBottom = solid.py - solid.hy;
    let yTop = solid.py + solid.hy;
    if (solid.kind === "ramp") {
      yTop = yBottom + rampRise(solid, px) * 2 * solid.hy;
      if (solid.thickness !== undefined) yBottom = yTop - solid.thickness;
    }
    const overlapY =
      solid.kind === "ramp" && yTop - yBottom > 0.004 && body.py + half > yBottom && body.py - half < yTop;
    if (overlapY && qx * qx + qz * qz < 0.00002) {
      const push = Math.hypot(qx, qz) || 1;
      body.px += (qx / push) * 0.008;
      body.pz += (qz / push) * 0.008;
      return true;
    }
    return false;
  }
  const bottom = body.py - half;
  // A bridge deck carries what walks onto it; what swims underneath passes below.
  const underDeck = solid.thickness !== undefined && previousBottom < top - solid.thickness;
  if (
    !underDeck &&
    bottom < top &&
    body.py + half > top - 0.02 &&
    (solid.kind === "ramp" || previousBottom >= top - 0.006)
  ) {
    body.py = top + half;
    if (body.vy < 0) body.vy = Math.abs(body.vy) < 0.03 ? 0 : -body.vy * 0.22;
    return true;
  }
  return false;
}

export function raycastSolid(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  solids: readonly SolidBody[],
  far: number,
): { id: string; x: number; y: number; z: number; t: number } | null {
  let best: { id: string; x: number; y: number; z: number; t: number } | null = null;
  for (const solid of solids) {
    const hit =
      solid.kind === "post"
        ? rayCylinder(ox, oy, oz, dx, dy, dz, solid, far)
        : solid.kind === "ramp"
          ? rayWedge(ox, oy, oz, dx, dy, dz, solid, far)
          : rayAabb(ox, oy, oz, dx, dy, dz, solid, far);
    if (hit && (!best || hit.t < best.t)) best = { id: solid.id, ...hit };
  }
  return best;
}

function rayCylinder(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  solid: SolidBody,
  far: number,
): { x: number; y: number; z: number; t: number } | null {
  const x = ox - solid.px,
    z = oz - solid.pz,
    a = dx * dx + dz * dz,
    b = 2 * (x * dx + z * dz),
    c = x * x + z * z - solid.hx * solid.hx;
  let best = far;
  if (a > 1e-10) {
    const disc = b * b - 4 * a * c;
    if (disc >= 0)
      for (const t of [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)]) {
        const y = oy + dy * t;
        if (t > 1e-4 && t < best && Math.abs(y - solid.py) <= solid.hy) best = t;
      }
  }
  if (Math.abs(dy) > 1e-10)
    for (const y of [solid.py - solid.hy, solid.py + solid.hy]) {
      const t = (y - oy) / dy;
      if (t > 1e-4 && t < best && (x + dx * t) ** 2 + (z + dz * t) ** 2 <= solid.hx ** 2) best = t;
    }
  return best < far ? { t: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best } : null;
}

/** The ramp is the wedge under heightOnSolid, not the bounding box above it. */
function rayWedge(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  solid: SolidBody,
  far: number,
): { x: number; y: number; z: number; t: number } | null {
  let bestT = far;
  let best: { x: number; y: number; z: number; t: number } | null = null;
  const consider = (t: number): void => {
    if (!(t > 1e-4 && t < bestT)) return;
    const x = ox + dx * t,
      y = oy + dy * t,
      z = oz + dz * t;
    if (!onWedge(x, y, z, solid)) return;
    bestT = t;
    best = { t, x, y, z };
  };
  const faces = [
    [dx, ox, solid.px - solid.hx],
    [dx, ox, solid.px + solid.hx],
    [dz, oz, solid.pz - solid.hz],
    [dz, oz, solid.pz + solid.hz],
    [dy, oy, solid.py - solid.hy],
  ] as const;
  for (const [direction, origin, value] of faces) {
    if (Math.abs(direction) < 1e-8) continue;
    consider((value - origin) / direction);
  }
  const slope = solid.hy / Math.max(1e-6, solid.hx);
  const denom = dy - slope * dx;
  if (Math.abs(denom) > 1e-8) consider((slope * (ox - solid.px) - (oy - solid.py)) / denom);
  return best;
}

function onWedge(x: number, y: number, z: number, solid: SolidBody): boolean {
  const lx = x - solid.px,
    ly = y - solid.py,
    lz = z - solid.pz;
  const eps = 1.5e-3;
  if (Math.abs(lx) > solid.hx + eps || Math.abs(lz) > solid.hz + eps || ly < -solid.hy - eps) return false;
  const top = (lx * solid.hy) / Math.max(1e-6, solid.hx);
  if (ly > top + eps) return false;
  return (
    Math.abs(Math.abs(lx) - solid.hx) <= eps ||
    Math.abs(Math.abs(lz) - solid.hz) <= eps ||
    Math.abs(ly + solid.hy) <= eps ||
    Math.abs(ly - top) <= eps
  );
}

function rayAabb(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  solid: SolidBody,
  far: number,
): { x: number; y: number; z: number; t: number } | null {
  let t0 = 0,
    t1 = far;
  for (const [o, d, min, max] of [
    [ox, dx, solid.px - solid.hx, solid.px + solid.hx],
    [oy, dy, solid.py - solid.hy, solid.py + solid.hy],
    [oz, dz, solid.pz - solid.hz, solid.pz + solid.hz],
  ] as const) {
    if (Math.abs(d) < 1e-8) {
      if (o < min || o > max) return null;
      continue;
    }
    const inv = 1 / d;
    let a = (min - o) * inv,
      b = (max - o) * inv;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  const t = t0;
  return { t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t };
}
