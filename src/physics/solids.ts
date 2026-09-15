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
};

export function solidExtents(kind: PropKind, size = 1): { hx: number; hy: number; hz: number } {
  if (kind === "ramp") return { hx: 0.07 * size, hy: 0.028 * size, hz: 0.05 * size };
  return { hx: 0.045 * size, hy: 0.032 * size, hz: 0.045 * size };
}

export function solidFromPosition(id: string, kind: PropKind, position: readonly [number, number, number], size = 1): SolidBody {
  const extents = solidExtents(kind, size);
  return { id, kind, px: position[0], py: Math.max(extents.hy, position[1]), pz: position[2], ...extents };
}

export function heightOnSolid(solid: SolidBody, x: number, z: number): number | null {
  const dx = x - solid.px, dz = z - solid.pz;
  if (Math.abs(dx) > solid.hx + 0.004 || Math.abs(dz) > solid.hz + 0.004) return null;
  if (solid.kind === "ramp") {
    const u = Math.min(1, Math.max(0, (dx + solid.hx) / Math.max(1e-6, 2 * solid.hx)));
    return solid.py - solid.hy + u * 2 * solid.hy;
  }
  return solid.py + solid.hy;
}

export function resolveSolid(body: { px: number; py: number; pz: number; vx: number; vy: number; vz: number }, half: number, solid: SolidBody): boolean {
  const top = heightOnSolid(solid, body.px, body.pz);
  if (top === null) {
    const dx = body.px - solid.px, dz = body.pz - solid.pz;
    const px = Math.min(solid.hx, Math.max(-solid.hx, dx));
    const pz = Math.min(solid.hz, Math.max(-solid.hz, dz));
    const qx = dx - px, qz = dz - pz;
    const overlapY = body.py + half > solid.py - solid.hy && body.py - half < solid.py + solid.hy;
    if (overlapY && qx * qx + qz * qz < 0.00002) {
      const push = Math.hypot(qx, qz) || 1;
      body.px += (qx / push) * 0.008;
      body.pz += (qz / push) * 0.008;
      return true;
    }
    return false;
  }
  const bottom = body.py - half;
  if (bottom < top && body.py + half > top - 0.02) {
    body.py = top + half;
    if (body.vy < 0) body.vy = Math.abs(body.vy) < .03 ? 0 : -body.vy * 0.22;
    return true;
  }
  return false;
}

export function raycastSolid(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  solids: readonly SolidBody[],
  far: number,
): { id: string; x: number; y: number; z: number; t: number } | null {
  let best: { id: string; x: number; y: number; z: number; t: number } | null = null;
  for (const solid of solids) {
    const tmin = Math.max(
      (solid.px - solid.hx - ox) / (dx || 1e-8),
      (solid.py - solid.hy - oy) / (dy || 1e-8),
      (solid.pz - solid.hz - oz) / (dz || 1e-8),
    );
    const tmax = Math.min(
      (solid.px + solid.hx - ox) / (dx || 1e-8),
      (solid.py + solid.hy - oy) / (dy || 1e-8),
      (solid.pz + solid.hz - oz) / (dz || 1e-8),
    );
    // Slab test with proper inv
    const hit = rayAabb(ox, oy, oz, dx, dy, dz, solid, far);
    if (hit && (!best || hit.t < best.t)) best = { id: solid.id, ...hit };
    void tmin; void tmax;
  }
  return best;
}

function rayAabb(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  solid: SolidBody,
  far: number,
): { x: number; y: number; z: number; t: number } | null {
  let t0 = 0, t1 = far;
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
    let a = (min - o) * inv, b = (max - o) * inv;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  const t = t0;
  return { t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t };
}
