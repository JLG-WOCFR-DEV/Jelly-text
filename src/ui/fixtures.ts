import { COLOR_OPTIONS, RECIPES, clone, createDefaultDocument, LIGHT_PRESETS, validateScene } from "../app/index.ts";
import type { SceneDocument } from "../app/index.ts";
import { DEFAULT_FLAVOR } from "../flavors.ts";
import { SCENE_FIXTURES } from "../diagnostics/fixtures.ts";
import { DEFAULT_MASCOT_SHAPE, MASCOT_SHAPES, mascotShapeBounds } from "../sdf/mascot-shapes.ts";
import { LETTER } from "../constants.ts";
import { BASIN } from "../physics/water.ts";
import { SALON_POOL_SHIFT_Z } from "../app/floor.ts";
import { CANDY } from "../physics/candy-layout.ts";
import { TOWN, TOWN_SCALE } from "../physics/town-layout.ts";

/** Explicit conversion from diagnostic descriptions to the editable v1 document. */
export const UI_SCENES = SCENE_FIXTURES.map((fixture) => {
  const document = createDefaultDocument();
  document.name = fixture.title;
  document.text = fixture.bodies
    .filter((body) => body.char !== "blob")
    .map((body) => body.char)
    .join("");
  document.objects = fixture.bodies.map((body, index) => ({
    id: body.id,
    char: body.char,
    flavor: body.mascot ? DEFAULT_FLAVOR : COLOR_OPTIONS[index % COLOR_OPTIONS.length]!.id,
    position: [...body.position],
    recipeId: "jelly",
    geometry: clone(document.defaults.geometry),
    parameters: clone(document.defaults.parameters),
    ...(body.mascot ? { mascot: true as const } : {}),
    ...(body.prop ? { prop: body.prop } : {}),
  }));
  document.floor = fixture.id === "fusion" || fixture.id === "garden" || fixture.id === "squeeze" ? "plain" : "wood";
  if (fixture.id === "squeeze") document.fusionMode = "off";
  if (fixture.bodies.some((body) => body.mascot)) {
    document.quality = "high";
    document.light = { ...LIGHT_PRESETS.soft };
  } else {
    const [x, y, z] = fixture.light.position;
    document.light = {
      preset: "custom",
      azimuth: (Math.atan2(x, z) * 180) / Math.PI,
      elevation: (Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI,
      intensity: fixture.light.intensity,
    };
  }
  document.camera = { position: [...fixture.camera.position], target: [...fixture.camera.target] };
  // Presentation belongs to this demonstration, never to scene decoding: an
  // imported/saved Studio bleu keeps its floor, light and camera verbatim.
  if (fixture.id === "mascot") {
    for (const object of document.objects) if (object.mascot) object.mascotShape = DEFAULT_MASCOT_SHAPE;
    document.name = "Mascotte · Douceur au salon";
    document.floor = "salon";
    document.camera = { position: [0.012, 0.062, 0.15], target: [0, 0.037, 0] };
    document.light = { preset: "soft", azimuth: -32, elevation: 48, intensity: 0.95 };
  }
  document.cursorX = Math.max(0.05, ...fixture.bodies.map((body) => body.position[0] + 0.08));
  return {
    id: fixture.id,
    title: document.name,
    description:
      fixture.id === "mascot" ? "Une gelée bleue en gros plan sur le plancher du salon." : fixture.description,
    laboratoryCompatible: fixture.laboratoryCompatible,
    document: validateScene(document),
  };
});

const duo = createDefaultDocument();
duo.name = "Duo · Gelée et bonbon";
duo.text = "";
duo.floor = "wood";
duo.quality = "high";
duo.fusionMode = "contact";
duo.camera = { position: [0.07, 0.14, 0.42], target: [0, 0.038, 0] };
duo.objects = [
  {
    id: "duo-jelly",
    char: "blob",
    mascot: true,
    mascotShape: DEFAULT_MASCOT_SHAPE,
    flavor: "blueberry",
    recipeId: "jelly",
    position: [-0.055, 0.032, 0],
    geometry: clone(duo.defaults.geometry),
    parameters: clone(RECIPES.find((recipe) => recipe.id === "jelly")!.parameters),
  },
  {
    id: "duo-candy",
    char: "blob",
    mascot: true,
    mascotShape: DEFAULT_MASCOT_SHAPE,
    flavor: "strawberry",
    recipeId: "bonbon",
    position: [0.055, 0.032, 0],
    geometry: { ...duo.defaults.geometry, size: 0.85 },
    parameters: clone(RECIPES.find((recipe) => recipe.id === "bonbon")!.parameters),
  },
];
duo.cursorX = 0.16;
UI_SCENES.push({
  id: "duo",
  title: duo.name,
  description:
    "Deux mascottes indépendantes : une gelée souple et un petit bonbon qui rebondit. Colle-les : ils deviennent une chimère à deux visages.",
  laboratoryCompatible: false,
  document: validateScene(duo),
});

const family = createDefaultDocument();
family.name = "Petite famille";
family.text = "";
family.floor = "wood";
family.quality = "high";
family.fusionMode = "off";
family.camera = { position: [0, 0.24, 0.53], target: [0, 0.045, -0.015] };
family.objects = MASCOT_SHAPES.slice(1).map((shape, i) => ({
  id: `family-${shape.id}`,
  char: "blob",
  mascot: true,
  mascotShape: shape.id,
  flavor: "blueberry",
  recipeId: "jelly",
  position: [
    i < 3 ? (i - 1) * 0.15 : (i - 3.5) * 0.16,
    -mascotShapeBounds(shape.id).min[1] * LETTER.height,
    i < 3 ? -0.095 : 0.075,
  ],
  geometry: clone(family.defaults.geometry),
  parameters: clone(family.defaults.parameters),
}));
family.cursorX = 0.3;
UI_SCENES.push({
  id: "shapes",
  title: family.name,
  description: "Mochi, Nuage, Lapin, Étoile et Petit fantôme : cinq silhouettes en gelée à rencontrer et à malaxer.",
  laboratoryCompatible: false,
  document: validateScene(family),
});

const pool = createDefaultDocument();
pool.name = "Au fil de l’eau";
pool.text = "";
pool.floor = "pool";
pool.quality = "high";
pool.fusionMode = "off";
pool.camera = { position: [0.1, 0.45, 0.72], target: [0, 0.065, 0] };
pool.light = { preset: "soft", azimuth: -38, elevation: 58, intensity: 1.15 };
pool.objects = [
  {
    id: "pool-bunny",
    char: "blob",
    mascot: true,
    mascotShape: "bunny",
    flavor: "blueberry",
    recipeId: "jelly",
    position: [-0.115, BASIN.level + 0.018, -0.042],
    geometry: { ...pool.defaults.geometry, size: 1.15 },
    parameters: clone(pool.defaults.parameters),
  },
  {
    id: "pool-mochi",
    char: "blob",
    mascot: true,
    mascotShape: "mochi",
    flavor: "strawberry",
    recipeId: "jelly",
    position: [0.115, BASIN.level + 0.018, -0.022],
    geometry: { ...pool.defaults.geometry, size: 1.1 },
    parameters: clone(pool.defaults.parameters),
  },
  {
    id: "pool-cloud",
    char: "blob",
    mascot: true,
    mascotShape: "cloud",
    flavor: "lime",
    recipeId: "jelly",
    position: [0.01, BASIN.level + 0.018, 0.105],
    geometry: { ...pool.defaults.geometry, size: 1.05 },
    parameters: clone(pool.defaults.parameters),
  },
];
pool.cursorX = 0.08;
UI_SCENES.push({
  id: "pool",
  title: pool.name,
  description: "Un bassin en céramique claire, une eau transparente et trois compagnons à faire flotter.",
  laboratoryCompatible: false,
  document: validateScene(pool),
});

const waves = clone(pool);
waves.name = "Grosses vagues";
waves.waveMachine = { mode: "swell" };
waves.text = "A";
waves.objects.push({
  id: "waves-letter",
  char: "A",
  flavor: "yuzu",
  recipeId: "jelly",
  position: [-0.13, BASIN.level + 0.025, 0.09],
  geometry: { ...waves.defaults.geometry, size: 0.65 },
  parameters: clone(waves.defaults.parameters),
});
UI_SCENES.push({
  id: "waves",
  title: waves.name,
  description: "Trois compagnons et une lettre flottante sur la houle. Touche le caisson pour changer les vagues.",
  laboratoryCompatible: false,
  document: validateScene(waves),
});

// One mascot afloat, JELLY drifting on the swell: letters that reach her mouth are eaten.
const bath = clone(pool);
bath.name = "Bain de lettres";
bath.waveMachine = { mode: "swell" };
bath.text = "JELLY";
bath.objects = [
  {
    ...clone(pool.objects[0]!),
    id: "bath-mascot",
    mascotShape: undefined,
    position: [-0.02, BASIN.level + 0.018, 0.015],
  },
  ...(
    [
      ["J", "strawberry", -0.092, 0.02],
      ["E", "lemon", -0.17, 0.085],
      ["L", "lime", -0.2, -0.06],
      ["L", "yuzu", 0.12, -0.1],
      ["Y", "cassis", 0.14, 0.1],
    ] as const
  ).map(([char, flavor, x, z], index) => ({
    id: `bath-${index}`,
    char,
    flavor,
    recipeId: "jelly" as const,
    position: [x, BASIN.level + 0.025, z] as [number, number, number],
    geometry: { ...bath.defaults.geometry, size: 0.6 },
    parameters: clone(bath.defaults.parameters),
  })),
];
delete (bath.objects[0] as { mascotShape?: string }).mascotShape;
UI_SCENES.push({
  id: "bath",
  title: bath.name,
  description:
    "Une mascotte dans la houle et le mot JELLY qui flotte. Les lettres qui arrivent à sa bouche sont avalées.",
  laboratoryCompatible: false,
  document: validateScene(bath),
});

// The living room with its basin: the ghost waits on the sofa seat, a mochi already swims below.
const plunge = createDefaultDocument();
plunge.name = "Plongeon au salon";
plunge.text = "";
plunge.floor = "salon-pool";
plunge.fusionMode = "off";
plunge.camera = { position: [0.34, 0.4, 0.78], target: [0, 0.07, -0.12] };
plunge.objects = [
  {
    id: "plunge-ghost",
    char: "blob",
    mascot: true,
    mascotShape: DEFAULT_MASCOT_SHAPE,
    flavor: DEFAULT_FLAVOR,
    recipeId: "jelly",
    position: [-0.125, 0.16, -0.28 + SALON_POOL_SHIFT_Z],
    geometry: clone(plunge.defaults.geometry),
    parameters: clone(plunge.defaults.parameters),
  },
  {
    id: "plunge-mochi",
    char: "blob",
    mascot: true,
    mascotShape: "mochi",
    flavor: "strawberry",
    recipeId: "jelly",
    position: [0.08, BASIN.level + 0.018, 0.03],
    geometry: clone(plunge.defaults.geometry),
    parameters: clone(plunge.defaults.parameters),
  },
];
plunge.cursorX = 0.08;
UI_SCENES.push({
  id: "plunge",
  title: plunge.name,
  description: "Le bassin s’est installé au salon. Le fantôme attend sur le canapé : incarne-le et plonge.",
  laboratoryCompatible: false,
  document: validateScene(plunge),
});

// The candy river: the ghost on one bank, the candy on the other, and a letter drifting downstream.
const river = createDefaultDocument();
river.name = "Rivière rose";
river.floor = "candy";
river.fusionMode = "contact";
river.text = "J";
river.camera = { position: [0.42, 0.53, 0.78], target: [0, 0.07, 0] };
const bonbon = RECIPES.find((recipe) => recipe.id === "bonbon")!;
river.objects = [
  {
    id: "river-ghost",
    char: "blob",
    mascot: true,
    mascotShape: DEFAULT_MASCOT_SHAPE,
    flavor: DEFAULT_FLAVOR,
    recipeId: "jelly",
    position: [-0.2, CANDY.base.top + 0.05, 0.06],
    geometry: clone(river.defaults.geometry),
    parameters: clone(river.defaults.parameters),
  },
  {
    id: "river-candy",
    char: "blob",
    mascot: true,
    mascotShape: "mochi",
    flavor: "strawberry",
    recipeId: "bonbon",
    position: [0.2, CANDY.base.top + 0.05, -0.06],
    geometry: { ...river.defaults.geometry, size: 0.85 },
    parameters: clone(bonbon.parameters),
  },
  {
    id: "river-j",
    char: "J",
    flavor: "yuzu",
    recipeId: "jelly",
    position: [0, 0.06, -0.24],
    geometry: { ...river.defaults.geometry, size: 0.7 },
    parameters: clone(river.defaults.parameters),
  },
];
river.cursorX = 0.1;
UI_SCENES.push({
  id: "river",
  title: river.name,
  description:
    "Un diorama en sucre : une eau rose qui coule, un pont en réglisse, des arbres en barbe à papa. Les bonbons marchent dans l’eau.",
  laboratoryCompatible: false,
  document: validateScene(river),
});

// The mini-town: the ghost on the fountain square, a candy by the market hall, a letter riding the river.
const town = createDefaultDocument();
town.name = "Mini-ville";
town.floor = "town";
town.fusionMode = "contact";
town.text = "J";
const K = TOWN_SCALE;
town.camera = { position: [0.62 * K * 0.85, 0.79 * K * 0.85, 1.05 * K * 0.85], target: [0, 0.07 * K, 0] };
const ground = TOWN.base.top * K + 0.05;
town.objects = [
  {
    id: "town-ghost",
    char: "blob",
    mascot: true,
    mascotShape: DEFAULT_MASCOT_SHAPE,
    flavor: DEFAULT_FLAVOR,
    recipeId: "jelly",
    position: [-0.08 * K, ground, -0.08 * K],
    geometry: clone(town.defaults.geometry),
    parameters: clone(town.defaults.parameters),
  },
  {
    id: "town-candy",
    char: "blob",
    mascot: true,
    mascotShape: "mochi",
    flavor: "strawberry",
    recipeId: "bonbon",
    position: [0.56 * K, ground, -0.24 * K],
    geometry: { ...town.defaults.geometry, size: 0.85 },
    parameters: clone(RECIPES.find((recipe) => recipe.id === "bonbon")!.parameters),
  },
  {
    id: "town-j",
    char: "J",
    flavor: "yuzu",
    recipeId: "jelly",
    position: [0.34 * K, 0.06 * K, -0.46 * K],
    geometry: { ...town.defaults.geometry, size: 0.7 },
    parameters: clone(town.defaults.parameters),
  },
];
town.cursorX = 0.1;
UI_SCENES.push({
  id: "town",
  title: town.name,
  description:
    "Une petite ville en sucre : rivière rose, ponts en réglisse, fontaine au nounours jaune, lampadaires sucettes et guirlande de bonbons.",
  laboratoryCompatible: false,
  document: validateScene(town),
});

export function sceneForUI(id: string): SceneDocument | null {
  const scene = UI_SCENES.find((fixture) => fixture.id === id);
  return scene ? clone(scene.document) : null;
}
