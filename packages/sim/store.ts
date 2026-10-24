import { dayKey } from "./clock.ts";
import { VILLAGERS, type VillagerId } from "./residents.ts";
import {initialHerbarium,validateHerbarium,type HerbariumState} from "./herbarium.ts";
import {initialFrost,validateFrost,type FrostState} from "./frost.ts";

export const VILLAGE_KEY = "jelly-village-v1";
export type Pocket = { item: string; quantity: number };
export type VillageState = {
  version: 1; day: string; nuggets: number; pockets: Pocket[]; collection: Record<string, string>;
  pending: Pocket[];
  ambience?:number;
  friendship: Record<VillagerId, number>; requests: Record<string, number>; recipes: string[];
  mail: {day: string; text: string; read: boolean}[]; realTime: boolean;
  collected: string[]; daily: Record<string, number>; lessReflex: boolean;
  herbarium:HerbariumState;
  frost:FrostState;
};
export type VillageStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};
const validDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
const id = (value: unknown): value is string => typeof value === "string" && /^[a-z0-9:_-]{1,100}$/.test(value);
const integer = (value: unknown, max: number): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max;
export function initialVillage(now: Date): VillageState {
  return {version: 1, day: dayKey(now), nuggets: 0, pockets: [], pending: [], collection: {}, friendship: Object.fromEntries(VILLAGERS.map(v => [v.id, 0])) as Record<VillagerId, number>,
    requests: {}, recipes: ["bench","rod","net","shovel"], mail: [], realTime: true, collected: [], daily: {}, lessReflex: false,herbarium:initialHerbarium(),frost:initialFrost()};
}
export function validateVillage(raw: unknown, now: Date): VillageState {
  if (!raw || typeof raw !== "object") return initialVillage(now);
  const v = raw as VillageState;
  if(v.ambience!==undefined&&(!Number.isFinite(v.ambience)||v.ambience<0||v.ambience>.25))throw new Error("Volume invalide.");
  if (v.version !== 1 || !validDay(v.day) || !integer(v.nuggets, 9999999) || typeof v.realTime !== "boolean") throw new Error("Sauvegarde du village invalide.");
  if (!Array.isArray(v.pockets) || v.pockets.length > 20 || !v.pockets.every(p => p && id(p.item) && integer(p.quantity, 10) && p.quantity > 0)) throw new Error("Poches invalides.");
  if (!Array.isArray(v.pending??[]) || (v.pending??[]).length>200 || !(v.pending??[]).every(p=>p&&id(p.item)&&integer(p.quantity,10)&&p.quantity>0))throw new Error("Cadeaux en attente invalides.");
  const counts = (o: unknown, max: number): boolean => !!o && typeof o === "object" && !Array.isArray(o) && Object.entries(o).length <= 2000 && Object.entries(o).every(([k, n]) => id(k) && integer(n, max));
  if (!counts(v.friendship, 5) || !VILLAGERS.every(r => integer(v.friendship[r.id], 5)) || !counts(v.requests, 1000) || !counts(v.daily ?? {}, 9999999)) throw new Error("Progression invalide.");
  if (!v.collection || typeof v.collection !== "object" || Array.isArray(v.collection) || !Object.entries(v.collection).every(([k, d]) => id(k) && validDay(d))) throw new Error("Collection invalide.");
  if (![v.recipes, v.collected ?? []].every(a => Array.isArray(a) && a.length <= 2000 && a.every(id))) throw new Error("Liste invalide.");
  if (!Array.isArray(v.mail) || v.mail.length > 60 || !v.mail.every(m => m && validDay(m.day) && typeof m.text === "string" && m.text.length <= 800 && typeof m.read === "boolean")) throw new Error("Courrier invalide.");
  return structuredClone({version: 1, day: v.day, nuggets: v.nuggets, ambience:v.ambience, pockets: v.pockets, pending:v.pending??[], collection: v.collection, friendship: v.friendship,
    requests: v.requests, recipes: [...new Set([...v.recipes,"rod","net","shovel"])], mail: v.mail, realTime: v.realTime, collected: v.collected ?? [], daily: v.daily ?? {}, lessReflex: v.lessReflex === true,herbarium:validateHerbarium(v.herbarium),frost:validateFrost(v.frost)});
}
/** Browser services inject storage and time. No scene, DOM or renderer enters this owner. */
export class VillageStore {
  private state: VillageState;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private storage: VillageStorage | null;
  private now: () => Date;
  private delay: number;
  private protectedSave=false;
  available = true;
  constructor(storage: VillageStorage | null, now: () => Date, delay = 200) {
    this.storage = storage; this.now = now; this.delay = delay;
    let raw: unknown;
    try { const json = storage?.getItem(VILLAGE_KEY); if (json && json.length < 200000) raw = JSON.parse(json); } catch { this.available = false; }
    if(raw&&typeof raw==="object"){
      const saved=raw as Partial<VillageState>;
      this.protectedSave=saved.version!==1||(saved.herbarium!==undefined&&saved.herbarium?.version!==1)||(saved.frost!==undefined&&saved.frost?.version!==1);
    }
    try { this.state = validateVillage(raw, now()); } catch { this.state = initialVillage(now()); }
    if(this.protectedSave)this.available=false;
    this.rollover();
  }
  get snapshot(): VillageState { return structuredClone(this.state); }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  change(edit: (next: VillageState) => void): void {
    const next = this.snapshot; edit(next); this.state = validateVillage(next, this.now());
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.delay);
    this.listeners.forEach(fn => fn());
  }
  rollover(): boolean {
    const today = dayKey(this.now());
    // Turning the clock back must never erase today's work or duplicate rewards.
    if (today <= this.state.day) return false;
    this.change(s => { s.day = today; s.collected = []; s.daily = {}; s.requests = {}; });
    return true;
  }
  flush(): void {
    if (this.timer !== undefined) clearTimeout(this.timer); this.timer = undefined;
    try { if (!this.storage||this.protectedSave) throw new Error("Stockage bloqué"); this.storage.setItem(VILLAGE_KEY, JSON.stringify(this.state)); this.available = true; } catch { this.available = false; }
  }
  dispose(): void { this.flush(); this.listeners.clear(); }
}
