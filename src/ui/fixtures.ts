import { COLOR_OPTIONS, clone, createDefaultDocument, validateScene } from "../app/index.ts";
import type { SceneDocument } from "../app/index.ts";
import { SCENE_FIXTURES } from "../diagnostics/fixtures.ts";

/** Explicit conversion from diagnostic descriptions to the editable v1 document. */
export const UI_SCENES = SCENE_FIXTURES.map((fixture) => {
  const document = createDefaultDocument();
  document.name = fixture.title;
  document.text = fixture.bodies.filter((body) => body.char !== "blob").map((body) => body.char).join("");
  document.objects = fixture.bodies.map((body, index) => ({
    id: body.id, char: body.char, flavor: COLOR_OPTIONS[index % COLOR_OPTIONS.length]!.id,
    position: [...body.position], recipeId: "jelly", geometry: clone(document.defaults.geometry), parameters: clone(document.defaults.parameters),
  }));
  document.camera = { position: [...fixture.camera.position], target: [...fixture.camera.target] };
  const [x, y, z] = fixture.light.position;
  document.light = { preset: "custom", azimuth: Math.atan2(x, z) * 180 / Math.PI, elevation: Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI, intensity: fixture.light.intensity };
  document.cursorX = Math.max(0.05, ...fixture.bodies.map((body) => body.position[0] + 0.08));
  return { id: fixture.id, title: fixture.title, description: fixture.description, laboratoryCompatible: fixture.laboratoryCompatible, document: validateScene(document) };
});

export function sceneForUI(id: string): SceneDocument | null {
  const scene = UI_SCENES.find((fixture) => fixture.id === id);
  return scene ? clone(scene.document) : null;
}
