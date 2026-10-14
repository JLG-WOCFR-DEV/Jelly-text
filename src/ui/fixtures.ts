import { COLOR_OPTIONS, RECIPES, clone, createDefaultDocument, LIGHT_PRESETS, validateScene } from "../app/index.ts";
import type { SceneDocument } from "../app/index.ts";
import { DEFAULT_FLAVOR } from "../flavors.ts";
import { SCENE_FIXTURES } from "../diagnostics/fixtures.ts";
import { MASCOT_SHAPES, mascotShapeBounds } from "../sdf/mascot-shapes.ts";
import { LETTER } from "../constants.ts";

/** Explicit conversion from diagnostic descriptions to the editable v1 document. */
export const UI_SCENES = SCENE_FIXTURES.map((fixture) => {
  const document = createDefaultDocument();
  document.name = fixture.title;
  document.text = fixture.bodies.filter((body) => body.char !== "blob").map((body) => body.char).join("");
  document.objects = fixture.bodies.map((body, index) => ({
    id: body.id, char: body.char,
    flavor: body.mascot ? DEFAULT_FLAVOR : COLOR_OPTIONS[index % COLOR_OPTIONS.length]!.id,
    position: [...body.position], recipeId: "jelly", geometry: clone(document.defaults.geometry), parameters: clone(document.defaults.parameters),
    ...(body.mascot ? { mascot: true as const } : {}),
    ...(body.prop ? { prop: body.prop } : {}),
  }));
  document.floor = fixture.id === "fusion" || fixture.id === "garden" || fixture.id === "squeeze" ? "plain" : "wood";
  if(fixture.id==="squeeze")document.fusionMode="off";
  if (fixture.bodies.some((body) => body.mascot)) {
    document.quality = "high";
    document.light = { ...LIGHT_PRESETS.soft };
  } else {
    const [x, y, z] = fixture.light.position;
    document.light = { preset: "custom", azimuth: Math.atan2(x, z) * 180 / Math.PI, elevation: Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI, intensity: fixture.light.intensity };
  }
  document.camera = { position: [...fixture.camera.position], target: [...fixture.camera.target] };
  // Presentation belongs to this demonstration, never to scene decoding: an
  // imported/saved Studio bleu keeps its floor, light and camera verbatim.
  if (fixture.id === "mascot") {
    document.name = "Mascotte · Douceur au salon";
    document.floor = "salon";
    document.camera = { position: [.012, .062, .15], target: [0, .037, 0] };
    document.light = { preset: "soft", azimuth: -32, elevation: 48, intensity: .95 };
  }
  document.cursorX = Math.max(0.05, ...fixture.bodies.map((body) => body.position[0] + 0.08));
  return { id: fixture.id, title: document.name, description: fixture.id === "mascot" ? "Une gelée bleue en gros plan sur le tapis du salon." : fixture.description, laboratoryCompatible: fixture.laboratoryCompatible, document: validateScene(document) };
});

const duo = createDefaultDocument();
duo.name = "Duo · Gelée et bonbon";
duo.text = ""; duo.floor = "wood"; duo.quality = "high"; duo.fusionMode = "off";
duo.camera = { position: [.07, .14, .42], target: [0, .038, 0] };
duo.objects = [
  { id: "duo-jelly", char: "blob", mascot: true, flavor: "blueberry", recipeId: "jelly", position: [-.055, .032, 0], geometry: clone(duo.defaults.geometry), parameters: clone(RECIPES.find(recipe => recipe.id === "jelly")!.parameters) },
  { id: "duo-candy", char: "blob", mascot: true, flavor: "strawberry", recipeId: "bonbon", position: [.055, .032, 0], geometry: { ...duo.defaults.geometry, size: .85 }, parameters: clone(RECIPES.find(recipe => recipe.id === "bonbon")!.parameters) },
];
duo.cursorX = .16;
UI_SCENES.push({ id: "duo", title: duo.name, description: "Deux mascottes indépendantes : une gelée souple et un petit bonbon qui rebondit. Fusion désactivée.", laboratoryCompatible: false, document: validateScene(duo) });

const family = createDefaultDocument();
family.name = "Petite famille"; family.text = ""; family.floor = "plain"; family.quality = "high"; family.fusionMode = "off";
family.camera = { position: [0, .24, .53], target: [0, .045, -.015] };
family.objects = MASCOT_SHAPES.slice(1).map((shape, i) => ({
  id: `family-${shape.id}`, char: "blob", mascot: true, mascotShape: shape.id, flavor: "blueberry", recipeId: "jelly",
  position: [i < 3 ? (i - 1) * .15 : (i - 3.5) * .16, -mascotShapeBounds(shape.id).min[1] * LETTER.height, i < 3 ? -.095 : .075],
  geometry: clone(family.defaults.geometry), parameters: clone(family.defaults.parameters),
}));
family.cursorX = .30;
UI_SCENES.push({ id: "shapes", title: family.name, description: "Mochi, Nuage, Lapin, Étoile et Petit fantôme : cinq silhouettes en gelée à rencontrer et à malaxer.", laboratoryCompatible: false, document: validateScene(family) });

export function sceneForUI(id: string): SceneDocument | null {
  const scene = UI_SCENES.find((fixture) => fixture.id === id);
  return scene ? clone(scene.document) : null;
}
