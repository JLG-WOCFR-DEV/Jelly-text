import type { FloorKind } from "./types.ts";

/** The living room can host the water basin. Floors are combined decor, not exclusive worlds. */
export function hasSalon(floor: FloorKind): boolean {
  return floor === "salon" || floor === "salon-pool";
}
export function hasBasin(floor: FloorKind): boolean {
  return floor === "pool" || floor === "salon-pool";
}

/**
 * The basin is centred on the origin for physics, water and rendering. With the basin installed,
 * the room steps back instead, leaving the bowl just in front of the sofa: a hop from the seat lands in it.
 */
export const SALON_POOL_SHIFT_Z = -0.05;
export function salonShiftZ(floor: FloorKind): number {
  return floor === "salon-pool" ? SALON_POOL_SHIFT_Z : 0;
}

/** The candy-river diorama: cream banks, a flowing rose canal, a licorice bridge. */
export function hasCandy(floor: FloorKind): boolean {
  return floor === "candy";
}
/** The candy mini-town: an S river, two bridges, a fountain square and its houses. */
export function hasTown(floor: FloorKind): boolean {
  return floor === "town";
}

/** Adding a basin keeps the living room when there is one. */
export function floorWithBasin(floor: FloorKind): FloorKind {
  return hasSalon(floor) ? "salon-pool" : "pool";
}
