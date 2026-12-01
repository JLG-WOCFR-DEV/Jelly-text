import { LETTER, BLOB_RADIUS, SMOOTH, OPTICAL } from "../constants.ts";
import { sminBlend, smin, sdCapsule2, sdCapsule3, sdCircle, sdSphere, opExtrudeRound, mix, smoothstep } from "./ops.ts";
import { getGlyph, type GlyphDef, type LetterDef } from "./glyphs.ts";
import type { FlavorName } from "../flavors.ts";
import { JELLY_FLAVORS, attenuationRgb } from "../flavors.ts";
import { inverseCage, type CageSample } from "../physics/cage.ts";
import { unyawWorldXZ } from "./mascot-profile.ts";
import { sdMascotUnit, mascotShapeBounds, type MascotShape } from "./mascot-shapes.ts";
import { inverseDents, type SurfaceDent } from "../physics/dents.ts";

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
  cage?: CageSample;
  geometry?: { size: number; thickness: number; roundness: number };
  /** Explicit smoothing width in metres; zero gives hard union (fusion off). */
  shapeBlend?: number;
  mascot?: boolean;
  mascotShape?: MascotShape;
  vx?: number;
  vy?: number;
  vz?: number;
  impactAge?: number;
  /** Bounce crouch still pending, in seconds. */
  windup?: number;
  /** Mascot swallowing a letter: 1 at the gulp, 0 once done. */
  gulp?: number;
  /** Radians around Y. Face sits on local +Z. */
  yaw?: number;
  /** Keyboard or clip walk this step, even before speed crosses the glance threshold. */
  walking?: boolean;
  dents?: readonly SurfaceDent[];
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
  /** Physical neck is independent of the display radius. */
  physicalRadius?: number;
  blend?: number;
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
    d = Math.min(d, sdCapsule2(px, py, c.ax - ox, c.ay - oy, c.bx - ox, c.by - oy, c.r));
  }
  for (const p of glyph.dots) {
    d = Math.min(d, sdCircle(px, py, p.x - ox, p.y - oy, p.r));
  }
  return d;
}

export function glyphSdfUnit(x: number, y: number, z: number, glyph: GlyphDef, thickness = 1, roundness = 1): number {
  if (glyph.kind === "blob") {
    return sdSphere(x, y, z, BLOB_RADIUS / LETTER.height);
  }
  const d2 = letter2d(x, y, glyph);
  return opExtrudeRound(d2, z, UNIT_HALF_Z * thickness, UNIT_ROUND * roundness);
}

function bodyLocal(
  x: number,
  y: number,
  z: number,
  body: BodySample,
): { lx: number; ly: number; lz: number; h: number } {
  const h = LETTER.height * (body.geometry?.size ?? 1) * Math.max(0.04, body.scale * (1 - body.slurp * 0.88));
  let lx = x - body.px;
  let ly = y - body.py;
  let lz = z - body.pz;
  if (body.yaw && Math.abs(body.yaw) > 1e-4) [lx, lz] = unyawWorldXZ(lx, lz, body.yaw);
  const sy = Math.max(0.42, body.squash);
  const sxz = Math.sqrt(sy);
  ly /= sy;
  lx *= sxz;
  lz *= sxz;
  if (body.dents?.length) [lx, ly, lz] = inverseDents(body.dents, lx, ly, lz);
  if (body.cage) {
    [lx, ly, lz] = inverseCage(body.cage, lx, ly, lz);
  } else if (body.grabbing) {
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
  if (body.mascot) return sdMascotUnit(lx, ly, lz, body.mascotShape) * h;
  return glyphSdfUnit(lx, ly, lz, glyph, body.geometry?.thickness ?? 1, body.geometry?.roundness ?? 1) * h;
}

const verticalBoundsCache = new Map<string, readonly [number, number]>();
/** Unrounded local glyph outline extents, including accents and descenders. */
export function glyphVerticalBounds(char: string): readonly [number, number] {
  const cached = verticalBoundsCache.get(char);
  if (cached) return cached;
  const glyph = getGlyph(char);
  let bounds: readonly [number, number];
  if (glyph.kind === "blob") bounds = [-BLOB_RADIUS / LETTER.height, BLOB_RADIUS / LETTER.height];
  else {
    let lo = Infinity,
      hi = -Infinity;
    for (const cap of glyph.capsules) {
      lo = Math.min(lo, cap.ay - cap.r, cap.by - cap.r);
      hi = Math.max(hi, cap.ay + cap.r, cap.by + cap.r);
    }
    for (const dot of glyph.dots) {
      lo = Math.min(lo, dot.y - dot.r);
      hi = Math.max(hi, dot.y + dot.r);
    }
    bounds = [lo - 0.5, hi - 0.5];
  }
  verticalBoundsCache.set(char, bounds);
  return bounds;
}
/** Signed centre-to-bottom distance, not a symmetric bounding radius. */
export function bodyHalfHeight(body: BodySample): number {
  const h = LETTER.height * (body.geometry?.size ?? 1) * Math.max(0.04, body.scale * (1 - body.slurp * 0.88));
  const sy = Math.max(0.42, body.squash);
  let bottom = body.mascot ? mascotShapeBounds(body.mascotShape).min[1] : glyphVerticalBounds(body.char)[0] * h;
  if (body.mascot) bottom *= h;
  if (body.char !== "blob") bottom -= UNIT_ROUND * (body.geometry?.roundness ?? 1) * h;
  if (body.cage) {
    let down = 0;
    for (let i = 0; i < 8; i++) down = Math.min(down, body.cage.displacements[i * 3 + 1]!);
    bottom += down;
  }
  return -bottom * sy;
}

export function srgbChannelToLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [
    srgbChannelToLinear(((n >> 16) & 255) / 255),
    srgbChannelToLinear(((n >> 8) & 255) / 255),
    srgbChannelToLinear((n & 255) / 255),
  ];
}

