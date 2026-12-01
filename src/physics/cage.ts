/** Reduced eight-node XPBD cage. This conserves the enclosing cage volume,
 * not the exact glyph volume: it is an artistic hybrid, not continuum FEM. */
export type CageSample = {
  halfX: number;
  halfY: number;
  halfZ: number;
  /** xyz offsets, corner index = xBit | yBit << 1 | zBit << 2. */
  displacements: readonly number[];
};
export type CageState = CageSample & { velocities: number[] };
export type CageSettings = { softness: number; preserveLetters: number; melt: number };
const TETS = [
  [0, 1, 3, 7],
  [0, 3, 2, 7],
  [0, 2, 6, 7],
  [0, 6, 4, 7],
  [0, 4, 5, 7],
  [0, 5, 1, 7],
] as const;
const EDGES: [number, number][] = [];
for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) EDGES.push([a, b]);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function createCage(halfX: number, halfY: number, halfZ: number): CageState {
  return {
    halfX,
    halfY,
    halfZ,
    displacements: new Array<number>(24).fill(0),
    velocities: new Array<number>(24).fill(0),
  };
}
export function cageDisplacement(c: CageSample, x: number, y: number, z: number): [number, number, number] {
  const tx = clamp(x / (2 * c.halfX) + 0.5, 0, 1),
    ty = clamp(y / (2 * c.halfY) + 0.5, 0, 1),
    tz = clamp(z / (2 * c.halfZ) + 0.5, 0, 1);
  let dx = 0,
    dy = 0,
    dz = 0;
  for (let i = 0; i < 8; i++) {
    const w = (i & 1 ? tx : 1 - tx) * (i & 2 ? ty : 1 - ty) * (i & 4 ? tz : 1 - tz);
    dx += c.displacements[i * 3]! * w;
    dy += c.displacements[i * 3 + 1]! * w;
    dz += c.displacements[i * 3 + 2]! * w;
  }
  return [dx, dy, dz];
}
export function inverseCage(c: CageSample, x: number, y: number, z: number): [number, number, number] {
  let qx = x,
    qy = y,
    qz = z;
  for (let i = 0; i < 3; i++) {
    const d = cageDisplacement(c, qx, qy, qz);
    qx = x - d[0];
    qy = y - d[1];
    qz = z - d[2];
  }
  return [qx, qy, qz];
}
function rest(c: CageSample, i: number): [number, number, number] {
  return [i & 1 ? c.halfX : -c.halfX, i & 2 ? c.halfY : -c.halfY, i & 4 ? c.halfZ : -c.halfZ];
}
function cross(a: readonly number[], b: readonly number[]): [number, number, number] {
  return [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
}
function diff(p: readonly number[], a: number, b: number): [number, number, number] {
  return [p[a * 3]! - p[b * 3]!, p[a * 3 + 1]! - p[b * 3 + 1]!, p[a * 3 + 2]! - p[b * 3 + 2]!];
}
function volume(p: readonly number[], t: readonly number[]): number {
  const a = diff(p, t[1]!, t[0]!),
    b = diff(p, t[2]!, t[0]!),
    c = diff(p, t[3]!, t[0]!),
    bc = cross(b, c);
  return (a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2]) / 6;
}
export function cageVolume(c: CageSample): number {
  const p = positions(c);
  return TETS.reduce((sum, t) => sum + volume(p, t), 0);
}
function positions(c: CageSample): number[] {
  const p = new Array<number>(24);
  for (let i = 0; i < 8; i++) {
    const r = rest(c, i);
    for (let k = 0; k < 3; k++) p[i * 3 + k] = r[k]! + c.displacements[i * 3 + k]!;
  }
  return p;
}
export function cageEnergy(c: CageState): number {
  return Math.max(...c.displacements.map(Math.abs), ...c.velocities.map((v) => Math.abs(v) * 0.01));
}
export function settleCage(c: CageState): void {
  (c.displacements as number[]).fill(0);
  c.velocities.fill(0);
}

