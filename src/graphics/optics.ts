import { OPTICAL } from "../constants.ts";
import { resolvedQuality, type QualityMode, type RenderQuality } from "../services/quality.ts";

/** Live fringe is a tenth of the reference constant. Eco stays achromatic. */
export const DISPERSION_FRACTION = 0.1;

const CORE_DEPTH_START = 0.012;
const CORE_DEPTH_END = 0.05;
const CORE_DARKEN = 0.42;

export function jellyDispersion(
  quality: QualityMode,
  settings?: Pick<RenderQuality, "pixelBudget" | "causticSize">,
): number {
  return resolvedQuality(quality, settings) === "eco" ? 0 : OPTICAL.dispersion * DISPERSION_FRACTION;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Thin shells, including S strokes, keep the source tint. Thicker paths darken. */
export function coreGain(depth: number): number {
  if (!Number.isFinite(depth)) return 1;
  return 1 - CORE_DARKEN * smoothstep(CORE_DEPTH_START, CORE_DEPTH_END, depth);
}

export function coreAttenuation(
  rgb: readonly [number, number, number],
  depth: number,
): [number, number, number] {
  const gain = coreGain(depth);
  return [rgb[0] * gain, rgb[1] * gain, rgb[2] * gain];
}
