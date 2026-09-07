import { LETTER, BLOB_RADIUS, SMOOTH, OPTICAL } from "../constants.ts";
import {
  sminBlend,
  sdCapsule2,
  sdCapsule3,
  sdCircle,
  sdSphere,
  opExtrudeRound,
  mix,
  smoothstep,
} from "./ops.ts";
import { getGlyph, type GlyphDef, type LetterDef } from "./glyphs.ts";
import type { FlavorName } from "../flavors.ts";
import { JELLY_FLAVORS, attenuationRgb } from "../flavors.ts";

export type BodySample = {
  id: number;
  char: string;
  flavor: FlavorName;
  px: number;
  py: number;
  pz: number;
  squash: number;
  scale: number;
  slurp: number;
  grabbing: boolean;
  grabLocalX: number;
  grabLocalY: number;
  grabLocalZ: number;
  grabDispX: number;
  grabDispY: number;
  grabDispZ: number;
  fusion: number;
  radius: number;
};

export type Tether = {
  a: number;
  b: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  radius: number;
  flavorA: FlavorName;
  flavorB: FlavorName;
};

export const NO_TETHERS: readonly Tether[] = [];

export type FieldHit = {
  d: number;
  nearest: number;
  colorR: number;
  colorG: number;
  colorB: number;
  attenR: number;
  attenG: number;
  attenB: number;
};

const UNIT_HALF_Z = LETTER.thick / 2 / LETTER.height;
const UNIT_ROUND = LETTER.round / LETTER.height;

function letter2d(px: number, py: number, glyph: LetterDef): number {
  const ox = glyph.width / 2;
  const oy = 0.5;
  let d = 1e9;
  for (const c of glyph.capsules) {
    d = Math.min(
      d,
      sdCapsule2(px, py, c.ax - ox, c.ay - oy, c.bx - ox, c.by - oy, c.r),
    );
  }
  for (const p of glyph.dots) {
    d = Math.min(d, sdCircle(px, py, p.x - ox, p.y - oy, p.r));
  }
  return d;
}

export function glyphSdfUnit(x: number, y: number, z: number, glyph: GlyphDef): number {
  if (glyph.kind === "blob") {
    return sdSphere(x, y, z, BLOB_RADIUS / LETTER.height);
  }
  const d2 = letter2d(x, y, glyph);
  return opExtrudeRound(d2, z, UNIT_HALF_Z, UNIT_ROUND);
}

function bodyLocal(
  x: number,
  y: number,
  z: number,
  body: BodySample,
): { lx: number; ly: number; lz: number; h: number } {
  const h = LETTER.height * Math.max(0.04, body.scale * (1 - body.slurp * 0.88));
  let lx = x - body.px;
  let ly = y - body.py;
  let lz = z - body.pz;
  const sy = Math.max(0.42, body.squash);
  const sxz = Math.sqrt(sy);
  ly /= sy;
  lx *= sxz;
  lz *= sxz;
  if (body.grabbing) {
    const dx = lx - body.grabLocalX;
    const dy = ly - body.grabLocalY;
    const dz = lz - body.grabLocalZ;
    const sigma = body.radius * 0.85;
    const w = Math.exp(-(dx * dx + dy * dy + dz * dz) / Math.max(1e-6, 2 * sigma * sigma));
    lx -= body.grabDispX * w;
    ly -= body.grabDispY * w;
    lz -= body.grabDispZ * w;
  }
  return { lx: lx / h, ly: ly / h, lz: lz / h, h };
}

export function bodySdf(x: number, y: number, z: number, body: BodySample): number {
  const glyph = getGlyph(body.char);
  const { lx, ly, lz, h } = bodyLocal(x, y, z, body);
  return glyphSdfUnit(lx, ly, lz, glyph) * h;
}

