// Plan 019, phase 3, lot 8: what a garden plant is, as an item of the pockets (`plant:<species>:<colour>`).
// Kept apart from the garden's rules so names and prices need nothing else of the simulation.
import { FLOWER_DEFS } from "#content/index.ts";

export const FLOWERS = FLOWER_DEFS;
export const plantId = (species: string, colour: string): string => `plant:${species}:${colour}`;
/** The species and colour of a plant item, or null for anything else. */
export function plantOf(item: string): { species: string; colour: string } | null {
  const [kind, species, colour, ...rest] = item.split(":");
  return kind === "plant" &&
    !rest.length &&
    FLOWERS.species.some((s) => s.id === species) &&
    FLOWERS.colours.some((c) => c.id === colour)
    ? { species: species!, colour: colour! }
    : null;
}
export const PLANT_IDS: readonly string[] = FLOWERS.species.flatMap((s) =>
  FLOWERS.colours.map((c) => plantId(s.id, c.id)),
);
const colourOf = (id: string) => FLOWERS.colours.find((c) => c.id === id)!;
export function plantName(item: string): string | null {
  const p = plantOf(item);
  return p ? `${FLOWERS.species.find((s) => s.id === p.species)!.name} ${colourOf(p.colour).name}` : null;
}
export const plantSellPrice = (item: string): number => {
  const p = plantOf(item);
  return p ? colourOf(p.colour).sell : 0;
};
export const plantTint = (item: string): string => colourOf(plantOf(item)!.colour).tint;
