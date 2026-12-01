import { villageSeason } from "./herbarium.ts";
import { grantReward } from "./rewards.ts";
import type { VillageState } from "./store.ts";
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";

export const FROST_SITES = [
  {
    id: "bakery",
    name: "La fenêtre de la boulangerie",
    short: "boulangerie",
    pattern: "star",
    detail: "Six grandes branches, chacune avec deux petites pointes. Une étoile de sucre.",
    place: "Devant la boulangerie, au nord-ouest de la place.",
  },
  {
    id: "patisserie",
    name: "La fenêtre de la pâtisserie",
    short: "pâtisserie",
    pattern: "diamond",
    detail: "Quatre branches droites et un losange au centre. Ce cristal est différent.",
    place: "Devant la pâtisserie, près de la tour de l'horloge.",
  },
  {
    id: "tea",
    name: "La fenêtre du salon de thé",
    short: "salon de thé",
    pattern: "star",
    detail: "Six grandes branches avec deux petites pointes : la même étoile qu'à la boulangerie.",
    place: "Devant le salon de thé, au bord de la rivière.",
  },
] as const;
export type FrostSiteId = (typeof FROST_SITES)[number]["id"];
export type FrostPattern = (typeof FROST_SITES)[number]["pattern"];
export type FrostRitual = "cocoa" | "light";
export type FrostState = {
  version: 1;
  replay: boolean;
  observations: Partial<Record<FrostSiteId, string>>;
  matched: string | null;
  ritual: { day: string; kind: FrostRitual } | null;
  souvenir: string | null;
};
export const FROST_GIFT = "frostlantern";
export const initialFrost = (): FrostState => ({
  version: 1,
  replay: false,
  observations: {},
  matched: null,
  ritual: null,
  souvenir: null,
});
export const isFrostSite = (id: unknown): id is FrostSiteId => FROST_SITES.some((s) => s.id === id);
const validDay = (d: unknown): d is string =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d + "T12:00:00Z")) &&
  new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
export function validateFrost(raw: unknown): FrostState {
  if (raw === undefined) return initialFrost();
  if (!raw || typeof raw !== "object") throw Error("Promenade du givre invalide.");
  const f = raw as FrostState;
  if (
    f.version !== 1 ||
    typeof f.replay !== "boolean" ||
    !f.observations ||
    typeof f.observations !== "object" ||
    Array.isArray(f.observations) ||
    !Object.entries(f.observations).every(([id, d]) => isFrostSite(id) && validDay(d)) ||
    (f.matched !== null && (!validDay(f.matched) || !f.observations.bakery || !f.observations.tea)) ||
    (f.ritual !== null &&
      (!f.ritual || !validDay(f.ritual.day) || !["cocoa", "light"].includes(f.ritual.kind) || !f.matched)) ||
    (f.souvenir !== null && (!validDay(f.souvenir) || !f.ritual))
  )
    throw Error("Promenade du givre invalide.");
  return structuredClone({
    version: 1,
    replay: f.replay,
    observations: f.observations,
    matched: f.matched,
    ritual: f.ritual,
    souvenir: f.souvenir,
  });
}
export const frostWalkAvailable = (s: Pick<VillageState, "day" | "frost">): boolean =>
  villageSeason(s.day) === "frost" || s.frost.replay;
export function observeFrost(s: VillageState, id: FrostSiteId): boolean {
  if (!isFrostSite(id) || !frostWalkAvailable(s) || s.frost.observations[id]) return false;
  s.frost.replay = true;
  s.frost.observations[id] = s.day;
  return true;
}
export function matchFrost(s: VillageState, a: FrostSiteId, b: FrostSiteId): boolean {
  if (
    !frostWalkAvailable(s) ||
    !isFrostSite(a) ||
    !isFrostSite(b) ||
    a === b ||
    s.frost.matched ||
    !s.frost.observations[a] ||
    !s.frost.observations[b]
  )
    return false;
  if (FROST_SITES.find((s) => s.id === a)!.pattern !== FROST_SITES.find((s) => s.id === b)!.pattern) return false;
  s.frost.matched = s.day;
  return true;
}
export function frostRitual(s: VillageState, kind: FrostRitual): boolean {
  if (!frostWalkAvailable(s) || !s.frost.matched || s.frost.ritual || !["cocoa", "light"].includes(kind)) return false;
  s.frost.ritual = { day: s.day, kind };
  return true;
}
export function receiveFrostGift(s: VillageState): boolean {
  if (!frostWalkAvailable(s) || !s.frost.ritual || s.frost.souvenir) return false;
  grantReward(s, FROST_GIFT);
  s.frost.souvenir = s.day;
  return true;
}
export function frostHint(s: Pick<VillageState, "frost">): string {
  if (s.frost.matched)
    return "Caramel : « Les deux étoiles se répondent. Une lanterne et un cacao t'attendent au salon de thé, même quand je dors. »";
  const missing = FROST_SITES.find((p) => p.pattern === "star" && !s.frost.observations[p.id]);
  return missing
    ? `Caramel : « Cherche une étoile à six branches. ${missing.place} Les fenêtres se regardent sans rien prendre dans les poches. »`
    : "Caramel : « Compare la boulangerie et le salon de thé dans ton carnet. Six branches, deux petites pointes : c'est le même cristal. »";
}
export function frostFacade(id: FrostSiteId): { x: number; y: number; z: number } {
  const b = TOWN.buildings.find((b) => b.id === id)!;
  // town_signatures.py authors convex glazing and pastries in front of the wall.
  // Frost sits on their outer pane, not behind the opaque glazing.
  return { x: (b.x + b.w * 0.18) * K, y: (TOWN.base.top + 0.036) * K, z: (b.z + b.d / 2 + 0.025) * K };
}
export const FROST_APPROACHES = FROST_SITES.map((s) => {
  const b = TOWN.buildings.find((b) => b.id === s.id)!;
  return { id: s.id, x: (b.x - b.w * 0.3) * K, z: (b.z + b.d / 2 + 0.04) * K };
});
/** Shared geometry for both the 3D engraving and its readable notebook drawing. */
export function crystalLines(pattern: FrostPattern): number[][][] {
  const lines: number[][][] = [],
    branches = pattern === "star" ? 6 : 4;
  for (let i = 0; i < branches; i++) {
    const a = (i * 2 * Math.PI) / branches - Math.PI / 2,
      dx = Math.cos(a),
      dy = Math.sin(a);
    lines.push([
      [50, 50],
      [50 + dx * 39, 50 + dy * 39],
    ]);
    for (const side of [-1, 1])
      lines.push([
        [50 + dx * 25, 50 + dy * 25],
        [50 + dx * 19 - dy * side * 10, 50 + dy * 19 + dx * side * 10],
      ]);
  }
  if (pattern === "diamond")
    lines.push([
      [50, 36],
      [64, 50],
      [50, 64],
      [36, 50],
      [50, 36],
    ]);
  return lines;
}
