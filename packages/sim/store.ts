import { dayKey } from "./clock.ts";
import { VILLAGERS, type VillagerId } from "./residents.ts";
import {initialHerbarium,validateHerbarium,type HerbariumState} from "./herbarium.ts";
import {initialFrost,validateFrost,type FrostState} from "./frost.ts";
import {validateFurniture,type FurnitureState} from "./furniture.ts";
import {initialMuseum,validateMuseum,type MuseumState} from "./museum.ts";
import {initialOrchard,validateOrchard,type OrchardState} from "./orchard.ts";
import {initialGarden,validateGarden,type GardenState} from "./garden.ts";
import {initialTools,settleTools,validateTools,type ToolsState} from "./tools.ts";
import {validateArrival,type Arrival} from "./arrival.ts";
import {validateStickers,type StickersState} from "./stickers.ts";
import {validateMemories,type Memories} from "./memories.ts";
import {validateVisitors,type Visitors} from "./visitors.ts";
import {validateSummer,type SummerWalk} from "./summer-walk.ts";
import {validateLandscape,type Landscape} from "./landscaping.ts";
import {validateHome,type Home} from "./home.ts";
import {validateAddress,type Address} from "./address.ts";
import {validateProgress,type IslandProgress} from "./island-progress.ts";
import {validateJourney,type Journey} from "./journey.ts";
import {validateDropped,type Pickup as Dropped} from "./items.ts";

