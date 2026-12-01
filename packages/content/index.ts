// The game's content, as data. Edit the JSON files; `scripts/verify-content.ts` decodes and cross-checks them.
import type { Critter, Dialogue, Flowers, Item, Museum, Recipes, Villager } from "./schema.ts";
import items from "./items.json" with { type: "json" };
import recipes from "./recipes.json" with { type: "json" };
import villagers from "./villagers.json" with { type: "json" };
import dialogue from "./dialogue.json" with { type: "json" };
import critters from "./critters.json" with { type: "json" };
import museum from "./museum.json" with { type: "json" };
import flowers from "./flowers.json" with { type: "json" };

export type { Critter, Dialogue, Flowers, Item, Museum, Recipes, Villager };
export const ITEM_DEFS = items as readonly Item[];
export const RECIPE_DEFS = recipes as Recipes;
export const VILLAGER_DEFS = villagers as readonly Villager[];
export const DIALOGUE = dialogue as Dialogue;
export const CRITTER_DEFS = critters as readonly Critter[];
export const MUSEUM_DEF = museum as Museum;
export const FLOWER_DEFS = flowers as unknown as Flowers;
