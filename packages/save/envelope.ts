import {initialVillage, validateVillage, type VillageState} from "#sim/store.ts";

/** The save file of plan 019: one versioned module per system, so each one migrates on its own. */
export const SAVE_FORMAT = "jelly-save";
export const SAVE_VERSION = 2;
/** The first save format, one localStorage key. Migrated once, then left untouched as a way back. */
export const LEGACY_VILLAGE_KEY = "jelly-village-v1";
/** Module versions this build reads and writes. A newer one is protected: never overwritten, never half-read. */
export const MODULE_VERSIONS = {village: 1, herbarium: 1, frost: 1, world: 1, museum: 2, orchard: 1, garden: 1, tools: 2, arrival: 1, journey: 1, ground: 1, stickers: 1, progress: 1, address: 1, home: 1, memories: 1, visitors: 1, summer: 1, landscape: 1} as const;
type ModuleId = keyof typeof MODULE_VERSIONS;

export type SaveModule = {version: number; data: unknown};
export type SaveEnvelope = {format: typeof SAVE_FORMAT; version: number; savedAt: string; modules: Record<string, SaveModule>};
export type LoadedSave = {
  state: VillageState;
  /** True when the stored save comes from a newer build: playing stays possible, writing would lose data. */
  protected: boolean;
  /** Modules this build does not know, kept verbatim so an older build never erases a newer system. */
  extra: Record<string, SaveModule>;
};

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

export function encodeSave(state: VillageState, savedAt: Date, extra: Readonly<Record<string, SaveModule>> = {}): string {
  const {version: _version, herbarium, frost, world, museum, orchard, garden, tools, arrival, journey, dropped, stickers, progress, address, home, memories, visitors, summer, landscape, ...village} = state;
  const modules: Record<string, SaveModule> = {...extra,
    village: {version: MODULE_VERSIONS.village, data: village},
    herbarium: {version: herbarium.version, data: herbarium},
    frost: {version: frost.version, data: frost},
    museum: {version: museum.version, data: museum},
    orchard: {version: orchard.version, data: orchard},
    garden: {version: garden.version, data: garden},
    tools: {version: tools.version, data: tools},
    ...(arrival ? {arrival: {version: MODULE_VERSIONS.arrival, data: arrival}} : {}),
    ...(journey ? {journey: {version: journey.version, data: journey}} : {}),
    ...(memories ? {memories:{version:1,data:memories}} : {}),
    ...(visitors ? {visitors:{version:1,data:visitors}} : {}),
    ...(summer ? {summer:{version:1,data:summer}} : {}),
    ...(landscape ? {landscape:{version:1,data:landscape}} : {}),
    ...(home ? {home:{version:home.version,data:home}} : {}),
    ...(address ? {address:{version:MODULE_VERSIONS.address,data:address}} : {}),
    ...(progress ? {progress:{version:MODULE_VERSIONS.progress,data:progress}} : {}),
    ...(stickers ? {stickers: {version: stickers.version, data: stickers}} : {}),
    ...(dropped?.length ? {ground: {version: MODULE_VERSIONS.ground, data: dropped}} : {}),
    ...(world ? {world: {version: world.version, data: world}} : {}),
  };
  return JSON.stringify({format: SAVE_FORMAT, version: SAVE_VERSION, savedAt: savedAt.toISOString(), modules} satisfies SaveEnvelope);
}

/** Throws on a damaged file; returns a protected load for a file written by a newer build. */
export function decodeSave(text: string, now: Date): LoadedSave {
  const raw: unknown = JSON.parse(text);
  if (!object(raw) || raw.format !== SAVE_FORMAT || !Number.isSafeInteger(raw.version) || !object(raw.modules)) throw new Error("Ce fichier n'est pas une sauvegarde du village.");
  if ((raw.version as number) > SAVE_VERSION) return {state: initialVillage(now), protected: true, extra: {}};
  const modules = raw.modules as Record<string, unknown>, known: Partial<Record<ModuleId, unknown>> = {}, extra: Record<string, SaveModule> = {};
  for (const [id, module] of Object.entries(modules)) {
    if (!object(module) || !Number.isSafeInteger(module.version) || !("data" in module)) throw new Error(`Module ${id} illisible.`);
    if (!(id in MODULE_VERSIONS)) { extra[id] = {version: module.version as number, data: module.data}; continue; }
    if ((module.version as number) > MODULE_VERSIONS[id as ModuleId]) return {state: initialVillage(now), protected: true, extra: {}};
    known[id as ModuleId] = module.data;
  }
  if (!object(known.village)) throw new Error("Module village absent.");
  return {state: validateVillage({...known.village, version: 1, herbarium: known.herbarium, frost: known.frost, world: known.world, museum: known.museum, orchard: known.orchard, garden: known.garden, tools: known.tools, arrival: known.arrival, journey: known.journey, memories: known.memories, visitors: known.visitors, summer: known.summer, landscape: known.landscape, home: known.home, address: known.address, progress: known.progress, stickers: known.stickers, dropped: known.ground}, now), protected: false, extra};
}

/** Reads the `jelly-village-v1` value exactly as the first format did, including its protection rules. */
export function decodeLegacy(text: string, now: Date): LoadedSave {
  const raw: unknown = JSON.parse(text);
  if (!object(raw)) throw new Error("Ancienne sauvegarde illisible.");
  const herbarium = raw.herbarium as {version?: unknown} | undefined, frost = raw.frost as {version?: unknown} | undefined;
  if (raw.version !== 1 || (herbarium !== undefined && herbarium?.version !== 1) || (frost !== undefined && frost?.version !== 1)) return {state: initialVillage(now), protected: true, extra: {}};
  return {state: validateVillage(raw, now), protected: false, extra: {}};
}
