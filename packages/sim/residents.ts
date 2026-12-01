import { VILLAGER_DEFS } from "#content/index.ts";
import type { FlavorName } from "../../src/flavors.ts";
import type { MascotShape } from "../../src/sdf/mascot-shapes.ts";
/** The code addresses residents by these ids; `villagers.json` must list exactly them, in this order (verify-content). */
export const VILLAGER_IDS = [
  "guimauve",
  "reglisse",
  "praline",
  "berlingot",
  "caramel",
  "dragee",
  "nougat",
  "pastille",
  "calisson",
  "chouquette",
] as const;
export type VillagerId = (typeof VILLAGER_IDS)[number];
export type Resident = Readonly<{
  id: VillagerId;
  name: string;
  shape: MascotShape;
  flavor: FlavorName;
  house: string;
  personality: string;
  likes: string;
  lines: readonly string[];
}>;
export const VILLAGERS = VILLAGER_DEFS as readonly Resident[];
export const isVillagerId = (id: unknown): id is VillagerId => VILLAGERS.some((v) => v.id === id);
