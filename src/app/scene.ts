import { WAVE_MODES } from "../physics/wave-machine.ts";
import { DEFAULT_FLAVOR, FLAVOR_ORDER } from "../flavors.ts";
import type { FlavorName } from "../flavors.ts";
import { glyphAdvance, normalizeChar } from "../sdf/glyphs.ts";
import { DEFAULT_GEOMETRY, DEFAULT_MATERIAL, LIGHT_PRESETS, PARAMETERS, RECIPES } from "./registry.ts";
import { MAX_EATEN, type EatenLetter, type Graft, type GraftSeat, type GeometryParameters, type MaterialParameters, type RecipeId, type SceneDocument, type FloorKind, type SceneObject, type Vec3 } from "./types.ts";
import { DEFAULT_MASCOT_SHAPE, MASCOT_SHAPES, isMascotShape } from "../sdf/mascot-shapes.ts";
import { TOWN, TOWN_SCALE } from "../physics/town-layout.ts";
import { CANDY } from "../physics/candy-layout.ts";
import { VILLAGERS, isVillagerId } from "#sim/residents.ts";
import {isDecorItem,decorSpec,type DecorItemId} from "#sim/catalogue.ts";
import type { Arrival } from "#sim/arrival.ts";

export const MAX_SCENE_OBJECTS = 128;
export const MAX_TEXT_LENGTH = 4096;
export const MAX_SCENE_BYTES = 2_000_000;

export function clone<T>(value: T): T { return structuredClone(value); }

/** Protect subscribers from changing state without a command. */
export function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const nested of Object.values(value)) freeze(nested);
    Object.freeze(value);
  }
  return value;
}

export function createDefaultDocument(): SceneDocument {
  return {
    format: "jelly-text", version: 1, name: "Sans titre", text: "", nextObjectId: 1, cursorX: 0.05,
    engine: "hybrid", quality: "auto", fusionMode: "contact",
    defaults: { flavor: DEFAULT_FLAVOR, recipeId: "jelly", geometry: { ...DEFAULT_GEOMETRY }, parameters: { ...DEFAULT_MATERIAL } },
    objects: [{ id: "initial-blob", char: "blob", flavor: DEFAULT_FLAVOR, recipeId: "jelly", position: [-0.046, 0.18, 0], geometry: { ...DEFAULT_GEOMETRY }, parameters: { ...DEFAULT_MATERIAL } }],
    light: { ...LIGHT_PRESETS.soft }, floor: "salon",
    camera: { position: [.42, .32, .75], target: [.04, .055, -.09] }, labProfile: "light",
  };
}

/** Decors a link may open on (`?decor=`); the demo starts in the mini-town. */
export const WELCOME_FLOORS = ["town", "candy", "salon", "salon-pool", "pool", "wood", "ceramic", "plain"] as const satisfies readonly FloorKind[];

/** Live first launch: the default character plus JELLY, in the mini-town at night unless a decor is asked for. */
export function createWelcomeDocument(floor: FloorKind = "town"): SceneDocument {
  const document = createDefaultDocument();
  document.name = "JELLY";
  document.objects[0]!.mascot = true;
  document.objects[0]!.mascotShape = DEFAULT_MASCOT_SHAPE;
  appendText(document, "JELLY");
  document.floor = floor;
  if (floor === "town") {
    document.light.hour = 23;
    // JELLY stands in an arc on the fountain square, facing the camera; the ghost waits in front on the street.
    const k = TOWN_SCALE, { fountain } = TOWN, ground = TOWN.base.top * k;
    document.objects[0]!.position = [-.1 * k, ground + .05, -.075 * k];
    document.objects.slice(1).forEach((object, i) => {
      const angle = (115 - i * 20) * Math.PI / 180;
      object.position = [(fountain.x + Math.cos(angle) * .145) * k, ground + .05, (fountain.z + Math.sin(angle) * .145) * k];
    });
    const target: Vec3 = [-.17 * k, ground + .02, -.15 * k];
    document.camera = { position: [target[0] + .68, target[1] + .74, target[2] + 1.1], target };
  } else if (floor === "candy") {
    document.objects[0]!.position = [.20, CANDY.base.top + .05, -.18];
    document.objects.slice(1).forEach((object, i) => { object.position = [-.365 + i * .053, CANDY.base.top + .05, .22]; });
    document.camera = { position: [.42, .46, .78], target: [0, .055, 0] };
  } else if (floor === "pool" || floor === "salon-pool") {
    for (const object of document.objects) object.position[2] = .30;
    document.objects[0]!.position[2] = .40;
  }
  return document;
}

