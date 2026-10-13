import { bodyHalfHeight, type BodySample } from "../sdf/field.ts";

/** Resting breath: a slow squash anchored on the base, presentation only.
 * Physics, picking and saved state keep the simulated squash; the skin, face,
 * bubbles and shadow read the same breathed sample so nothing detaches. */
export const BREATH = { period: 3.4, amplitude: .018, calmSpeed: .03, settleAfterImpact: .15, fadeIn: .25 } as const;

function smoothUnit(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** 0 while the body is handled or moving, 1 once it has settled. */
export function breathWeight(body: BodySample): number {
  if (!body.mascot || body.grabbing || body.walking || body.slurp > .02) return 0;
  const speed = Math.hypot(body.vx ?? 0, body.vy ?? 0, body.vz ?? 0);
  const still = smoothUnit(1 - speed / BREATH.calmSpeed);
  const landed = smoothUnit(((body.impactAge ?? 99) - BREATH.settleAfterImpact) / BREATH.fadeIn);
  return still * landed;
}

/** Inhale is slower than exhale, like a sleeping pet: rise for 60% of the cycle. */
export function breathCurve(time: number, id: number): number {
  const cycle = ((time / BREATH.period + (id * .618) % 1) % 1 + 1) % 1;
  const t = cycle < .6 ? cycle / .6 * .5 : .5 + (cycle - .6) / .4 * .5;
  return -Math.cos(t * Math.PI * 2);
}

/** Same array when nothing breathes, so callers keep their caches. */
export function breathingSamples(
  bodies: readonly BodySample[],
  time: number,
  reduced: boolean,
  breathes: (id: number) => boolean = () => true,
): readonly BodySample[] {
  if (reduced) return bodies;
  let result: BodySample[] | null = null;
  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i]!;
    if (!body.mascot || !breathes(body.id)) continue;
    const weight = breathWeight(body);
    if (weight <= 1e-3) continue;
    const squash = body.squash * (1 + BREATH.amplitude * weight * breathCurve(time, body.id));
    // Keep the base on its support: half height is linear in squash.
    const half = bodyHalfHeight(body);
    const py = body.py + half / Math.max(.42, body.squash) * (Math.max(.42, squash) - Math.max(.42, body.squash));
    result ??= bodies.slice();
    result[i] = { ...body, squash, py };
  }
  return result ?? bodies;
}
