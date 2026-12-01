import { BLOB_RADIUS, LETTER } from "../constants.ts";
import { sdEllipsoid, smin } from "./ops.ts";
import {
  MASCOT_DROP,
  mascotDropBounds,
  mascotDropRadius,
  mascotDropTaper,
  mascotRestFront,
  sdMascotDrop,
} from "./mascot-profile.ts";

export const MASCOT_SHAPES = [
  { id: "drop", label: "Goutte" },
  { id: "mochi", label: "Mochi" },
  { id: "cloud", label: "Nuage" },
  { id: "bunny", label: "Lapin" },
  { id: "star", label: "Étoile" },
  { id: "ghost", label: "Petit fantôme" },
] as const;
export type MascotShape = (typeof MASCOT_SHAPES)[number]["id"];
/** New character choice; an omitted shape in an existing document still means drop. */
export const DEFAULT_MASCOT_SHAPE: MascotShape = "ghost";
export function isMascotShape(value: unknown): value is MascotShape {
  return MASCOT_SHAPES.some((shape) => shape.id === value);
}
export function mascotShapeCode(shape: MascotShape = "drop"): number {
  return MASCOT_SHAPES.findIndex((value) => value.id === shape);
}
export function mascotShapeLabel(shape: MascotShape = "drop"): string {
  return MASCOT_SHAPES[mascotShapeCode(shape)]?.label ?? "Goutte";
}

type Point = [number, number, number];
type Lobe = { center: Point; radii: Point; angle: number; c: number; s: number };
type Profile = { lobes: Lobe[]; blend: number; box?: { half: Point; round: number } };
const lobe = (x: number, y: number, rx: number, ry: number, rz: number, angle = 0): Lobe => ({
  center: [x, y, 0],
  radii: [rx, ry, rz],
  angle,
  c: Math.cos(angle),
  s: Math.sin(angle),
});
// All dimensions share one normalized radius. The same authored primitives
// generate the CPU field, the GPU field and the smooth isolated skin.
const PROFILES: Record<Exclude<MascotShape, "drop">, Profile> = {
  mochi: { lobes: [], blend: 0.18, box: { half: [0.72, 0.62, 0.55], round: 0.42 } },
  cloud: {
    blend: 0.2,
    lobes: [
      lobe(0, 0.15, 0.72, 1, 0.85),
      lobe(-0.78, -0.15, 0.72, 0.62, 0.68),
      lobe(0.78, -0.15, 0.72, 0.62, 0.68),
      lobe(0, -0.32, 1.2, 0.5, 0.68),
    ],
  },
  bunny: {
    blend: 0.18,
    lobes: [
      lobe(0, -0.12, 1.1, 0.95, 0.86),
      lobe(-0.48, 0.85, 0.29, 0.88, 0.37, 0.14),
      lobe(0.48, 0.85, 0.29, 0.88, 0.37, -0.14),
    ],
  },
  star: {
    blend: 0.2,
    lobes: [
      lobe(0, 0, 0.85, 0.85, 0.7),
      ...Array.from({ length: 5 }, (_, i) => {
        const angle = Math.PI / 2 + (i * Math.PI * 2) / 5;
        return lobe(Math.cos(angle) * 0.72, Math.sin(angle) * 0.72, 0.44, 0.64, 0.64, angle - Math.PI / 2);
      }),
    ],
  },
  ghost: {
    blend: 0.12,
    lobes: [
      lobe(0, 0.24, 0.98, 1.02, 0.8),
      lobe(0, -0.38, 1.05, 0.62, 0.76),
      lobe(-0.7, -0.7, 0.43, 0.34, 0.63),
      lobe(0, -0.76, 0.42, 0.3, 0.66),
      lobe(0.7, -0.7, 0.43, 0.34, 0.63),
    ],
  },
};
const R = BLOB_RADIUS / LETTER.height;

function profileDistance(x: number, y: number, z: number, profile: Profile): number {
  if (profile.box) {
    const q = [Math.abs(x) - profile.box.half[0], Math.abs(y) - profile.box.half[1], Math.abs(z) - profile.box.half[2]];
    return Math.hypot(...q.map((value) => Math.max(0, value))) + Math.min(Math.max(...q), 0) - profile.box.round;
  }
  let d = 1000;
  for (const part of profile.lobes) {
    const dx = x - part.center[0],
      dy = y - part.center[1],
      c = part.c,
      s = part.s;
    d = smin(d, sdEllipsoid(dx * c + dy * s, -dx * s + dy * c, z, ...part.radii), profile.blend);
  }
  return d;
}