export function parseText(raw: unknown): { text: string; unsupported: string[] } {
  if (typeof raw !== "string" || raw.length > MAX_TEXT_LENGTH) throw new Error(`Le texte doit contenir au maximum ${MAX_TEXT_LENGTH} caractères.`);
  const unsupported: string[] = [];
  let text = "";
  for (const char of raw.normalize("NFC")) {
    const normalized = normalizeChar(char);
    if (normalized === null) unsupported.push(char);
    else text += normalized;
  }
  return { text, unsupported: [...new Set(unsupported)] };
}

/** Authored residents remain in the composition; runtime presence is a separate projection. */
export function createVillageDocument(): SceneDocument {
  const doc = createWelcomeDocument(); doc.name = "Mon village bonbon"; doc.fusionMode = "off";
  doc.objects[0]!.flavor = "blueberry";
  const lodged = VILLAGERS.filter(v => v.house === "hall");
  for (const resident of VILLAGERS) {
    const house = TOWN.buildings.find(b => b.id === resident.house)!;
    const gate = TOWN.fences.find(f => f.house === resident.house);
    // Newcomers lodged at the town hall wait side by side at its door, clear of the mailbox.
    const x = resident.house === "hall" ? house.x - .03 + lodged.indexOf(resident) * .07 : gate?.gateX ?? house.x;
    doc.objects.push({...clone(doc.objects[0]!), id: `villager-${resident.id}`, companionId: `village-${resident.id}`, villager: resident.id,
      mascotShape: resident.shape, flavor: resident.flavor,
      position: [x * TOWN_SCALE, TOWN.base.top * TOWN_SCALE + .045, (house.z + house.d / 2 + .036) * TOWN_SCALE]});
  }
  const hall=TOWN.buildings.find(b=>b.id==="hall")!;
  doc.objects.push({...clone(doc.objects[0]!),id:"village-mailbox",mascot:undefined,mascotShape:undefined,companionId:undefined,prop:"post",geometry:{...doc.objects[0]!.geometry,size:.55},position:[(hall.x-.12)*TOWN_SCALE,TOWN.base.top*TOWN_SCALE+.033,(hall.z+hall.d/2+.08)*TOWN_SCALE]});
  return doc;
}

/** A village saved before newcomers arrived gains them at their doorstep; everything else is kept. */
export function withAllResidents(doc: SceneDocument): SceneDocument {
  if (doc.floor !== "town" || !doc.objects.some(o => o.villager)) return doc;
  const missing = createVillageDocument().objects.filter(o => o.villager && !doc.objects.some(p => p.villager === o.villager || p.id === o.id));
  return missing.length ? {...doc, objects: [...doc.objects, ...missing]} : doc;
}

/** A village save owns the avatar. Letters already edited in the Studio keep their arrangement. */
export function withVillageArrival(document: SceneDocument, arrival?: Arrival): SceneDocument {
  if (!arrival || document.floor !== "town") return document;
  const doc = clone(document);
  doc.name = arrival.island;
  const player = doc.objects.find(object => object.mascot && !object.villager);
  if (player) {
    player.mascotShape = arrival.shape;
    player.flavor = arrival.flavor;
    const recipe = RECIPES.find(candidate => candidate.id === arrival.coating)!;
    player.recipeId = recipe.id;
    player.parameters = { ...recipe.parameters };
  }
  // Reuse the welcome arc around the fountain for the island's name.
  if (doc.text === "JELLY" && doc.objects.filter(object => object.char !== "blob").map(object => object.char).join("") === "JELLY") {
    const text = parseText(arrival.island.normalize("NFD").replace(/\p{M}/gu, "")).text.trim();
    if (text) {
      doc.objects = doc.objects.filter(object => object.char === "blob");
      doc.cursorX = 0;
      doc.text = "";
      const ids = appendText(doc, text);
      const { fountain, base } = TOWN;
      const size = Math.max(.25, Math.min(1, 5 / Math.max(1, ids.length)));
      const letters = doc.objects.slice(-ids.length);
      letters.forEach((letter, index) => {
        const angle = (115 - index * Math.min(20, 110 / Math.max(1, ids.length - 1))) * Math.PI / 180;
        letter.geometry = { ...letter.geometry, size };
        letter.position = [(fountain.x + Math.cos(angle) * .145) * TOWN_SCALE,
          base.top * TOWN_SCALE + .05 * size, (fountain.z + Math.sin(angle) * .145) * TOWN_SCALE];
      });
    }
  }
  return doc;
}

