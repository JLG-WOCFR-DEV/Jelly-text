// Plan 019, phase 3: syrup fish, sugar bugs, nougat fossils and shells, as data (`critters.json`).
// Which species shows depends on the month, the village hour and the place; every draw is seeded.
import { CRITTER_DEFS, type Critter } from "#content/index.ts";
import { hash } from "./clock.ts";

export const CRITTERS = CRITTER_DEFS;
export type { Critter };
export type CritterKind = Critter["kind"];
export type CritterPlace = Critter["place"];
/** The places each kind keeps to. Bugs on flowers and rocks wait for the garden and the rocks (lots 7 and 8). */
export const KIND_PLACES: Readonly<Record<CritterKind, readonly CritterPlace[]>> = {
  fish: ["river", "mouth", "sea"],
  bug: ["meadow", "tree", "water", "beach", "plateau", "town"],
  fossil: ["ground"],
  shell: ["beach"],
};
/** Draw weight by rarity: a rarity-5 species is thirty times scarcer than a common one. */
const WEIGHT = [0, 60, 30, 14, 6, 2] as const;
export const critterWeight = (c: Pick<Critter, "rarity">): number => WEIGHT[c.rarity as 1 | 2 | 3 | 4 | 5];
export const critter = (id: string): Critter | undefined => CRITTERS.find((c) => c.id === id);
/** A dug fossil stays unknown in the pockets until the museum assesses it (lot 6): `unassessed:<species>`. */
export const unassessed = (fossil: string): string => `unassessed:${fossil}`;
/** The species under an unassessed fossil, or null for any other item. */
export const unassessedFossil = (item: string): string | null => {
  const id = item.startsWith("unassessed:") ? item.slice(11) : "";
  return critter(id)?.kind === "fossil" ? id : null;
};
export const UNASSESSED_NAME = "Fossile à expertiser";

/** The village day's month (the day starts at 05:00, like seasons). */
export const monthOf = (day: string): number => Number(day.slice(5, 7));
export const inMonth = (c: Pick<Critter, "months">, month: number): boolean => !c.months || c.months.includes(month);
export const inHour = (c: Pick<Critter, "hours">, hour: number): boolean =>
  !c.hours || c.hours.some(([from, to]) => (from < to ? hour >= from && hour < to : hour >= from || hour < to));
/** Species of a kind out at this place, this day and hour, in content order. */
export function present(kind: CritterKind, place: CritterPlace, day: string, hour: number): Critter[] {
  const month = monthOf(day);
  return CRITTERS.filter((c) => c.kind === kind && c.place === place && inMonth(c, month) && inHour(c, hour));
}
/** One weighted draw from what is out; the same day, hour, place and key always give the same species. */
export function drawCritter(
  kind: CritterKind,
  place: CritterPlace,
  day: string,
  hour: number,
  key: string,
): Critter | null {
  const pool = present(kind, place, day, hour);
  if (!pool.length) return null;
  let roll =
    hash(`${day}:${kind}:${place}:${Math.floor(hour)}:${key}`) % pool.reduce((sum, c) => sum + critterWeight(c), 0);
  for (const c of pool) {
    roll -= critterWeight(c);
    if (roll < 0) return c;
  }
  return pool.at(-1)!;
}
/** The day's buried fossils: distinct species, weighted by rarity, the same for the whole day. */
export function buriedFossils(day: string, count = 4): Critter[] {
  const out: Critter[] = [];
  for (let attempt = 0; out.length < count && attempt < 64; attempt++) {
    const fossil = drawCritter("fossil", "ground", day, 12, `buried:${attempt}`);
    if (fossil && !out.includes(fossil)) out.push(fossil);
  }
  return out;
}