export type Pocket = { item: string; quantity: number };
export type VillageState = {
  version: 1; day: string; nuggets: number; pockets: Pocket[]; collection: Record<string, string>;
  pending: Pocket[];
  ambience?:number;
  music?:number;
  friendship: Record<VillagerId, number>; requests: Record<string, number>; recipes: string[];
  mail: {day: string; text: string; read: boolean}[]; realTime: boolean;
  collected: string[]; daily: Record<string, number>; lessReflex: boolean;
  herbarium:HerbariumState;
  frost:FrostState;
  /** The Bonbonthèque-museum's rooms (phase 3, lot 6). */
  museum:MuseumState;
  /** The island's fruit trees: the day each was last shaken (phase 3, lot 7). */
  orchard:OrchardState;
  /** The planted tiles of the island and the day the garden was last tended (phase 3, lot 8). */
  garden:GardenState;
  /** The wear of the tools in use (phase 3, lot 9). */
  tools:ToolsState;
  arrival?: Arrival;
  journey?: Journey;
  stickers?: StickersState;
  memories?:Memories;
  visitors?:Visitors;
  summer?:SummerWalk;
  landscape?:Landscape;
  home?:Home;
  address?:Address;
  progress?: IslandProgress;
  /** Objects put on the ground, waiting to be picked up again (plan 021); absent when there are none. */
  dropped?: Dropped[];
  /** Furniture on the island; absent until the village has adopted the draft's (plan 019, phase 2). */
  world?:FurnitureState;
};
const validDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
const id = (value: unknown): value is string => typeof value === "string" && /^[a-z0-9:_-]{1,100}$/.test(value);
const integer = (value: unknown, max: number): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max;
export function initialVillage(now: Date): VillageState {
  return {version: 1, day: dayKey(now), nuggets: 0, pockets: [], pending: [], collection: {}, friendship: Object.fromEntries(VILLAGERS.map(v => [v.id, 0])) as Record<VillagerId, number>,
    requests: {}, recipes: ["bench","rod","net","shovel","watering-can"], mail: [], realTime: true, collected: [], daily: {}, lessReflex: false,herbarium:initialHerbarium(),frost:initialFrost(),museum:initialMuseum(),orchard:initialOrchard(),garden:initialGarden(dayKey(now)),tools:initialTools()};
}
/** Old item ids that became creatures of the tables: the firefly is the sugar firefly since phase 3, lot 4. */
const RENAMED: Readonly<Record<string, string>> = {firefly: "sugar-firefly"};
const renamed = <T extends {item: string}>(p: T): T => ({...p, item: RENAMED[p.item] ?? p.item});
/** A renamed find keeps the earliest day it was first found under either name. */
function renamedCollection(collection: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, day] of Object.entries(collection)) { const id = RENAMED[k] ?? k; out[id] = out[id] && out[id]! < day ? out[id]! : day; }
  return out;
}
export function validateVillage(raw: unknown, now: Date): VillageState {
  if (!raw || typeof raw !== "object") return initialVillage(now);
  const v = raw as VillageState;
  if(v.music!==undefined&&(!Number.isFinite(v.music)||v.music<0||v.music>.25))throw new Error("Volume musical invalide.");
  if(v.ambience!==undefined&&(!Number.isFinite(v.ambience)||v.ambience<0||v.ambience>.25))throw new Error("Volume invalide.");
  if (v.version !== 1 || !validDay(v.day) || !integer(v.nuggets, 9999999) || typeof v.realTime !== "boolean") throw new Error("Sauvegarde du village invalide.");
  if (!Array.isArray(v.pockets) || v.pockets.length > 20 || !v.pockets.every(p => p && id(p.item) && integer(p.quantity, 10) && p.quantity > 0)) throw new Error("Poches invalides.");
  if (!Array.isArray(v.pending??[]) || (v.pending??[]).length>200 || !(v.pending??[]).every(p=>p&&id(p.item)&&integer(p.quantity,10)&&p.quantity>0))throw new Error("Cadeaux en attente invalides.");
  const counts = (o: unknown, max: number): boolean => !!o && typeof o === "object" && !Array.isArray(o) && Object.entries(o).length <= 2000 && Object.entries(o).every(([k, n]) => id(k) && integer(n, max));
  // A newcomer missing from an older save starts as a stranger, like in a fresh village.
  const friendship = {...Object.fromEntries(VILLAGERS.map(r => [r.id, 0])), ...(counts(v.friendship, 5) ? v.friendship : {})} as Record<VillagerId, number>;
  if (!counts(v.friendship, 5) || !VILLAGERS.every(r => integer(friendship[r.id], 5)) || !counts(v.requests, 1000) || !counts(v.daily ?? {}, 9999999)) throw new Error("Progression invalide.");
  if (!v.collection || typeof v.collection !== "object" || Array.isArray(v.collection) || !Object.entries(v.collection).every(([k, d]) => id(k) && validDay(d))) throw new Error("Collection invalide.");
  if (![v.recipes, v.collected ?? []].every(a => Array.isArray(a) && a.length <= 2000 && a.every(id))) throw new Error("Liste invalide.");
  if (!Array.isArray(v.mail) || v.mail.length > 60 || !v.mail.every(m => m && validDay(m.day) && typeof m.text === "string" && m.text.length <= 800 && typeof m.read === "boolean")) throw new Error("Courrier invalide.");
  const arrival = validateArrival(v.arrival);
  const memories=validateMemories(v.memories);
  const visitors=validateVisitors(v.visitors);
  const summer=validateSummer(v.summer);
  const landscape=validateLandscape(v.landscape);
  const home=validateHome(v.home);
  const address=validateAddress(v.address);
  const progress=validateProgress(v.progress);
  const stickers = validateStickers(v.stickers);
  const journey = validateJourney(v.journey);
  const dropped = validateDropped(v.dropped);
  return structuredClone({version: 1, day: v.day, nuggets: v.nuggets, ambience:v.ambience,music:v.music, pockets: v.pockets.map(renamed), pending:(v.pending??[]).map(renamed), collection: renamedCollection(v.collection), friendship,
    ...(arrival ? {arrival} : {}),
    ...(memories ? {memories} : {}),
    ...(visitors ? {visitors} : {}),
    ...(summer ? {summer} : {}),
    ...(landscape ? {landscape} : {}),
    ...(home ? {home} : {}),
    ...(address ? {address} : {}),
    ...(progress ? {progress} : {}),
    ...(stickers ? {stickers} : {}),
    ...(journey ? {journey} : {}),
    ...(dropped?.length ? {dropped} : {}),
    requests: v.requests, recipes: [...new Set([...v.recipes,"rod","net","shovel","watering-can"])], mail: v.mail, realTime: v.realTime, collected: v.collected ?? [], daily: v.daily ?? {}, lessReflex: v.lessReflex === true,herbarium:validateHerbarium(v.herbarium),frost:validateFrost(v.frost),museum:validateMuseum(v.museum),orchard:validateOrchard(v.orchard),garden:validateGarden(v.garden,v.day),tools:settleTools(validateTools(v.tools),v.pockets),...(v.world!==undefined?{world:validateFurniture(v.world)}:{})});
}
