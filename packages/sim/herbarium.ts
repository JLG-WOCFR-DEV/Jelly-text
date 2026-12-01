import { hash } from "./clock.ts";
import { putItem } from "./items.ts";
import { grantReward } from "./rewards.ts";
import type { VillageState } from "./store.ts";

export const PRALINE_LEAVES = [
  {
    id: "river",
    name: "Feuille de la berge",
    place: "Sur la berge sèche, près du pont du nord.",
    detail: "Une nervure se courbe comme le bord gauche d'un bol.",
    ink: [
      [
        [28, 37],
        [29, 55],
        [34, 67],
        [50, 72],
      ],
    ],
  },
  {
    id: "tree",
    name: "Feuille de l'arbre",
    place: "Sous l'arbre au sud-ouest de la place.",
    detail: "Une boucle rejoint un bord arrondi. On dirait une petite anse.",
    ink: [
      [
        [50, 72],
        [65, 67],
        [71, 55],
        [72, 37],
        [28, 37],
      ],
      [
        [72, 42],
        [83, 42],
        [86, 48],
        [83, 57],
        [70, 58],
      ],
    ],
  },
  {
    id: "tea",
    name: "Feuille du salon",
    place: "Sur le chemin devant le salon de thé.",
    detail: "Deux traits montent comme de la vapeur. Un dernier trait forme une soucoupe.",
    ink: [
      [
        [39, 28],
        [36, 23],
        [40, 16],
      ],
      [
        [56, 28],
        [53, 22],
        [57, 15],
      ],
      [
        [25, 79],
        [75, 79],
      ],
    ],
  },
] as const;
export type PralineLeafId = (typeof PRALINE_LEAVES)[number]["id"];
export type TeaFlavor = "hazelnut" | "cocoa";
export type HerbariumState = {
  version: 1;
  started: boolean;
  observations: Partial<Record<PralineLeafId, string>>;
  gathered: PralineLeafId[];
  tea: { day: string; flavor: TeaFlavor } | null;
  souvenir: string | null;
};
export const LEAF_ITEM = "biscuit-leaf";
export const HERBARIUM_GIFT = "leafstamp";
export const initialHerbarium = (): HerbariumState => ({
  version: 1,
  started: false,
  observations: {},
  gathered: [],
  tea: null,
  souvenir: null,
});
export const isPralineLeafId = (id: unknown): id is PralineLeafId => PRALINE_LEAVES.some((leaf) => leaf.id === id);
const validDay = (day: unknown): day is string =>
  typeof day === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(`${day}T12:00:00Z`)) &&
  new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day;
export function validateHerbarium(raw: unknown): HerbariumState {
  if (raw === undefined) return initialHerbarium();
  if (!raw || typeof raw !== "object") throw Error("Herbier invalide.");
  const h = raw as HerbariumState;
  if (
    h.version !== 1 ||
    typeof h.started !== "boolean" ||
    !h.observations ||
    typeof h.observations !== "object" ||
    Array.isArray(h.observations) ||
    !Object.entries(h.observations).every(([id, day]) => isPralineLeafId(id) && validDay(day)) ||
    !Array.isArray(h.gathered) ||
    h.gathered.length > 3 ||
    new Set(h.gathered).size !== h.gathered.length ||
    !h.gathered.every((id) => isPralineLeafId(id) && !!h.observations[id]) ||
    (h.tea !== null &&
      (!h.tea ||
        !validDay(h.tea.day) ||
        !["hazelnut", "cocoa"].includes(h.tea.flavor) ||
        !PRALINE_LEAVES.every((l) => h.observations[l.id]))) ||
    (h.souvenir !== null && (!validDay(h.souvenir) || !h.tea)) ||
    (!h.started && Object.keys(h.observations).length)
  )
    throw Error("Herbier invalide.");
  return structuredClone({
    version: 1,
    started: h.started,
    observations: h.observations,
    gathered: h.gathered,
    tea: h.tea,
    souvenir: h.souvenir,
  });
}
/** Seasons follow the village day (05:00 boundary), never a second wall clock. */
export function villageSeason(day: string): "strawberry" | "lemon" | "praline" | "frost" {
  const month = Number(day.slice(5, 7));
  return month >= 3 && month <= 5
    ? "strawberry"
    : month >= 6 && month <= 8
      ? "lemon"
      : month >= 9 && month <= 11
        ? "praline"
        : "frost";
}
export const pralineWalkAvailable = (s: Pick<VillageState, "day" | "herbarium">): boolean =>
  villageSeason(s.day) === "praline" || s.herbarium.started;
export const herbariumComplete = (h: HerbariumState): boolean => PRALINE_LEAVES.every((l) => !!h.observations[l.id]);
export function observeLeaf(s: VillageState, id: PralineLeafId): boolean {
  if (!isPralineLeafId(id) || !pralineWalkAvailable(s) || s.herbarium.observations[id]) return false;
  s.herbarium.started = true;
  s.herbarium.observations[id] = s.day;
  return true;
}
/** Looking needs no pocket space. Picking a specimen is optional, once per leaf. */
export function gatherLeaf(s: VillageState, id: PralineLeafId): boolean {
  if (!isPralineLeafId(id) || !pralineWalkAvailable(s) || s.herbarium.gathered.includes(id)) return false;
  const bag = putItem(s.pockets, LEAF_ITEM);
  if (!bag) return false;
  observeLeaf(s, id);
  s.pockets = bag;
  s.herbarium.gathered.push(id);
  s.collection[LEAF_ITEM] ??= s.day;
  return true;
}
export function serveHerbariumTea(s: VillageState, flavor: TeaFlavor): boolean {
  if (!herbariumComplete(s.herbarium) || s.herbarium.tea || !["hazelnut", "cocoa"].includes(flavor)) return false;
  s.herbarium.tea = { day: s.day, flavor };
  return true;
}
export function receiveHerbariumGift(s: VillageState): boolean {
  if (!s.herbarium.tea || s.herbarium.souvenir) return false;
  grantReward(s, HERBARIUM_GIFT);
  s.herbarium.souvenir = s.day;
  return true;
}
export function herbariumHint(s: Pick<VillageState, "herbarium">): string {
  const missing = PRALINE_LEAVES.find((l) => !s.herbarium.observations[l.id]);
  return missing
    ? `Dragée : « Trois feuilles de biscuit cachent un même dessin. ${missing.place} Tu peux les observer sans les ramasser. »`
    : "Dragée : « Une anse, un bol, de la vapeur… Les nervures dessinent une tasse ! Retrouve ce signe au salon de thé. »";
}
export function leafComment(day: string, id: PralineLeafId): string {
  const ordinal = Math.floor(Date.parse(`${day}T12:00:00Z`) / 86400000);
  return [
    "Le biscuit sent la noisette grillée.",
    "Un peu de sucre brille sur le bord.",
    "Le vent a laissé une toute petite miette.",
  ][(ordinal + hash(id)) % 3]!;
}
