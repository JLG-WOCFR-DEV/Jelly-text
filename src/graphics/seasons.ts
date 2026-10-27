import type { villageSeason } from "#sim/herbarium.ts";

export type Season = ReturnType<typeof villageSeason>;
/**
 * Plan 019, phase 2: what each season paints, without a new model. The island's meadows and beaches,
 * and the town's cotton-candy canopies; the town's baked light stays as it was.
 */
export const SEASON_PALETTE: Readonly<Record<Season, { grass: string; sand: string; canopy: string }>> = {
  strawberry: { grass: "#cfe8b0", sand: "#f8e6c9", canopy: "#f6b6cc" },
  lemon: { grass: "#c4df8e", sand: "#fbe7c0", canopy: "#bfe5c6" },
  praline: { grass: "#e2cc93", sand: "#f4dfc0", canopy: "#efae79" },
  frost: { grass: "#eef2f6", sand: "#f2eee9", canopy: "#f7f9fc" },
};
