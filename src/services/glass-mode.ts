import type { QualityMode } from "./quality.ts";

/** The resolved render profile also controls the cost of chrome surfaces. */
export function glassMode(resolved: Exclude<QualityMode, "auto">): "lite" | undefined {
  return resolved === "eco" ? "lite" : undefined;
}
