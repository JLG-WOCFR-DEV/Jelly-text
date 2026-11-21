// The game's content, as data. Edit the JSON files; `scripts/verify-content.ts` decodes and cross-checks them.
import type {Critter, Flowers, Item, Museum, Recipes, Villager} from "./schema.ts";
import items from "./items.json" with {type: "json"};
import recipes from "./recipes.json" with {type: "json"};
import villagers from "./villagers.json" with {type: "json"};
import critters from "./critters.json" with {type: "json"};
import museum from "./museum.json" with {type: "json"};
import flowers from "./flowers.json" with {type: "json"};

export type {Critter, Flowers, Item, Museum, Recipes, Villager};
export const ITEM_DEFS = items as readonly Item[];
export const RECIPE_DEFS = recipes as Recipes;
export const VILLAGER_CONTENT = villagers as readonly Villager[];
export const VILLAGER_DEFS = VILLAGER_CONTENT.map(({lines, ...resident}) => ({
  ...resident,
  dialogue: lines,
  lines: [
    ...lines.everyday, ...Object.values(lines.hour).flat(), ...Object.values(lines.season).flat(),
    ...Object.values(lines.weather).flat(), ...lines.friends,
  ],
}));
export const CRITTER_DEFS = critters as readonly Critter[];
export const MUSEUM_DEF = museum as Museum;
export const FLOWER_DEFS = flowers as unknown as Flowers;