// Eight grabbed cages, twelve times per frame, otherwise repeat steps above 2 ms.
const cageP = new Array<number>(24).fill(0),
  cageBefore = new Array<number>(24).fill(0),
  cageRest = new Array<number>(24).fill(0);
const cageEdgeL = new Array<number>(EDGES.length).fill(0),
  cageVolL = new Array<number>(6).fill(0),
  cageShapeL = new Array<number>(24).fill(0);
const cageA = [0, 0, 0],
  cageB = [0, 0, 0],
  cageG = new Array<number>(12).fill(0);
const cageVA = [0, 0, 0],
  cageVB = [0, 0, 0],
  cageVC = [0, 0, 0],
  cageVBC = [0, 0, 0];
function writeDiff(p: ArrayLike<number>, a: number, b: number, out: number[]): void {
  out[0] = p[a * 3]! - p[b * 3]!;
  out[1] = p[a * 3 + 1]! - p[b * 3 + 1]!;
  out[2] = p[a * 3 + 2]! - p[b * 3 + 2]!;
}
function writeCross(a: readonly number[], b: readonly number[], out: number[], offset: number): void {
  const ax = a[0]!,
    ay = a[1]!,
    az = a[2]!;
  out[offset] = ay * b[2]! - az * b[1]!;
  out[offset + 1] = az * b[0]! - ax * b[2]!;
  out[offset + 2] = ax * b[1]! - ay * b[0]!;
}
function scratchVolume(p: ArrayLike<number>, t: readonly number[]): number {
  writeDiff(p, t[1]!, t[0]!, cageVA);
  writeDiff(p, t[2]!, t[0]!, cageVB);
  writeDiff(p, t[3]!, t[0]!, cageVC);
  writeCross(cageVB, cageVC, cageVBC, 0);
  return (cageVA[0]! * cageVBC[0]! + cageVA[1]! * cageVBC[1]! + cageVA[2]! * cageVBC[2]!) / 6;
}