/** A piece of furniture as the scene stores it: a prop sized by its catalogue entry, in the document's defaults. */
export function decorObject(document: Readonly<SceneDocument>, id: string, item: DecorItemId, position: Vec3): SceneObject {
  const spec = decorSpec(item);
  return { id, char: "blob", prop: spec.prop, decorItem: item, flavor: document.defaults.flavor, recipeId: document.defaults.recipeId, position: clone(position),
    geometry: { ...clone(document.defaults.geometry), size: spec.size }, parameters: clone(document.defaults.parameters) };
}

/** The village with the save's furniture in place of whatever furniture the document carried. */
export function withFurniture(document: Readonly<SceneDocument>, furniture: readonly { item: DecorItemId; position: Vec3 }[]): SceneDocument {
  const next = clone(document) as SceneDocument;
  next.objects = next.objects.filter(o => !o.decorItem);
  for (const f of furniture) next.objects.push(decorObject(next, allocateObjectId(next), f.item, f.position));
  return next;
}

export function allocateObjectId(document: SceneDocument): string {
  let id: string;
  do { id = `jelly-${document.nextObjectId++}`; } while (document.objects.some((object) => object.id === id));
  return id;
}

/** No clock/debounce: each accepted character receives its own object. */
export function appendText(document: SceneDocument, text: string): string[] {
  const ids: string[] = [];
  const geometry = document.defaults.geometry;
  for (const char of text) {
    if (char === " ") {
      document.cursorX += 0.084 * geometry.size * 0.42;
      continue;
    }
    const width = glyphAdvance(char) * 0.084 * geometry.size;
    const id = allocateObjectId(document);
    document.objects.push({ id, char, flavor: document.defaults.flavor, recipeId: document.defaults.recipeId,
      position: [document.cursorX + width / 2, 0.18, 0], geometry: clone(geometry), parameters: clone(document.defaults.parameters) });
    document.cursorX += width + geometry.spacing;
    ids.push(id);
  }
  document.text += text;
  return ids;
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} : objet attendu.`);
  return value as Record<string, unknown>;
}
function string(value: unknown, label: string, max = 128, empty = false): string {
  if (typeof value !== "string" || value.length > max || (!empty && value.trim().length === 0)) throw new Error(`${label} invalide.`);
  return value;
}
function number(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label} doit être compris entre ${min} et ${max}.`);
  return value;
}
function choice<T extends string>(value: unknown, values: readonly T[], label: string): T {
  if (typeof value !== "string" || !values.includes(value as T)) throw new Error(`${label} inconnu.`);
  return value as T;
}
function vector(value: unknown, label: string): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) throw new Error(`${label} : trois coordonnées requises.`);
  return value.map((item) => number(item, label, -1000, 1000)) as Vec3;
}
/** A seat stays within a body's reach: a few centimetres from the mascot's centre. */
function graft(value: unknown): Graft {
  const input = record(value, "Chimère");
  const seat = input.seat;
  if (!Array.isArray(seat) || seat.length !== 4) throw new Error("Chimère : quatre valeurs de place requises.");
  return { host: string(input.host, "Hôte de la chimère"), seat: [number(seat[0], "Place", -.3, .3), number(seat[1], "Place", -.3, .3), number(seat[2], "Place", -.3, .3), number(seat[3], "Orientation", -20, 20)] as unknown as GraftSeat };
}
function parameters(value: unknown): MaterialParameters {
  const input = record(value, "Matière");
  return { softness: number(input.softness, "Souplesse", 0, 1), adhesion: number(input.adhesion, "Adhérence", 0, 1), melt: number(input.melt, "Fonte", 0, 1), preserveLetters: number(input.preserveLetters, "Préserver les lettres", 0, 1) };
}
function geometry(value: unknown): GeometryParameters {
  const input = record(value, "Géométrie");
  return { size: number(input.size, "Taille", 0.25, 3), spacing: number(input.spacing, "Espacement", 0, 0.08), thickness: number(input.thickness, "Épaisseur", 0.3, 3), roundness: number(input.roundness, "Rondeur", 0.2, 2) };
}
const recipeIds = ["custom", ...RECIPES.map((recipe) => recipe.id)] as const;

