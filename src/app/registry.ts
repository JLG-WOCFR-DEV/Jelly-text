import type {
  GeometryParameters,
  MaterialParameters,
  ParameterDefinition,
  RecipeDefinition,
  SceneDocument,
} from "./types.ts";
import { FLAVOR_ORDER, JELLY_FLAVORS } from "../flavors.ts";

export const COLOR_OPTIONS = Object.freeze(
  FLAVOR_ORDER.map((id) => Object.freeze({ id, label: JELLY_FLAVORS[id].label, swatch: JELLY_FLAVORS[id].surface })),
);

export const DEFAULT_GEOMETRY: Readonly<GeometryParameters> = Object.freeze({
  size: 1,
  spacing: 0.022,
  thickness: 1,
  roundness: 1,
});
export const DEFAULT_MATERIAL: Readonly<MaterialParameters> = Object.freeze({
  softness: 0.6,
  adhesion: 0.55,
  melt: 0.35,
  preserveLetters: 0.8,
});

export const PARAMETERS: readonly ParameterDefinition[] = [
  {
    id: "softness",
    label: "Souplesse",
    category: "Matière",
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.6,
    engines: ["hybrid", "volumetric"],
    application: "immediate",
    selection: true,
    description: "Augmente la déformation sous la pression et pendant l’étirement.",
  },
  {
    id: "adhesion",
    label: "Adhérence",
    category: "Fusion",
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.55,
    engines: ["hybrid"],
    application: "immediate",
    selection: true,
    description: "Augmente le temps pendant lequel deux lettres restent attachées.",
  },
  {
    id: "melt",
    label: "Fonte",
    category: "Fusion",
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.35,
    engines: ["hybrid", "volumetric"],
    application: "immediate",
    selection: true,
    description: "Augmente la relaxation de la forme et la croissance des raccords.",
  },
  {
    id: "preserveLetters",
    label: "Préserver les lettres",
    category: "Fusion",
    type: "number",
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.8,
    engines: ["hybrid"],
    application: "immediate",
    selection: true,
    description: "Conserve davantage les silhouettes et les ouvertures lors d’un raccord.",
  },
  {
    id: "size",
    label: "Taille",
    category: "Composition",
    type: "number",
    min: 0.25,
    max: 3,
    step: 0.05,
    defaultValue: 1,
    unit: "×",
    engines: ["hybrid"],
    application: "restart",
    selection: true,
    description: "Redimensionne les lettres sélectionnées depuis leur forme initiale.",
  },
  {
    id: "spacing",
    label: "Espacement",
    category: "Composition",
    type: "number",
    min: 0,
    max: 0.08,
    step: 0.001,
    defaultValue: 0.022,
    unit: "m",
    engines: ["hybrid"],
    application: "restart",
    selection: true,
    description: "Règle l’espace utilisé à la prochaine composition du texte.",
  },
  {
    id: "thickness",
    label: "Épaisseur",
    category: "Composition",
    type: "number",
    min: 0.3,
    max: 3,
    step: 0.05,
    defaultValue: 1,
    unit: "×",
    engines: ["hybrid"],
    application: "restart",
    selection: true,
    description: "Modifie l’épaisseur de la forme de repos.",
  },
  {
    id: "roundness",
    label: "Rondeur",
    category: "Composition",
    type: "number",
    min: 0.2,
    max: 2,
    step: 0.05,
    defaultValue: 1,
    unit: "×",
    engines: ["hybrid"],
    application: "restart",
    selection: true,
    description: "Règle l’arrondi des contours de la forme de repos.",
  },
];

export const RECIPES: readonly RecipeDefinition[] = [
  {
    id: "bonbon",
    label: "Bonbon",
    description: "Tient sa forme et rebondit.",
    engines: ["hybrid"],
    parameters: { softness: 0.18, adhesion: 0.18, melt: 0.08, preserveLetters: 1 },
  },
  {
    id: "jelly",
    label: "Gelée",
    description: "Souple, avec des raccords progressifs.",
    engines: ["hybrid", "volumetric"],
    parameters: DEFAULT_MATERIAL,
  },
  {
    id: "slime",
    label: "Slime",
    description: "Adhérent et filant.",
    engines: ["hybrid"],
    parameters: { softness: 0.82, adhesion: 0.94, melt: 0.64, preserveLetters: 0.35 },
  },
  {
    id: "syrup",
    label: "Sirop",
    description: "Se relâche et s’étale davantage.",
    engines: ["hybrid", "volumetric"],
    parameters: { softness: 0.98, adhesion: 0.72, melt: 0.95, preserveLetters: 0.04 },
  },
];

export const LIGHT_PRESETS: Readonly<Record<"soft" | "side" | "back", SceneDocument["light"]>> = {
  soft: { preset: "soft", azimuth: -22, elevation: 52, intensity: 0.88 },
  side: { preset: "side", azimuth: 70, elevation: 25, intensity: 1.15 },
  back: { preset: "back", azimuth: 180, elevation: 40, intensity: 1.1 },
};

export const QUALITY_PROFILES = Object.freeze({
  eco: { maxPixels: 1_000_000, causticSize: 256 },
  balanced: { maxPixels: 2_000_000, causticSize: 512 },
  high: { maxPixels: 4_000_000, causticSize: 1024 },
});

export const LAB_PROFILES = Object.freeze({
  light: { maxParticles: 16_000, gridSize: 64 },
  standard: { maxParticles: 32_000, gridSize: 96 },
  extended: { maxParticles: 64_000, gridSize: 128 },
});
