// The game's content, as data. Edit the JSON files; `scripts/verify-content.ts` decodes and cross-checks them.
import type {Dialogue, Item, Recipes, Villager} from "./schema.ts";
import items from "./items.json" with {type: "json"};
import recipes from "./recipes.json" with {type: "json"};
import villagers from "./villagers.json" with {type: "json"};
import dialogue from "./dialogue.json" with {type: "json"};

export type {Dialogue, Item, Recipes, Villager};
export const ITEM_DEFS = items as readonly Item[];
export const RECIPE_DEFS = recipes as Recipes;
export const VILLAGER_DEFS = villagers as readonly Villager[];
export const DIALOGUE = dialogue as Dialogue;
