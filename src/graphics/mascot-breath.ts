import { bodyHalfHeight, type BodySample } from "../sdf/field.ts";
import { unyawWorldXZ } from "../sdf/mascot-profile.ts";

/** Resting breath: a slow squash anchored on the base, presentation only.
 * Physics, picking and saved state keep the simulated squash; the skin, face,
 * bubbles and shadow read the same breathed sample so nothing detaches. */
export const BREATH = {
  period: 3.4,
  amplitude: 0.018,
  calmSpeed: 0.03,
  settleAfterImpact: 0.15,
  fadeIn: 0.25,
} as const;

function smoothUnit(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** 0 while the body is handled or moving, 1 once it has settled. */
export function breathWeight(body: BodySample): number {
  if (!body.mascot || body.grabbing || body.walking || body.slurp > 0.02) return 0;
  const speed = Math.hypot(body.vx ?? 0, body.vy ?? 0, body.vz ?? 0);
  const still = smoothUnit(1 - speed / BREATH.calmSpeed);
  const landed = smoothUnit(((body.impactAge ?? 99) - BREATH.settleAfterImpact) / BREATH.fadeIn);
  return still * landed;
}

/** Inhale is slower than exhale, like a sleeping pet: rise for 60% of the cycle. */
export function breathAt(cycle: number): number {
  const c = ((cycle % 1) + 1) % 1;
  const t = c < 0.6 ? (c / 0.6) * 0.5 : 0.5 + ((c - 0.6) / 0.4) * 0.5;
  return -Math.cos(t * Math.PI * 2);
}

export function breathCurve(time: number, id: number): number {
  return breathAt(time / BREATH.period + ((id * 0.618) % 1));
}

/** Mood-driven breath for one mascot. `cycle` is integrated by the owner, so a
 * changing period never jumps the phase. */
export type BreathStyle = {
  cycle: number;
  amplitude: number;
  sag: number;
  tremble: number;
  lean?: readonly [number, number];
};

/** Same array when nothing breathes, so callers keep their caches. */
export function breathingSamples(
  bodies: readonly BodySample[],
  time: number,
  reduced: boolean,
  breathes: (id: number) => boolean = () => true,
  styleOf?: (id: number) => BreathStyle | undefined,
): readonly BodySample[] {
  if (reduced) return bodies;
  let result: BodySample[] | null = null;
  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i]!;
    if (!body.mascot || !breathes(body.id)) continue;
    const style = styleOf?.(body.id);
    const weight = breathWeight(body);
    // A fright trembles even in mid-air; only a hand on the body stills it.
    const tremble =
      style && !body.grabbing && body.slurp < 0.02 ? style.tremble * Math.sin(time * Math.PI * 2 * 13) : 0;
    if (weight <= 1e-3 && Math.abs(tremble) < 1e-4) continue;
    const breath = style
      ? style.amplitude * breathAt(style.cycle) - style.sag
      : BREATH.amplitude * breathCurve(time, body.id);
    const squash = body.squash * (1 + breath * weight + tremble);
    // Keep the base on its support: half height is linear in squash.
    const half = bodyHalfHeight(body);
    const py = body.py + (half / Math.max(0.42, body.squash)) * (Math.max(0.42, squash) - Math.max(0.42, body.squash));
    result ??= bodies.slice();
    let cage = body.cage;
    if (style?.lean && cage) {
      const [dx, dz] = unyawWorldXZ(style.lean[0] * weight, style.lean[1] * weight, body.yaw ?? 0);
      const displacements = [...cage.displacements];
      for (let corner = 0; corner < 8; corner++)
        if (corner & 2) {
          displacements[corner * 3]! += dx;
          displacements[corner * 3 + 2]! += dz;
        }
      cage = { ...cage, displacements };
    }
    result[i] = { ...body, squash, py, ...(cage ? { cage } : {}) };
  }
  return result ?? bodies;
}
