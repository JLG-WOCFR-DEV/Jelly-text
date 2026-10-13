import type { BodySample } from "./sdf/field.ts";
import { localAnchor } from "./sdf/topology.ts";
import { unyawWorldXZ } from "./sdf/mascot-profile.ts";

/** Same screen radius as the curious glance in `pointerLook`. */
export const GLANCE_RADIUS = 0.34;
const GLANCE_DEAD = 0.045;

export type SurfaceTouch = {
  bodyId: number;
  /** Local rest-space point, the same frame as a grab anchor. */
  point: readonly [number, number, number];
  /** Local rest-space offset applied to the near cage corners, in metres. */
  displacement: readonly [number, number, number];
  /** A moving pass. Absent on a still lean and on a press dent. */
  caress?: boolean;
};

export type GlanceBody = {
  sample: BodySample;
  screenX: number;
  screenY: number;
  behind: boolean;
  softness: number;
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function reachMetres(softness: number, proximity: number): number {
  return (0.008 + clamp01(softness) * 0.014) * proximity;
}

function imprintMetres(softness: number): number {
  return 0.01 + clamp01(softness) * 0.016;
}

/** NDC motion at or below this is pointer noise, not a pass. */
const STROKE_DEAD = 0.004;
/** NDC motion that reaches the full stroke depth. Anything faster stays capped. */
const STROKE_FULL = 0.045;

function strokeMetres(softness: number, speed: number): number {
  const t = clamp01((speed - STROKE_DEAD) / (STROKE_FULL - STROKE_DEAD));
  return (0.004 + clamp01(softness) * 0.008) * t;
}

function unit(x: number, y: number, z: number): [number, number, number] | null {
  const length = Math.hypot(x, y, z);
  if (length < 1e-5) return null;
  return [x / length, y / length, z / length];
}

/**
 * Screen offset to a body-local direction.
 * Camera right and up are world axes. Yaw is the body's heading around Y.
 * Check: right=(1,0,0), up=(0,1,0), dx>0, yaw=0 → local +X.
 * Check: same camera, yaw=+π/2 (face turns toward world +X) → local +Z.
 */
export function glanceLocal(
  dx: number,
  dy: number,
  right: readonly [number, number, number],
  up: readonly [number, number, number],
  yaw: number,
  squash: number,
): [number, number, number] | null {
  const wx = right[0] * dx + up[0] * dy;
  const wy = right[1] * dx + up[1] * dy;
  const wz = right[2] * dx + up[2] * dy;
  let lx = wx;
  let lz = wz;
  if (Math.abs(yaw) > 1e-4) [lx, lz] = unyawWorldXZ(lx, lz, yaw);
  const sy = Math.max(0.42, squash);
  const sxz = Math.sqrt(sy);
  return unit(lx * sxz, wy / sy, lz * sxz);
}

/**
 * Hover leans the nearest gel toward the pointer.
 * A moving pass deepens that lean. Over the centre, where a still pointer stays quiet,
 * the pass shoves the surface along the stroke.
 * A deform press dents inward. None of these translate the body.
 * Reduced motion skips the lean and the pass.
 *
 * Stroke check: hover on screen right, stroke toward screen left, yaw 0
 * → displacement stays local +X and outruns the still lean.
 * Centre check: hover on the body centre, stroke toward screen right, yaw 0 → local +X.
 * The same centre stroke at yaw +π/2 → local +Z.
 */
export function surfaceTouch(options: {
  bodies: readonly GlanceBody[];
  hover: { x: number; y: number } | null;
  press: { bodyId: number; x: number; y: number; z: number } | null;
  right: readonly [number, number, number];
  up: readonly [number, number, number];
  reduced: boolean;
  imprint: boolean;
  stroke?: { x: number; y: number } | null;
}): SurfaceTouch | null {
  const press = options.press;
  if (options.imprint && press) {
    const body = options.bodies.find((item) => item.sample.id === press.bodyId && !item.behind);
    if (body && !body.sample.grabbing && body.sample.slurp < 0.5) {
      const anchor = localAnchor(body.sample, [press.x, press.y, press.z]);
      const direction = unit(anchor[0], anchor[1], anchor[2]);
      if (direction) {
        const depth = imprintMetres(body.softness);
        return {
          bodyId: body.sample.id,
          point: anchor,
          displacement: [-direction[0] * depth, -direction[1] * depth, -direction[2] * depth],
        };
      }
    }
  }
  if (options.reduced || !options.hover) return null;
  const stroke = options.stroke;
  const strokeSpeed = stroke ? Math.hypot(stroke.x, stroke.y) : 0;
  const stroking = strokeSpeed > STROKE_DEAD;
  let best: GlanceBody | null = null;
  let bestDist = Infinity;
  let bestDx = 0;
  let bestDy = 0;
  for (const body of options.bodies) {
    if (body.behind || body.sample.grabbing || body.sample.slurp > 0.5) continue;
    const dx = options.hover.x - body.screenX;
    const dy = options.hover.y - body.screenY;
    const dist = Math.hypot(dx, dy);
    if (dist > GLANCE_RADIUS || dist >= bestDist) continue;
    best = body;
    bestDist = dist;
    bestDx = dx;
    bestDy = dy;
  }
  if (!best || (bestDist < GLANCE_DEAD && !stroking)) return null;
  const yaw = best.sample.yaw ?? 0;
  const radius = Math.max(0.01, best.sample.radius);
  let ox = 0;
  let oy = 0;
  let oz = 0;
  let px = 0;
  let py = 0;
  let pz = 0;
  if (bestDist >= GLANCE_DEAD) {
    const direction = glanceLocal(bestDx, bestDy, options.right, options.up, yaw, best.sample.squash);
    if (!direction) return null;
    const proximity = 0.45 + 0.55 * (1 - bestDist / GLANCE_RADIUS);
    const depth = reachMetres(best.softness, proximity);
    ox = direction[0] * depth;
    oy = direction[1] * depth;
    oz = direction[2] * depth;
    px = direction[0] * radius * 0.72;
    py = direction[1] * radius * 0.72;
    pz = direction[2] * radius * 0.72;
  }
  let caress = false;
  if (stroking && stroke) {
    const extra = strokeMetres(best.softness, strokeSpeed);
    if (bestDist >= GLANCE_DEAD) {
      const lean = Math.hypot(ox, oy, oz);
      if (lean > 1e-8 && extra > 0) {
        ox += (ox / lean) * extra;
        oy += (oy / lean) * extra;
        oz += (oz / lean) * extra;
        caress = true;
      }
    } else {
      const sweep = glanceLocal(stroke.x, stroke.y, options.right, options.up, yaw, best.sample.squash);
      if (sweep && extra > 0) {
        ox = sweep[0] * extra;
        oy = sweep[1] * extra;
        oz = sweep[2] * extra;
        px = sweep[0] * radius * 0.55;
        py = sweep[1] * radius * 0.55;
        pz = sweep[2] * radius * 0.55;
        caress = true;
      }
    }
  }
  if (Math.hypot(ox, oy, oz) < 1e-6) return null;
  return {
    bodyId: best.sample.id,
    point: [px, py, pz],
    displacement: [ox, oy, oz],
    ...(caress ? { caress: true } : {}),
  };
}
