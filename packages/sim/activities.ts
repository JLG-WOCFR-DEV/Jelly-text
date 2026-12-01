import { hash } from "./clock.ts";
import type { VillageState } from "./store.ts";
import { putItem } from "./items.ts";
import { unassessed } from "./critters.ts";
import { useTool } from "./tools.ts";
export function shakeTree(s: VillageState, index: number): number {
  const key = `tree:${index}`;
  if (s.daily[key]) return 0;
  s.daily[key] = 1;
  return 1 + (hash(`${s.day}:${key}`) % 3);
}
/** A line in the water, cast at a shadow (#world/shadows.ts): the bite comes once, after a seeded wait. */
export type Fishing = { attempt: number; start: number; bite: number; shadow: string; item: string };
export function castLine(day: string, attempt: number, time: number, shadow: { id: string; catch: string }): Fishing {
  const seed = hash(`${day}:fishing:${attempt}`);
  return { attempt, start: time, bite: time + 1.5 + (seed % 2500) / 1000, shadow: shadow.id, item: shadow.catch };
}
/** A shadow already reeled in today. */
export const caughtShadow = (s: Pick<VillageState, "daily">, id: string): boolean => !!s.daily[`fish:${id}`];
export const fishingPhase = (fish: Fishing, time: number, lessReflex = false): "waiting" | "bite" | "escaped" =>
  time < fish.bite ? "waiting" : time <= fish.bite + (lessReflex ? 1 : 0.5) ? "bite" : "escaped";
function reward(s: VillageState, item: string): boolean {
  const bag = putItem(s.pockets, item);
  if (!bag) return false;
  s.pockets = bag;
  s.collection[item] ??= s.day;
  return true;
}
/** A strike in the bite window brings the catch in, and its shadow leaves for the day; a missed one stays to try again. */
export function reelIn(s: VillageState, fish: Fishing, time: number): boolean {
  const key = `fish-reward:${fish.attempt}`;
  if (
    s.daily[key] ||
    caughtShadow(s, fish.shadow) ||
    fishingPhase(fish, time, s.lessReflex) !== "bite" ||
    !reward(s, fish.item)
  )
    return false;
  s.daily[key] = 1;
  s.daily[`fish:${fish.shadow}`] = 1;
  useTool(s, "rod");
  return true;
}
/** A bug (#world/bugs.ts) already netted today. */
export const caughtBug = (s: Pick<VillageState, "daily">, id: string): boolean => !!s.daily[`bug:${id}`];
/** A swing of the net brings the bug in once; with full pockets it stays where it is. */
export function catchBug(s: VillageState, bug: { id: string; catch: string }): boolean {
  if (caughtBug(s, bug.id) || !reward(s, bug.catch)) return false;
  s.daily[`bug:${bug.id}`] = 1;
  useTool(s, "net");
  return true;
}
/** A fossil crack (#world/finds.ts) already dug today. */
export const dugFossil = (s: Pick<VillageState, "daily">, id: string): boolean => !!s.daily[`dig:${id}`];
/** The shovel brings a fossil up once, still to be assessed at the museum; with full pockets it stays buried. */
export function digFossil(s: VillageState, dig: { id: string; catch: string }): boolean {
  const bag = dugFossil(s, dig.id) ? null : putItem(s.pockets, unassessed(dig.catch));
  if (!bag) return false;
  s.pockets = bag;
  s.daily[`dig:${dig.id}`] = 1;
  useTool(s, "shovel");
  return true;
}
export function digTreasure(s: VillageState): boolean {
  if (s.daily.treasure || !reward(s, "treasure")) return false;
  s.daily.treasure = 1;
  useTool(s, "shovel");
  return true;
}
