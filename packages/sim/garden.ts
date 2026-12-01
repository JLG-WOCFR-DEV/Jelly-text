// Plan 019, phase 3, lot 8: the confectioner's garden (N08). A plant is an item (`plant:<species>:<colour>`) put in
// a grass tile; it blooms two days later. Two blooming neighbours of a species, watered or rained on, may give a
// child next day, whose colour follows `flowers.json`. Days away are caught up one by one, each seeded by its date.
import { hash } from "./clock.ts";
import { FLOWERS, plantId, plantOf } from "./plants.ts";
import { countItem, putItem, takeItem } from "./items.ts";
import { useTool } from "./tools.ts";
import type { VillageState } from "./store.ts";

export { FLOWERS, PLANT_IDS, plantId, plantName, plantOf, plantSellPrice, plantTint } from "./plants.ts";
/** One planted tile: what grows, the day it blooms, the last day it was watered. */
export type Plot = { plant: string; blooms: string; watered?: string };
/** `day` is the last day the garden was tended up to; `plots` are keyed by island tile, `"i,j"`. */
export type GardenState = { version: 1; day: string; plots: Record<string, Plot> };
export type PlantStage = "sprout" | "bud" | "bloom";
export const WATERING_CAN = "watering-can";
/** Days from planting to bloom, and from birth to bloom for a child grown on its own. */
export const PLANT_DAYS = 2,
  CHILD_DAYS = 3;
/** Chance in a hundred that a watered pair gives a child on a given day. */
export const BREED_CHANCE = 60;
/** The garden stops spreading here; planting by hand stops here too. */
export const MAX_PLOTS = 300;
/** Days of absence the garden catches up; beyond that it resumes as if left that long ago. */
const MAX_CATCH_UP = 90;

export const initialGarden = (day: string): GardenState => ({ version: 1, day, plots: {} });
const validDay = (d: unknown): d is string =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
const tileKey = (key: string) => /^\d{1,3},\d{1,3}$/.test(key);
export function validateGarden(raw: unknown, day: string): GardenState {
  if (raw === undefined) return initialGarden(day);
  const g = raw as GardenState;
  if (
    !g ||
    typeof g !== "object" ||
    g.version !== 1 ||
    !validDay(g.day) ||
    !g.plots ||
    typeof g.plots !== "object" ||
    Array.isArray(g.plots) ||
    Object.keys(g.plots).length > MAX_PLOTS ||
    !Object.entries(g.plots).every(
      ([key, p]) =>
        tileKey(key) && p && plantOf(p.plant) && validDay(p.blooms) && (p.watered === undefined || validDay(p.watered)),
    )
  )
    throw Error("Jardin invalide.");
  return structuredClone({
    version: 1,
    day: g.day,
    plots: Object.fromEntries(
      Object.entries(g.plots).map(([key, p]) => [
        key,
        { plant: p.plant, blooms: p.blooms, ...(p.watered ? { watered: p.watered } : {}) },
      ]),
    ),
  });
}

const addDays = (day: string, n: number): string =>
  new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
export function stageOf(plot: Pick<Plot, "blooms">, day: string): PlantStage {
  const left = daysBetween(day, plot.blooms);
  return left <= 0 ? "bloom" : left === 1 ? "bud" : "sprout";
}
export const plotKey = (i: number, j: number): string => `${i},${j}`;
/** The eight tiles around one, in a fixed order. */
export function neighbours(key: string): string[] {
  const [i, j] = key.split(",").map(Number) as [number, number],
    out: string[] = [];
  for (let dj = -1; dj <= 1; dj++)
    for (let di = -1; di <= 1; di++) if ((di || dj) && i + di >= 0 && j + dj >= 0) out.push(plotKey(i + di, j + dj));
  return out;
}

/** Puts a plant from the pockets into a free tile; `free` says whether the island lets anything grow there. */
export function plant(s: VillageState, key: string, item: string, free: boolean): boolean {
  if (
    !free ||
    !tileKey(key) ||
    !plantOf(item) ||
    s.garden.plots[key] ||
    Object.keys(s.garden.plots).length >= MAX_PLOTS
  )
    return false;
  const bag = takeItem(s.pockets, item);
  if (!bag) return false;
  s.pockets = bag;
  s.garden.plots[key] = { plant: item, blooms: addDays(s.day, PLANT_DAYS) };
  return true;
}
/** The shovel takes a plant back into the pockets, whatever its age; full pockets leave it in the ground. */
export function uproot(s: VillageState, key: string): boolean {
  const plot = s.garden.plots[key];
  if (!plot) return false;
  const bag = putItem(s.pockets, plot.plant);
  if (!bag) return false;
  s.pockets = bag;
  delete s.garden.plots[key];
  s.collection[plot.plant] ??= s.day;
  useTool(s, "shovel");
  return true;
}
export const wateredToday = (s: Pick<VillageState, "day" | "garden">, key: string): boolean =>
  s.garden.plots[key]?.watered === s.day;
