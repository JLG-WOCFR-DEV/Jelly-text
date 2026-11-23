import { CRITTERS } from "#sim/critters.ts";
import type { Pickup } from "#sim/items.ts";
import type { VillageState } from "#sim/store.ts";
import { WATER_LEVEL } from "./island.ts";
import type { FishShadow } from "./shadows.ts";

// The find is on the street by the arrival point. The cast is from the north bank of the river's cross reach.
export const FIRST_FIND: Pickup = { id: "journey-sugar", item: "sugar", x: -.12, z: -.21 };
export const FIRST_BANK = { x: .21, z: -.105, reach: .072 };
const RIVER_FISH = CRITTERS.filter(fish => fish.kind === "fish" && fish.place === "river");
const FIRST_FISH = RIVER_FISH.find(fish => fish.rarity === 1 && !fish.months && !fish.hours) ?? RIVER_FISH[0]!;

/** A sheltered spot always has a specimen for Pistache, independent of the island's ordinary fish draws. */
export function journeyShadow(state: Pick<VillageState, "daily" | "museum">): FishShadow {
  const newToMuseum = (fish: typeof FIRST_FISH) => !state.museum.donated[fish.id];
  const fish = newToMuseum(FIRST_FISH) ? FIRST_FISH
    : RIVER_FISH.find(newToMuseum) ?? CRITTERS.find(fish => fish.kind === "fish" && newToMuseum(fish)) ?? FIRST_FISH;
  return { id: `journey-fish-${state.daily.fishing ?? 0}`, place: "river", x: FIRST_BANK.x, z: .10,
    y: WATER_LEVEL, reach: 0, size: fish.shadow ?? 2, catch: fish.id, phase: 0 };
}