export function bodyHalfHeight(body: BodySample): number {
  const h = LETTER.height * Math.max(0.04, body.scale * (1 - body.slurp * 0.88));
  const sy = Math.max(0.42, body.squash);
  if (body.char === "blob") {
    return BLOB_RADIUS * body.scale * (1 - body.slurp * 0.88) * sy;
  }
  return 0.52 * h * sy;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const emptyHit = (): FieldHit => ({
  d: 1e9,
  nearest: -1,
  colorR: 1,
  colorG: 1,
  colorB: 1,
  attenR: 1,
  attenG: 1,
  attenB: 1,
});

export function evalField(
  x: number,
  y: number,
  z: number,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
): FieldHit {
  const hit = emptyHit();
  if (bodies.length === 0 && tethers.length === 0) {
    return hit;
  }

  let bound = 1e9;
  for (const body of bodies) {
    if (body.slurp >= 0.98) {
      continue;
    }
    const pad = body.radius + SMOOTH.kMax + 0.02;
    const dx = Math.abs(x - body.px) - pad;
    const dy = Math.abs(y - body.py) - pad;
    const dz = Math.abs(z - body.pz) - pad;
    const outside = Math.max(dx, dy, dz);
    if (outside > 0) {
      bound = Math.min(bound, outside);
      continue;
    }
    const d = bodySdf(x, y, z, body);
    const flavor = JELLY_FLAVORS[body.flavor];
    const [cr, cg, cb] = hexToRgb(flavor.surface);
    const [ar, ag, ab] = attenuationRgb(flavor.absorption, OPTICAL.attenuationDistance);
    const k = mix(SMOOTH.kMin, SMOOTH.kMax, body.fusion);
    absorb(hit, d, body.id, cr, cg, cb, ar, ag, ab, k);
  }

  for (const tether of tethers) {
    const pad = tether.radius + 0.02;
    const minX = Math.min(tether.ax, tether.bx) - pad;
    const maxX = Math.max(tether.ax, tether.bx) + pad;
    const minY = Math.min(tether.ay, tether.by) - pad;
    const maxY = Math.max(tether.ay, tether.by) + pad;
    const minZ = Math.min(tether.az, tether.bz) - pad;
    const maxZ = Math.max(tether.az, tether.bz) + pad;
    if (x < minX || x > maxX || y < minY || y > maxY || z < minZ || z > maxZ) {
      const dx = Math.max(minX - x, 0, x - maxX);
      const dy = Math.max(minY - y, 0, y - maxY);
      const dz = Math.max(minZ - z, 0, z - maxZ);
      bound = Math.min(bound, Math.hypot(dx, dy, dz));
      continue;
    }
    const d = sdCapsule3(
      x,
      y,
      z,
      tether.ax,
      tether.ay,
      tether.az,
      tether.bx,
      tether.by,
      tether.bz,
      tether.radius,
    );
    const fa = JELLY_FLAVORS[tether.flavorA];
    const fb = JELLY_FLAVORS[tether.flavorB];
    const [ar, ag, ab] = hexToRgb(fa.surface);
    const [br, bg, bb] = hexToRgb(fb.surface);
    const [aa, abn, ac] = attenuationRgb(fa.absorption, OPTICAL.attenuationDistance);
    const [ba, bbn, bc] = attenuationRgb(fb.absorption, OPTICAL.attenuationDistance);
    const da = Math.hypot(x - tether.ax, y - tether.ay, z - tether.az);
    const db = Math.hypot(x - tether.bx, y - tether.by, z - tether.bz);
    const nearer = da <= db ? tether.a : tether.b;
    const t = da / Math.max(1e-6, da + db);
    absorb(
      hit,
      d,
      nearer,
      mix(ar, br, t),
      mix(ag, bg, t),
      mix(ab, bb, t),
      mix(aa, ba, t),
      mix(abn, bbn, t),
      mix(ac, bc, t),
      tether.radius * 1.8 + SMOOTH.kMin,
    );
  }

  if (hit.nearest < 0) {
    hit.d = bound;
  }
  return hit;
}

function absorb(
  hit: FieldHit,
  d: number,
  id: number,
  cr: number,
  cg: number,
  cb: number,
  ar: number,
  ag: number,
  ab: number,
  k: number,
): void {
  if (hit.nearest < 0) {
    hit.d = d;
    hit.nearest = id;
    hit.colorR = cr;
    hit.colorG = cg;
    hit.colorB = cb;
    hit.attenR = ar;
    hit.attenG = ag;
    hit.attenB = ab;
    return;
  }
  const blend = sminBlend(hit.d, d, k);
  hit.colorR = mix(hit.colorR, cr, blend.t);
  hit.colorG = mix(hit.colorG, cg, blend.t);
  hit.colorB = mix(hit.colorB, cb, blend.t);
  hit.attenR = mix(hit.attenR, ar, blend.t);
  hit.attenG = mix(hit.attenG, ag, blend.t);
  hit.attenB = mix(hit.attenB, ab, blend.t);
  if (d < hit.d) {
    hit.nearest = id;
  }
  hit.d = blend.d;
}

export function sdfGradient(
  x: number,
  y: number,
  z: number,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
  eps = 0.0018,
): [number, number, number] {
  const dx = evalField(x + eps, y, z, bodies, tethers).d - evalField(x - eps, y, z, bodies, tethers).d;
  const dy = evalField(x, y + eps, z, bodies, tethers).d - evalField(x, y - eps, z, bodies, tethers).d;
  const dz = evalField(x, y, z + eps, bodies, tethers).d - evalField(x, y, z - eps, bodies, tethers).d;
  const len = Math.hypot(dx, dy, dz) || 1;
  return [dx / len, dy / len, dz / len];
}

export function raycastField(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
  maxDist = 0.9,
): { x: number; y: number; z: number; nearest: number } | null {
  let t = 0.004;
  for (let i = 0; i < 90; i++) {
    const x = ox + dx * t;
    const y = oy + dy * t;
    const z = oz + dz * t;
    const hit = evalField(x, y, z, bodies, tethers);
    if (hit.d < 0.0012 && hit.nearest >= 0) {
      return { x, y, z, nearest: hit.nearest };
    }
    t += Math.max(0.002, hit.d);
    if (t > maxDist) {
      return null;
    }
  }
  return null;
}

export function smoothKFromDistance(dist: number, radiusSum: number): number {
  const t = 1 - smoothstep(radiusSum * 0.75, radiusSum * SMOOTH.breakDistance, dist);
  return mix(SMOOTH.kMin, SMOOTH.kMax, t);
}