/** One watering a day per plant, with the watering can in the pockets. */
export function water(s: VillageState, key: string): boolean {
  const plot = s.garden.plots[key];
  if (!plot || plot.watered === s.day || !countItem(s, WATERING_CAN)) return false;
  plot.watered = s.day;
  useTool(s, WATERING_CAN);
  return true;
}

/** The colour two parents give for a roll of 0 to 99: the cross of the table, else one of theirs. */
export function crossColour(a: string, b: string, roll: number): string {
  const cross = FLOWERS.crosses.find(
    (c) => (c.parents[0] === a && c.parents[1] === b) || (c.parents[0] === b && c.parents[1] === a),
  );
  return cross && roll < cross.chance ? cross.child : roll % 2 ? a : b;
}
/** The children born overnight after `day`: each wet blooming plant pairs once with a blooming neighbour of its species. */
function breed(
  garden: GardenState,
  day: string,
  free: (key: string) => boolean,
  rained: boolean,
): Record<string, Plot> {
  const born: Record<string, Plot> = {},
    used = new Set<string>(),
    keys = Object.keys(garden.plots).sort();
  const blooming = (key: string) => {
    const p = garden.plots[key];
    return !!p && stageOf(p, day) === "bloom";
  };
  let count = keys.length;
  for (const key of keys) {
    const a = garden.plots[key]!;
    if (used.has(key) || !blooming(key) || !(rained || a.watered === day)) continue;
    const species = plantOf(a.plant)!.species;
    const partners = neighbours(key).filter(
      (k) => !used.has(k) && blooming(k) && plantOf(garden.plots[k]!.plant)!.species === species,
    );
    if (!partners.length) continue;
    used.add(key);
    if (hash(`${day}:breed:${key}`) % 100 >= BREED_CHANCE) continue;
    const partner = partners[hash(`${day}:pair:${key}`) % partners.length]!;
    const spots = [...new Set([...neighbours(key), ...neighbours(partner)])].filter(
      (k) => !garden.plots[k] && !born[k] && free(k),
    );
    if (!spots.length || count >= MAX_PLOTS) continue;
    used.add(partner);
    count++;
    const colour = crossColour(
      plantOf(a.plant)!.colour,
      plantOf(garden.plots[partner]!.plant)!.colour,
      hash(`${day}:colour:${key}`) % 100,
    );
    born[spots[hash(`${day}:spot:${key}`) % spots.length]!] = {
      plant: plantId(species, colour),
      blooms: addDays(day, 1 + CHILD_DAYS),
    };
  }
  return born;
}
/**
 * Brings the garden up to today, one night at a time: plants bloom by their date, pairs give children, and what has
 * bloomed enters the Bonbonthèque. `free` is the island's say on a tile; `rained` tells the days it rained.
 * Returns the tiles of the children born since the last visit.
 */
export function tendGarden(
  s: VillageState,
  free: (key: string) => boolean,
  rained: (day: string) => boolean,
): string[] {
  const garden = s.garden,
    births: string[] = [];
  if (garden.day > s.day) {
    garden.day = s.day;
    return births;
  }
  // A very long absence resumes from ninety days back: the garden cannot have spread for ever unwatched.
  if (daysBetween(garden.day, s.day) > MAX_CATCH_UP) garden.day = addDays(s.day, -MAX_CATCH_UP);
  while (garden.day < s.day) {
    const born = breed(garden, garden.day, free, rained(garden.day));
    Object.assign(garden.plots, born);
    births.push(...Object.keys(born));
    garden.day = addDays(garden.day, 1);
  }
  for (const plot of Object.values(garden.plots)) if (plot.blooms <= s.day) s.collection[plot.plant] ??= plot.blooms;
  return births;
}

/** The plants the shop sells today: three of the base colours, changing each morning. */
export function plantStock(day: string): string[] {
  const base = FLOWERS.species.flatMap((s) =>
    FLOWERS.colours.filter((c) => c.buy !== undefined).map((c) => plantId(s.id, c.id)),
  );
  return base.sort((a, b) => hash(`${day}:plant:${a}`) - hash(`${day}:plant:${b}`)).slice(0, 3);
}
export const plantPrice = (item: string): number => {
  const p = plantOf(item);
  return p ? (FLOWERS.colours.find((c) => c.id === p.colour)!.buy ?? 0) : 0;
};
export function buyPlant(s: VillageState, item: string): boolean {
  const price = plantPrice(item);
  if (!price || !plantStock(s.day).includes(item) || s.nuggets < price) return false;
  const bag = putItem(s.pockets, item);
  if (!bag) return false;
  s.pockets = bag;
  s.nuggets -= price;
  s.collection[item] ??= s.day;
  return true;
}