/** Distances in letter-height units; legacy scenes without a shape retain the drop. */
export function sdMascotUnit(x: number, y: number, z: number, shape: MascotShape = "drop"): number {
  return shape === "drop" ? sdMascotDrop(x, y, z) : profileDistance(x / R, y / R, z / R, PROFILES[shape]) * R;
}

export type MascotBounds = { min: Point; max: Point };
const boundsCache = new Map<MascotShape, MascotBounds>();
export function mascotShapeBounds(shape: MascotShape = "drop"): MascotBounds {
  const cached = boundsCache.get(shape);
  if (cached) return cached;
  if (shape === "drop") {
    const [lo, hi] = mascotDropBounds(),
      radius = mascotDropRadius();
    const bounds: MascotBounds = { min: [-radius, lo, -radius], max: [radius, hi, radius] };
    boundsCache.set(shape, bounds);
    return bounds;
  }
  const profile = PROFILES[shape];
  const min: Point = [Infinity, Infinity, Infinity],
    max: Point = [-Infinity, -Infinity, -Infinity];
  if (profile.box)
    for (let k = 0; k < 3; k++) {
      max[k] = profile.box.half[k]! + profile.box.round;
      min[k] = -max[k]!;
    }
  else
    for (const part of profile.lobes) {
      const c = part.c,
        s = part.s;
      const extents = [
        Math.hypot(part.radii[0] * c, part.radii[1] * s),
        Math.hypot(part.radii[0] * s, part.radii[1] * c),
        part.radii[2],
      ];
      for (let k = 0; k < 3; k++) {
        const pad = (profile.blend * profile.lobes.length) / 4;
        min[k] = Math.min(min[k]!, part.center[k]! - extents[k]! - pad);
        max[k] = Math.max(max[k]!, part.center[k]! + extents[k]! + pad);
      }
    }
  // Support height uses the visible underside, rather than meshing padding.
  // Symmetric depth puts the lowest support on z=0. Refine each x slice once.
  let bottom = Infinity;
  for (let i = 0; i <= 256; i++) {
    const x = min[0] + ((max[0] - min[0]) * i) / 256;
    let inside = NaN;
    for (let j = 0; j <= 24; j++) {
      const y = min[1] + ((max[1] - min[1]) * j) / 24;
      if (profileDistance(x, y, 0, profile) <= 0) {
        inside = y;
        break;
      }
    }
    if (!Number.isFinite(inside)) continue;
    let low = min[1],
      high = inside;
    for (let j = 0; j < 22; j++) {
      const y = (low + high) / 2;
      if (profileDistance(x, y, 0, profile) < 0) high = y;
      else low = y;
    }
    bottom = Math.min(bottom, high);
  }
  const bounds: MascotBounds = {
    min: [min[0] * R, bottom * R, min[2] * R],
    max: max.map((value) => value * R) as Point,
  };
  boundsCache.set(shape, bounds);
  return bounds;
}

/** Surface point for one unit-sphere direction; all profiles enclose their origin. */
export function mascotRestPoint(x: number, y: number, z: number, shape: MascotShape = "drop"): Point {
  if (shape === "drop") {
    const py = BLOB_RADIUS * (MASCOT_DROP.lift + MASCOT_DROP.ry * y);
    const radius = BLOB_RADIUS * MASCOT_DROP.rx * mascotDropTaper(py / BLOB_RADIUS);
    return [x * radius, py, z * radius];
  }
  const bounds = mascotShapeBounds(shape);
  let lo = 0,
    hi = Math.hypot(...bounds.max.map((value, k) => Math.max(value, -bounds.min[k]!))) * 1.1;
  for (let i = 0; i < 24; i++) {
    const t = (lo + hi) / 2;
    if (sdMascotUnit(x * t, y * t, z * t, shape) < 0) lo = t;
    else hi = t;
  }
  const t = ((lo + hi) / 2) * LETTER.height;
  return [x * t, y * t, z * t];
}