export function stepCage(
  c: CageState,
  dt: number,
  settings: CageSettings,
  grab?: { point: readonly number[]; displacement: readonly number[] },
): void {
  if (!grab && cageEnergy(c) < 1e-7) return;
  for (let i = 0; i < 8; i++) {
    const q = rest(c, i),
      base = i * 3;
    for (let k = 0; k < 3; k++) {
      cageRest[base + k] = q[k]!;
      cageP[base + k] = q[k]! + c.displacements[base + k]!;
      cageBefore[base + k] = cageP[base + k]!;
    }
  }
  const damping = Math.exp(-(9 + settings.melt * 8) * dt);
  for (let j = 0; j < 24; j++) cageP[j]! += c.velocities[j]! * damping * dt;
  cageEdgeL.fill(0);
  cageVolL.fill(0);
  cageShapeL.fill(0);
  const edgeAlpha = (0.0000005 + settings.softness * 0.00008) / (dt * dt);
  const shapeAlpha = (0.000008 + settings.softness * 0.0002 + settings.melt * 0.0003) / (dt * dt);
  const volumeAlpha = 0.0000000000002 / (dt * dt);
  for (let iter = 0; iter < 6; iter++) {
    // Compliance-based rest-shape constraint: preserves recognisability without snapping.
    for (let j = 0; j < 24; j++) {
      const alpha = shapeAlpha / (0.15 + settings.preserveLetters);
      const dl = (-(cageP[j]! - cageRest[j]!) - alpha * cageShapeL[j]!) / (1 + alpha);
      cageShapeL[j]! += dl;
      cageP[j]! += dl;
    }
    if (grab) {
      const sig = Math.max(c.halfX, c.halfY) * 0.9;
      for (let i = 0; i < 8; i++) {
        let distance = 0;
        for (let k = 0; k < 3; k++) distance += (cageRest[i * 3 + k]! - grab.point[k]!) ** 2;
        const weight = Math.exp(-distance / (2 * sig * sig));
        for (let k = 0; k < 3; k++) {
          const j = i * 3 + k;
          const target = cageRest[j]! + grab.displacement[k]! * weight;
          cageP[j]! += (target - cageP[j]!) * 0.32;
        }
      }
    }
    for (let e = 0; e < EDGES.length; e++) {
      const [a, b] = EDGES[e]!;
      writeDiff(cageP, b, a, cageA);
      const len = Math.hypot(cageA[0]!, cageA[1]!, cageA[2]!);
      writeDiff(cageRest, b, a, cageB);
      const target = Math.hypot(cageB[0]!, cageB[1]!, cageB[2]!);
      if (len < 1e-8) continue;
      const dl = (-(len - target) - edgeAlpha * cageEdgeL[e]!) / (2 + edgeAlpha);
      cageEdgeL[e]! += dl;
      for (let k = 0; k < 3; k++) {
        const correction = (dl * cageA[k]!) / len;
        cageP[a * 3 + k]! -= correction;
        cageP[b * 3 + k]! += correction;
      }
    }
    for (let ti = 0; ti < TETS.length; ti++) {
      const t = TETS[ti]!,
        a = t[0],
        b = t[1],
        cc = t[2],
        d = t[3];
      writeDiff(cageP, cc, a, cageA);
      writeDiff(cageP, d, a, cageB);
      writeCross(cageA, cageB, cageG, 3);
      cageG[3]! /= 6;
      cageG[4]! /= 6;
      cageG[5]! /= 6;
      writeDiff(cageP, d, a, cageA);
      writeDiff(cageP, b, a, cageB);
      writeCross(cageA, cageB, cageG, 6);
      cageG[6]! /= 6;
      cageG[7]! /= 6;
      cageG[8]! /= 6;
      writeDiff(cageP, b, a, cageA);
      writeDiff(cageP, cc, a, cageB);
      writeCross(cageA, cageB, cageG, 9);
      cageG[9]! /= 6;
      cageG[10]! /= 6;
      cageG[11]! /= 6;
      cageG[0] = -cageG[3]! - cageG[6]! - cageG[9]!;
      cageG[1] = -cageG[4]! - cageG[7]! - cageG[10]!;
      cageG[2] = -cageG[5]! - cageG[8]! - cageG[11]!;
      let denom = 0;
      for (let n = 0; n < 12; n++) denom += cageG[n]! * cageG[n]!;
      denom += volumeAlpha;
      const dl = (-(scratchVolume(cageP, t) - scratchVolume(cageRest, t)) - volumeAlpha * cageVolL[ti]!) / denom;
      cageVolL[ti]! += dl;
      for (let n = 0; n < 4; n++) for (let k = 0; k < 3; k++) cageP[t[n]! * 3 + k]! += dl * cageG[n * 3 + k]!;
    }
  }
  // Remove cage translation; the body's centre owns translation and momentum.
  for (let k = 0; k < 3; k++) {
    let mean = 0;
    for (let i = 0; i < 8; i++) mean += cageP[i * 3 + k]! - cageRest[i * 3 + k]!;
    mean /= 8;
    for (let i = 0; i < 8; i++) cageP[i * 3 + k]! -= mean;
  }
  const half = [c.halfX, c.halfY, c.halfZ];
  for (let j = 0; j < 24; j++)
    cageP[j] = cageRest[j]! + clamp(cageP[j]! - cageRest[j]!, -half[j % 3]! * 0.55, half[j % 3]! * 0.55);
  // Reject cell inversion or numerical blow-up, retaining the last valid cage.
  let finite = true;
  for (let j = 0; j < 24; j++) if (!Number.isFinite(cageP[j]!)) finite = false;
  if (!finite || TETS.some((t) => scratchVolume(cageP, t) * scratchVolume(cageRest, t) <= 0)) {
    c.velocities.fill(0);
    return;
  }
  for (let j = 0; j < 24; j++) {
    (c.displacements as number[])[j] = cageP[j]! - cageRest[j]!;
    c.velocities[j] = clamp((cageP[j]! - cageBefore[j]!) / dt, -0.6, 0.6);
  }
}
