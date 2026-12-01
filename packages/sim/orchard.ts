// Plan 019, phase 3, lot 7: the island's trees bear fruit again three days after a shake, and its rocks give
// three strikes a day. The save keeps the day each tree was last shaken (`orchard` module); strikes are daily.
import { hash } from "./clock.ts";
import { putItem } from "./items.ts";
import { useTool } from "./tools.ts";
import type { VillageState } from "./store.ts";

export type OrchardState = { version: 1; shaken: Record<string, string> };
/** Days a shaken tree needs to bear fruit again. */
export const FRUIT_REGROW = 3;
/** Strikes a rock gives each day. */
export const ROCK_HITS = 3;
/** What the day's golden rock pays on its first strike, in pépites; each next strike pays one share more. */
export const GOLDEN_NUGGETS = 20;
export const initialOrchard = (): OrchardState => ({ version: 1, shaken: {} });

const validDay = (d: unknown): d is string =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
const treeId = (id: string) => /^tree-\d{1,3}-\d{1,3}$/.test(id);
export function validateOrchard(raw: unknown): OrchardState {
  if (raw === undefined) return initialOrchard();
  const o = raw as OrchardState;
  if (
    !o ||
    typeof o !== "object" ||
    o.version !== 1 ||
    !o.shaken ||
    typeof o.shaken !== "object" ||
    Array.isArray(o.shaken) ||
    Object.keys(o.shaken).length > 500 ||
    !Object.entries(o.shaken).every(([id, day]) => treeId(id) && validDay(day))
  )
    throw Error("Verger invalide.");
  return structuredClone({ version: 1, shaken: o.shaken });
}

const days = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
/** A tree bears fruit unless it was shaken less than three days ago; turning the clock back never regrows it early. */
export function bearsFruit(s: Pick<VillageState, "day" | "orchard">, tree: string): boolean {
  const last = s.orchard.shaken[tree];
  return !last || days(last, s.day) >= FRUIT_REGROW;
}
/** A shake brings a bearing tree's fruits down for today; long-regrown trees are forgotten. */
export function shakeFruitTree(s: VillageState, tree: string): boolean {
  if (!treeId(tree) || !bearsFruit(s, tree)) return false;
  for (const [id, day] of Object.entries(s.orchard.shaken))
    if (days(day, s.day) >= FRUIT_REGROW) delete s.orchard.shaken[id];
  s.orchard.shaken[tree] = s.day;
  return true;
}
/** Trees whose fruits lie on the ground today. */
export const shakenToday = (s: Pick<VillageState, "day" | "orchard">): string[] =>
  Object.keys(s.orchard.shaken).filter((id) => s.orchard.shaken[id] === s.day);

/** The day's golden rock among the island's rocks, by index. */
export const goldenRock = (day: string, count: number): number => (count ? hash(`${day}:golden-rock`) % count : -1);
export const rockHits = (s: Pick<VillageState, "daily">, rock: string): number => s.daily[`rock:${rock}`] ?? 0;
export type RockYield = { item: string } | { nuggets: number };
/** What a strike gives: pépites from the golden rock, else mostly gum shards and sugar, now and then a berlingot. */
export function rockYield(day: string, rock: string, hit: number, golden: boolean): RockYield {
  if (golden) return { nuggets: GOLDEN_NUGGETS * (hit + 1) };
  const roll = hash(`${day}:rock:${rock}:${hit}`) % 10;
  return { item: roll < 5 ? "gum-shard" : roll < 9 ? "sugar" : "berlingot" };
}
/** One strike of the shovel; with full pockets the rock keeps its strike. */
export function strikeRock(s: VillageState, rock: string, golden: boolean): RockYield | null {
  const hit = rockHits(s, rock);
  if (hit >= ROCK_HITS) return null;
  const got = rockYield(s.day, rock, hit, golden);
  if ("item" in got) {
    const bag = putItem(s.pockets, got.item);
    if (!bag) return null;
    s.pockets = bag;
    s.collection[got.item] ??= s.day;
  } else s.nuggets = Math.min(9999999, s.nuggets + got.nuggets);
  s.daily[`rock:${rock}`] = hit + 1;
  useTool(s, "shovel");
  return got;
}
