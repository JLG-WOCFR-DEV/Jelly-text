import { BREATH, breathAt, breathCurve, breathWeight, type BreathStyle } from "./mascot-breath.ts";
import type { BodySample } from "../sdf/field.ts";

export type GroundLight = { scale: number; intensity: number; tint: readonly [number, number, number] };
export type GroundLightOf = (body: BodySample) => GroundLight;
export const STILL_GROUND_LIGHT: GroundLight = { scale: 1, intensity: 1, tint: [1, 1, 1] };

/** The skin and its ground light read the same integrated breath cycle. No wall clock or random state. */
export function groundLight(
  body: BodySample,
  time: number,
  reduced: boolean,
  style?: BreathStyle,
  moodTint: readonly number[] = [1, 1, 1],
  breathes = true,
): GroundLight {
  if (!body.mascot) return STILL_GROUND_LIGHT;
  const phase = style ? breathAt(style.cycle) : breathCurve(time, body.id);
  const amplitude = style ? Math.min(1, style.amplitude / BREATH.amplitude) : 1;
  const pulse = reduced || !breathes ? 0 : 0.08 * amplitude * breathWeight(body) * phase;
  const warmth = Math.max(0, (moodTint[0] ?? 1) - (moodTint[2] ?? 1));
  const pale = Math.max(0, 1 - (moodTint[1] ?? 1));
  return {
    scale: 1 + pulse,
    intensity: 1 + pulse,
    tint: [1 + warmth * 0.5 + pale * 0.65, 1 + warmth * 0.12 + pale * 0.85, 1 - warmth * 0.15 + pale],
  };
}