/** Exact front depth in letter units by bisection, or null outside the silhouette. */
function exactFront(ux: number, uy: number, shape: Exclude<MascotShape, "drop">, steps = 14): number | null {
  if (sdMascotUnit(ux, uy, 0, shape) >= 0) return null;
  let low = 0,
    high = mascotShapeBounds(shape).max[2];
  for (let i = 0; i < steps; i++) {
    const mid = (low + high) / 2;
    if (sdMascotUnit(ux, uy, mid, shape) < 0) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Front depth sampled once per shape on a 96-cell grid. A face asks for ~1,600
 * points per frame; bisecting the lobes each time cost 2–3 µs per point, about
 * 25 ms per frame for eight bunnies or clouds. Cells near the silhouette, where
 * the depth falls steeply, keep the exact bisection. */
type FrontTable = { x0: number; y0: number; step: number; nx: number; ny: number; depth: Float32Array };
const FRONT_CELLS = 96;
const frontTables = new Map<MascotShape, FrontTable>();
function frontTable(shape: Exclude<MascotShape, "drop">): FrontTable {
  const cached = frontTables.get(shape);
  if (cached) return cached;
  const { min, max } = mascotShapeBounds(shape);
  const step = Math.max(max[0] - min[0], max[1] - min[1]) / FRONT_CELLS;
  const nx = Math.ceil((max[0] - min[0]) / step) + 1,
    ny = Math.ceil((max[1] - min[1]) / step) + 1;
  const depth = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      depth[j * nx + i] = exactFront(min[0] + i * step, min[1] + j * step, shape, 22) ?? Number.NaN;
  const table = { x0: min[0], y0: min[1], step, nx, ny, depth };
  frontTables.set(shape, table);
  return table;
}

/** Front surface in metres, shared by eyes, mouth and interior bubbles. */
export function mascotShapeFront(x: number, y: number, depth = 0, shape: MascotShape = "drop"): Point {
  if (shape === "drop") return mascotRestFront(x, y, depth);
  const ux = x / LETTER.height,
    uy = y / LETTER.height;
  const table = frontTable(shape);
  const fx = (ux - table.x0) / table.step,
    fy = (uy - table.y0) / table.step;
  const i = Math.floor(fx),
    j = Math.floor(fy);
  if (i >= 0 && j >= 0 && i < table.nx - 1 && j < table.ny - 1) {
    const at = j * table.nx + i,
      d = table.depth;
    const a = d[at]!,
      b = d[at + 1]!,
      c = d[at + table.nx]!,
      e = d[at + table.nx + 1]!;
    // Interpolate only well inside: every corner deeper than four cells.
    const floor = table.step * 4;
    if (a > floor && b > floor && c > floor && e > floor) {
      const tx = fx - i,
        ty = fy - j;
      const z = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
      return [x, y, z * LETTER.height + depth];
    }
  }
  const z = exactFront(ux, uy, shape);
  return [x, y, z === null ? depth : z * LETTER.height + depth];
}

const f = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value));
const v = (point: Point) => `vec3f(${point.map(f).join(",")})`;
/** Generated from the exact same primitive data as profileDistance. */
export const MASCOT_VARIANTS_WGSL = /* wgsl */ `
fn mascotLobe(p:vec3f,center:vec3f,rad:vec3f,cs:vec2f)->f32 {
  let t=p-center;let q=vec3f(t.x*cs.x+t.y*cs.y,-t.x*cs.y+t.y*cs.x,t.z);
  let k0=length(q/rad);let k1=length(q/(rad*rad));
  return select(-min(rad.x,min(rad.y,rad.z)),k0*(k0-1.0)/max(k1,0.000000000001),k1>=0.000000000001);
}
fn mascotSmooth(a:f32,b:f32,k:f32)->f32 {let h=max(k-abs(a-b),0.0)/k;return min(a,b)-h*h*k*0.25;}
fn mascotVariant(p0:vec3f,shape:u32)->f32 {
  let p=p0/${f(R)};
  ${MASCOT_SHAPES.slice(1)
    .map(({ id }, i) => {
      const profile = PROFILES[id as Exclude<MascotShape, "drop">];
      const body = profile.box
        ? `let q=abs(p)-${v(profile.box.half)};return (length(max(q,vec3f(0.0)))+min(max(q.x,max(q.y,q.z)),0.0)-${f(profile.box.round)})*${f(R)};`
        : `var d=1000.0;${profile.lobes.map((part) => `d=mascotSmooth(d,mascotLobe(p,${v(part.center)},${v(part.radii)},vec2f(${f(Math.cos(part.angle))},${f(Math.sin(part.angle))})),${f(profile.blend)});`).join("\n")}return d*${f(R)};`;
      return `if(shape==${i + 1}u){${body}}`;
    })
    .join("\n")}
  return (length(p)-1.0)*${f(R)};
}`;