export const FLAVOR_OPTICS = Object.fromEntries(
  Object.entries(JELLY_FLAVORS).map(([name, flavor]) => [
    name,
    {
      color: hexToRgb(flavor.surface),
      absorption: attenuationRgb(flavor.absorption, OPTICAL.attenuationDistance),
    },
  ]),
) as Record<FlavorName, { color: [number, number, number]; absorption: [number, number, number] }>;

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
    const optics = FLAVOR_OPTICS[body.flavor];
    const [cr, cg, cb] = optics.color;
    const [ar, ag, ab] = optics.absorption;
    const k = body.shapeBlend ?? mix(SMOOTH.kMin, SMOOTH.kMax, body.fusion);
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
    const d = sdCapsule3(x, y, z, tether.ax, tether.ay, tether.az, tether.bx, tether.by, tether.bz, tether.radius);
    const fa = FLAVOR_OPTICS[tether.flavorA];
    const fb = FLAVOR_OPTICS[tether.flavorB];
    const [ar, ag, ab] = fa.color;
    const [br, bg, bb] = fb.color;
    const [aa, abn, ac] = fa.absorption;
    const [ba, bbn, bc] = fb.absorption;
    const da = Math.hypot(x - tether.ax, y - tether.ay, z - tether.az);
    const db = Math.hypot(x - tether.bx, y - tether.by, z - tether.bz);
    const nearer = da <= db ? tether.a : tether.b;
    const tx = tether.bx - tether.ax,
      ty = tether.by - tether.ay,
      tz = tether.bz - tether.az;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((x - tether.ax) * tx + (y - tether.ay) * ty + (z - tether.az) * tz) /
          Math.max(1e-8, tx * tx + ty * ty + tz * tz),
      ),
    );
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
      tether.blend ?? tether.radius * 1.8 + SMOOTH.kMin,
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
  // Analytic smooth-min derivative weights, identical to the GPU optical field.
  const weight = k >= 0.000001 ? Math.max(0, Math.min(1, 0.5 + (0.5 * (hit.d - d)) / k)) : d <= hit.d ? 1 : 0;
  hit.colorR = mix(hit.colorR, cr, weight);
  hit.colorG = mix(hit.colorG, cg, weight);
  hit.colorB = mix(hit.colorB, cb, weight);
  hit.attenR = mix(hit.attenR, ar, weight);
  hit.attenG = mix(hit.attenG, ag, weight);
  hit.attenB = mix(hit.attenB, ab, weight);
  if (d < hit.d) {
    hit.nearest = id;
  }
  hit.d = blend.d;
}

/** Distance-only reference for normals, contact and scalar field sampling. */
export function evalDistance(
  x: number,
  y: number,
  z: number,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
): number {
  let d = 1e9;
  for (const body of bodies) {
    if (body.slurp >= 0.98) continue;
    const next = bodySdf(x, y, z, body);
    d = smin(d, next, body.shapeBlend ?? mix(SMOOTH.kMin, SMOOTH.kMax, body.fusion));
  }
  for (const tether of tethers) {
    d = smin(
      d,
      sdCapsule3(x, y, z, tether.ax, tether.ay, tether.az, tether.bx, tether.by, tether.bz, tether.radius),
      tether.blend ?? tether.radius * 1.8 + SMOOTH.kMin,
    );
  }
  return d;
}

export function sdfGradient(
  x: number,
  y: number,
  z: number,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
  eps = 0.0018,
): [number, number, number] {
  const dx = evalDistance(x + eps, y, z, bodies, tethers) - evalDistance(x - eps, y, z, bodies, tethers);
  const dy = evalDistance(x, y + eps, z, bodies, tethers) - evalDistance(x, y - eps, z, bodies, tethers);
  const dz = evalDistance(x, y, z + eps, bodies, tethers) - evalDistance(x, y, z - eps, bodies, tethers);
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
  for (let i = 0; i < 400; i++) {
    const x = ox + dx * t;
    const y = oy + dy * t;
    const z = oz + dz * t;
    const hit = evalField(x, y, z, bodies, tethers);
    if (hit.d < 0.0012 && hit.nearest >= 0) {
      return { x, y, z, nearest: hit.nearest };
    }
    t += Math.max(0.0012, Math.min(hit.d * 0.3, 0.03));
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
