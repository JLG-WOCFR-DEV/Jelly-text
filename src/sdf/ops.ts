/** Polynomial smooth minimum (IQ). k is the blend radius. */
export function smin(a: number, b: number, k: number): number {
  if (k <= 1e-8) {
    return Math.min(a, b);
  }
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/**
 * Smooth-min with blend weight toward `b` (0 = only a, 1 = only b).
 * Used to mix absorption / surface color across a melt.
 */
export function sminBlend(
  a: number,
  b: number,
  k: number,
): { d: number; t: number } {
  if (k <= 1e-8) {
    return a < b ? { d: a, t: 0 } : { d: b, t: 1 };
  }
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  const m = h * h * 0.5;
  const s = m * k * 0.5;
  return a < b ? { d: a - s, t: m } : { d: b - s, t: 1 - m };
}

export function sdCapsule2(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const denom = abx * abx + aby * aby;
  const t = denom > 1e-12 ? Math.min(1, Math.max(0, (apx * abx + apy * aby) / denom)) : 0;
  const dx = apx - abx * t;
  const dy = apy - aby * t;
  return Math.hypot(dx, dy) - r;
}

export function sdCircle(px: number, py: number, cx: number, cy: number, r: number): number {
  return Math.hypot(px - cx, py - cy) - r;
}

export function sdSphere(px: number, py: number, pz: number, r: number): number {
  return Math.hypot(px, py, pz) - r;
}

export function sdEllipsoid(px: number, py: number, pz: number, rx: number, ry: number, rz: number): number {
  const k0 = Math.hypot(px / rx, py / ry, pz / rz);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  if (k1 < 1e-12) return -Math.min(rx, ry, rz);
  return k0 * (k0 - 1) / k1;
}

export function sdCapsule3(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  r: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const denom = abx * abx + aby * aby + abz * abz;
  const t = denom > 1e-12 ? Math.min(1, Math.max(0, (apx * abx + apy * aby + apz * abz) / denom)) : 0;
  return Math.hypot(apx - abx * t, apy - aby * t, apz - abz * t) - r;
}

/** Extrude a 2D SDF along z, then optionally round. */
export function opExtrudeRound(
  d2: number,
  z: number,
  halfDepth: number,
  round: number,
): number {
  const h = Math.max(0, halfDepth - round);
  const wz = Math.abs(z) - h;
  const wx = d2;
  const outside = Math.hypot(Math.max(wx, 0), Math.max(wz, 0));
  const inside = Math.min(Math.max(wx, wz), 0);
  return outside + inside - round;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-8, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
