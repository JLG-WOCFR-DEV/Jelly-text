import { RECIPES } from "../../src/app/registry.ts";
import type { RecipeId } from "../../src/app/types.ts";
import { DEFAULT_FLAVOR, FLAVOR_ORDER, type FlavorName } from "../../src/flavors.ts";
import { DEFAULT_MASCOT_SHAPE, isMascotShape, type MascotShape } from "../../src/sdf/mascot-shapes.ts";

export const ARRIVAL_NAME_LIMIT = 24;
export type Arrival = { player: string; island: string; shape: MascotShape; flavor: FlavorName; coating: RecipeId };
export const ARRIVAL_DEFAULTS = {
  player: "", island: "Île Praline", shape: DEFAULT_MASCOT_SHAPE, flavor: DEFAULT_FLAVOR, coating: "jelly",
} satisfies Arrival;

export function arrivalName(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const name = value.trim().normalize("NFC");
  if (name.length && name.length <= ARRIVAL_NAME_LIMIT && !/\p{Cc}/u.test(name)) return name;
}

export function validateArrival(value: unknown): Arrival | undefined {
  if (!value || typeof value !== "object") return;
  const { player, island, shape, flavor, coating } = value as Record<string, unknown>;
  const playerName = arrivalName(player), islandName = arrivalName(island);
  const knownFlavor = FLAVOR_ORDER.find(id => id === flavor);
  const knownCoating = RECIPES.find(recipe => recipe.id === coating);
  if (playerName && islandName && isMascotShape(shape) && knownFlavor && knownCoating) {
    return { player: playerName, island: islandName, shape, flavor: knownFlavor, coating: knownCoating.id };
  }
}
