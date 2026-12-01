// Plan 019, phase 3, lot 6: the Bonbonthèque-museum. Fish, bugs and fossils are given to its keeper (`museum.json`),
// one specimen per species and one room per family. A dug fossil is assessed there before it can be given.
import { MUSEUM_DEF } from "#content/index.ts";
import { CRITTERS, critter, unassessedFossil, type Critter } from "./critters.ts";
import { putItem, takeItem } from "./items.ts";
import type { Pocket, VillageState } from "./store.ts";

export type MuseumKind = "fish" | "bug" | "fossil";
/** Each exhibited species and the day it was given. */
export type MuseumState = { version: 1; donated: Record<string, string> };
export const MUSEUM = MUSEUM_DEF;
export const MUSEUM_ROOMS = MUSEUM_DEF.rooms;
export const initialMuseum = (): MuseumState => ({ version: 1, donated: {} });
const exhibitKind = (c: Critter | undefined): MuseumKind | null =>
  c && MUSEUM_ROOMS.some((r) => r.kind === c.kind) ? (c.kind as MuseumKind) : null;
/** The room a species belongs to, or null for a shell, an item or an unassessed fossil. */
export const exhibitOf = (item: string): MuseumKind | null => exhibitKind(critter(item));
/** Every species a room can hold, in content order. */
export const roomSpecies = (kind: MuseumKind): readonly Critter[] => CRITTERS.filter((c) => c.kind === kind);
export const exhibited = (s: Pick<VillageState, "museum">, kind: MuseumKind): number =>
  roomSpecies(kind).filter((c) => s.museum.donated[c.id]).length;
export const roomComplete = (s: Pick<VillageState, "museum">, kind: MuseumKind): boolean =>
  exhibited(s, kind) === roomSpecies(kind).length;

const validDay = (d: unknown): d is string =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
export function validateMuseum(raw: unknown): MuseumState {
  if (raw === undefined) return initialMuseum();
  const m = raw as MuseumState;
  if (
    !m ||
    typeof m !== "object" ||
    m.version !== 1 ||
    !m.donated ||
    typeof m.donated !== "object" ||
    Array.isArray(m.donated) ||
    !Object.entries(m.donated).every(([id, day]) => exhibitOf(id) && validDay(day))
  )
    throw Error("Bonbonthèque-musée invalide.");
  return structuredClone({ version: 1, donated: m.donated });
}

/** The species in the pockets the museum still lacks, one entry per species, in pockets order. */
export function donatable(s: Pick<VillageState, "pockets" | "museum">): string[] {
  return [...new Set(s.pockets.map((p) => p.item))].filter((item) => exhibitOf(item) && !s.museum.donated[item]);
}
/** One specimen leaves the pockets for its room; a species is given once. */
export function donate(s: VillageState, item: string): boolean {
  if (!exhibitOf(item) || s.museum.donated[item]) return false;
  const bag = takeItem(s.pockets, item);
  if (!bag) return false;
  s.pockets = bag;
  s.museum.donated[item] = s.day;
  s.collection[item] ??= s.day;
  return true;
}
/** Every unassessed fossil in the pockets gets its name, in pockets order; they enter the Bonbonthèque today. */
export function assessFossils(s: VillageState): string[] {
  const named: string[] = [];
  let bag: Pocket[] = [];
  for (const p of s.pockets) {
    const fossil = unassessedFossil(p.item);
    if (fossil) {
      for (let n = 0; n < p.quantity; n++) named.push(fossil);
      s.collection[fossil] ??= s.day;
    }
    // Two stacks of the same species merge; there are never more stacks than before.
    bag = putItem(bag, fossil ?? p.item, p.quantity, 200)!;
  }
  s.pockets = bag;
  return named;
}
const fill = (line: string, name: string) => line.replace("{name}", name);
/** What the keeper says once a species is given: thanks, or the room is now complete. */
export function donationLine(s: Pick<VillageState, "museum">, item: string): string {
  const kind = exhibitOf(item)!,
    name = critter(item)!.name;
  return roomComplete(s, kind) ? MUSEUM.complete[kind] : fill(MUSEUM.thanks[kind], name);
}
export function assessmentLine(names: readonly string[]): string {
  const unique = [...new Set(names)].map((id) => critter(id)!.name);
  return unique.length === 1
    ? fill(MUSEUM.assessed, unique[0]!)
    : MUSEUM.assessedMany.replace("{names}", new Intl.ListFormat("fr", { type: "conjunction" }).format(unique));
}
