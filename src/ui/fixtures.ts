import { COLOR_OPTIONS, clone, createDefaultDocument, LIGHT_PRESETS, validateScene } from "../app/index.ts";
import type { SceneDocument } from "../app/index.ts";
import { DEFAULT_FLAVOR } from "../flavors.ts";
import { SCENE_FIXTURES } from "../diagnostics/fixtures.ts";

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
  }));
  if (fixture.bodies.some((body) => body.mascot)) {
    document.quality = "high";
    document.light = { ...LIGHT_PRESETS.soft };
  } else {
    const [x, y, z] = fixture.light.position;
    document.light = { preset: "custom", azimuth: Math.atan2(x, z) * 180 / Math.PI, elevation: Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI, intensity: fixture.light.intensity };
  }
  document.camera = { position: [...fixture.camera.position], target: [...fixture.camera.target] };
  document.cursorX = Math.max(0.05, ...fixture.bodies.map((body) => body.position[0] + 0.08));
  return { id: fixture.id, title: fixture.title, description: fixture.description, laboratoryCompatible: fixture.laboratoryCompatible, document: validateScene(document) };
});

export function sceneForUI(id: string): SceneDocument | null {
  const scene = UI_SCENES.find((fixture) => fixture.id === id);
  return scene ? clone(scene.document) : null;
}