/** Constructs fresh, whitelisted data; validates fully before a live adapter is called. */
export function validateScene(input: unknown): SceneDocument {
  const raw = record(input, "Scène");
  if (raw.format !== "jelly-text") throw new Error("Ce fichier n’est pas une scène Jelly Text.");
  if (raw.version !== 1) throw new Error("Version de scène incompatible. Cette application lit la version 1.");
  if (!Array.isArray(raw.objects) || raw.objects.length > MAX_SCENE_OBJECTS) throw new Error(`La scène accepte au maximum ${MAX_SCENE_OBJECTS} objets.`);
  const ids = new Set<string>();
  const objects = raw.objects.map((item): SceneObject => {
    const object = record(item, "Objet");
    const id = string(object.id, "Identifiant");
    if (ids.has(id)) throw new Error(`Identifiant dupliqué : ${id}.`);
    ids.add(id);
    const char = string(object.char, "Caractère", 8);
    if (char !== "blob" && (normalizeChar(char) !== char || char === " ")) throw new Error(`Caractère non pris en charge : ${char}.`);
    if (object.mascot !== undefined && (object.mascot !== true || char !== "blob" || object.prop)) throw new Error("Une mascotte doit être un objet en gelée.");
    if (object.mascotShape !== undefined && (!object.mascot || !isMascotShape(object.mascotShape))) throw new Error("Forme de mascotte invalide.");
    if (object.eaten !== undefined && (!object.mascot || !Array.isArray(object.eaten) || object.eaten.length > MAX_EATEN)) throw new Error("Lettres avalées invalides.");
    const eaten = Array.isArray(object.eaten) ? object.eaten.map((item): EatenLetter => {
      const letter = record(item, "Lettre avalée");
      const eatenChar = string(letter.char, "Lettre avalée", 8);
      if (eatenChar === "blob" || normalizeChar(eatenChar) !== eatenChar || eatenChar === " ") throw new Error(`Caractère non pris en charge : ${eatenChar}.`);
      return { char: eatenChar, flavor: choice(letter.flavor, FLAVOR_ORDER, "Couleur") };
    }) : undefined;
    if (object.prop !== undefined && (object.prop !== "block" && object.prop !== "ramp" && object.prop !== "post" || char !== "blob" || object.mascot)) throw new Error("Un obstacle doit être un bloc, une rampe ou un poteau distincts de la gelée.");
    if (object.companionId !== undefined && (!object.mascot || typeof object.companionId !== "string" || !/^[a-zA-Z0-9_-]{1,96}$/.test(object.companionId))) throw new Error("Identité de mascotte invalide.");
    if (object.villager !== undefined && (!object.mascot || !isVillagerId(object.villager))) throw new Error("Habitant invalide.");
    if(object.decorItem!==undefined&&(!isDecorItem(object.decorItem)||!object.prop||decorSpec(object.decorItem).prop!==object.prop))throw new Error("Objet décoratif invalide.");
    // Legacy scenes acquire an identity once, then carry it through edits and
    // save/load. No random generator or wall clock enters command replays.
    const companionId = object.mascot ? object.companionId ?? legacyCompanionId(raw, id) : undefined;
    const graftedTo = object.graftedTo === undefined ? undefined : graft(object.graftedTo);
    if (graftedTo && object.prop) throw new Error("Un obstacle ne peut pas faire partie d’une mascotte.");
    return { id, char, flavor: choice(object.flavor, FLAVOR_ORDER, "Couleur"), recipeId: choice(object.recipeId, recipeIds, "Recette"),
      ...(object.mascot ? { mascot: true as const } : {}),
      ...(companionId ? { companionId } : {}),
      ...(isVillagerId(object.villager) ? {villager: object.villager} : {}),
      ...(isDecorItem(object.decorItem)?{decorItem:object.decorItem}:{}),
      ...(object.mascotShape !== undefined ? { mascotShape: choice(object.mascotShape, MASCOT_SHAPES.map(shape => shape.id), "Forme de mascotte") } : {}),
      ...(eaten?.length ? { eaten } : {}),
      ...(object.prop === "block" || object.prop === "ramp" || object.prop === "post" ? { prop: object.prop } : {}),
      ...(graftedTo ? { graftedTo } : {}),
      position: vector(object.position, "Position"), geometry: geometry(object.geometry), parameters: parameters(object.parameters) };
  });
  for (const object of objects) {
    if (!object.graftedTo) continue;
    const host = objects.find(item => item.id === object.graftedTo!.host);
    if (!host?.mascot || host.id === object.id) throw new Error("Une chimère doit être greffée sur une mascotte de la scène.");
    // One host per chimera: a part never carries parts of its own, and a host is never carried.
    if (host.graftedTo || objects.some(item => item.graftedTo?.host === object.id)) throw new Error("Une chimère ne peut pas porter une autre chimère.");
  }
  const defaults = record(raw.defaults, "Réglages par défaut");
  const light = record(raw.light, "Lumière");
  const camera = record(raw.camera, "Caméra");
  const position = vector(camera.position, "Position caméra");
  const target = vector(camera.target, "Cible caméra");
  if (Math.hypot(...position.map((item, index) => item - target[index]!)) < 0.001) throw new Error("La caméra doit être distincte de sa cible.");
  const text = string(raw.text, "Texte", MAX_TEXT_LENGTH, true);
  const parsed = parseText(text);
  if (parsed.unsupported.length || parsed.text !== text) throw new Error("Le texte source doit contenir les caractères pris en charge, en capitales.");
  if (text.replaceAll(" ", "") !== objects.filter((object) => object.char !== "blob").map((object) => object.char).join("")) throw new Error("Le texte source ne correspond pas aux caractères de la scène.");
  const nextObjectId = number(raw.nextObjectId, "Prochain identifiant", 1, Number.MAX_SAFE_INTEGER - MAX_SCENE_OBJECTS);
  if (!Number.isInteger(nextObjectId)) throw new Error("Prochain identifiant invalide.");
  return {
    format: "jelly-text", version: 1, name: string(raw.name, "Nom", 120).trim(), text, objects, nextObjectId,
    cursorX: number(raw.cursorX, "Curseur", -1000, 1000), engine: choice(raw.engine, ["hybrid", "volumetric"], "Moteur"),
    quality: choice(raw.quality ?? "auto", ["auto", "eco", "balanced", "high"], "Qualité"), fusionMode: choice(raw.fusionMode ?? "contact", ["off", "contact", "slow"], "Fusion"),
    defaults: { flavor: choice(defaults.flavor, FLAVOR_ORDER, "Couleur"), recipeId: choice(defaults.recipeId, recipeIds, "Recette"), geometry: geometry(defaults.geometry), parameters: parameters(defaults.parameters) },
    light: { preset: choice(light.preset, ["soft", "side", "back", "custom"], "Éclairage"), azimuth: number(light.azimuth, "Azimut", -180, 180), elevation: number(light.elevation, "Hauteur lumière", 5, 89), intensity: number(light.intensity, "Intensité", 0, 5),
      ...(light.hour !== undefined ? { hour: number(light.hour, "Heure", 0, 24) } : {}) },
    ...(raw.waveMachine !== undefined ? { waveMachine: { mode: choice(record(raw.waveMachine, "Machine à vagues").mode, WAVE_MODES, "Machine à vagues") } } : {}),
    floor: choice(raw.floor ?? "wood", ["plain", "ceramic", "wood", "salon", "pool", "salon-pool", "candy", "town"], "Sol"), camera: { position, target }, labProfile: choice(raw.labProfile ?? "light", ["light", "standard", "extended"], "Profil laboratoire"),
  };
}

export function encodeScene(document: SceneDocument): string {
  return JSON.stringify(validateScene(document), null, 2);
}

function legacyCompanionId(scene: Record<string, unknown>, id: string): string {
  const seed = JSON.stringify([scene.name, scene.objects, id]);
  let a = 2166136261, b = 5381;
  for (let i = 0; i < seed.length; i++) { a = Math.imul(a ^ seed.charCodeAt(i), 16777619); b = Math.imul(b, 33) ^ seed.charCodeAt(i); }
  return `mascot-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

export function decodeScene(json: string): SceneDocument {
  if (typeof json !== "string" || new TextEncoder().encode(json).byteLength > MAX_SCENE_BYTES) throw new Error("Fichier trop volumineux (2 Mo maximum).");
  let value: unknown;
  try { value = JSON.parse(json); } catch { throw new Error("Le fichier ne contient pas un JSON valide."); }
  return validateScene(value);
}

export function isFlavor(value: unknown): value is FlavorName { return FLAVOR_ORDER.includes(value as FlavorName); }
export function getRecipe(id: RecipeId) { return RECIPES.find((recipe) => recipe.id === id); }
export function getParameter(id: string) { return PARAMETERS.find((parameter) => parameter.id === id); }
