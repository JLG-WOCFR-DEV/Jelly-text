import { installMiniDom } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createDefaultDocument,
  createJellyApp,
  createMockApp,
  MockJellyRuntime,
} from "../src/app/index.ts";
import { UI_SCENES, sceneForUI } from "../src/ui/fixtures.ts";
import { mountScenePicker } from "../src/ui/scene-picker.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

function spoken(root: HTMLElement): string {
  return [...root.querySelectorAll("h3, p, span, button")].map((node) => node.textContent ?? "").join(" ");
}

function snapshot(document: ReturnType<typeof createDefaultDocument>) {
  return JSON.stringify({
    name: document.name,
    text: document.text,
    objects: document.objects.map((object) => ({
      id: object.id,
      char: object.char,
      flavor: object.flavor,
      position: object.position,
    })),
    light: document.light,
    camera: document.camera,
    floor: document.floor,
  });
}

const requiredIntents = ["Lettres lisibles", "Fusion lente", "Étirement", "Deux couleurs", "Jeu de lumière", "Un visage", "Huit visages", "Promenade", "Scène laboratoire"];

const { app } = createMockApp();
const picker = mountScenePicker(app, { run: (command) => app.dispatch(command) });
document.body.append(picker.element);
picker.render(app.getState());

assert(picker.element.querySelector('[data-testid="scene-replace-warning"]')?.textContent?.includes("remplace"), "loading warns that the current composition is replaced");
assert(spoken(picker.element).includes("Annuler"), "hybrid undo is explained");
assert(!picker.element.querySelector("img"), "missing Codex thumbnails stay without a photographic img");
for (const intent of requiredIntents) {
  assert(spoken(picker.element).includes(intent), `demo catalog includes ${intent}`);
}
assert(UI_SCENES.every((fixture) => picker.element.querySelector(`[data-testid="scene-${fixture.id}"]`)), "every Codex UI scene has a card");
assert(sceneForUI("unknown-fixture") === null, "an unknown fixture does not become a document");
const oneMascot = sceneForUI("mascot");
assert(oneMascot?.objects.length === 1 && oneMascot.objects[0]?.mascot === true && oneMascot.quality === "high", "one-mascot demo is a high-quality hybrid drop");
assert(oneMascot?.floor === "wood" && oneMascot.light.preset === "soft", "the témoin keeps wood and Studio bleu");
assert(oneMascot?.objects[0]?.flavor === "blueberry", "the témoin is blueberry");
const eightMascots = sceneForUI("mascots");
assert(eightMascots?.objects.length === 8 && eightMascots.objects.every((object) => object.mascot === true), "eight-mascot demo keeps eight identities");

const before = snapshot(app.getState().document);
const oo = picker.element.querySelector('[data-testid="scene-oo"]') as HTMLButtonElement;
const expectedOo = sceneForUI("oo");
assert(expectedOo !== null, "OO fixture converts to a v1 document");
assert(new Set(expectedOo!.objects.map((object) => object.flavor)).size >= 2, "OO carries at least two colors");
oo.click();
await flush();
picker.render(app.getState());
assert(snapshot(app.getState().document) === snapshot(expectedOo!), "OO loads the represented document");
assert(app.getState().document.objects.length === expectedOo!.objects.length, "loaded object count matches the fixture");
assert((picker.element.querySelector('[data-testid="scene-current"]') as HTMLElement).textContent?.includes(expectedOo!.name), "the current composition names the loaded scene");
assert(oo.classList.contains("is-selected"), "the loaded card is marked current");
assert(app.getState().simulation.paused === true, "loading pauses the studio");

await app.dispatch({ type: "undo" });
picker.render(app.getState());
assert(snapshot(app.getState().document) === before, "hybrid undo restores the previous composition");
assert(!oo.classList.contains("is-selected"), "undo leaves the demo card");

oo.click();
await flush();
await app.dispatch({ type: "addText", text: "Z" });
assert(app.getState().document.objects.some((object) => object.char === "Z"), "the loaded scene can still be edited");
await app.dispatch({ type: "reset" });
picker.render(app.getState());
assert(snapshot(app.getState().document) === snapshot(expectedOo!), "reset returns to the loaded demonstration");

for (const fixture of UI_SCENES) {
  const card = picker.element.querySelector(`[data-testid="scene-${fixture.id}"]`) as HTMLButtonElement;
  card.click();
  await flush();
  const expected = sceneForUI(fixture.id);
  assert(expected !== null, `${fixture.id} converts`);
  assert(snapshot(app.getState().document) === snapshot(expected!), `${fixture.id} loads exactly the represented scene`);
}

const refused = await app.dispatch({ type: "loadScene", scene: { format: "not-jelly", version: 9 } });
assert(!refused.ok && refused.code === "invalid-value", "an invalid fixture is refused");
assert(snapshot(app.getState().document) === snapshot(sceneForUI("lab")!), "a refused load leaves the current scene intact");

picker.dispose();

const labDocument = createDefaultDocument();
const labRuntime = new MockJellyRuntime(labDocument, ["hybrid", "volumetric"]);
const lab = createJellyApp(labRuntime, labDocument);
const labPicker = mountScenePicker(lab, { run: (command) => lab.dispatch(command) });
document.body.append(labPicker.element);
const switched = await lab.dispatch({ type: "setEngine", engine: "volumetric", restart: true });
assert(switched.ok, "laboratory mock can switch engine");
labPicker.render(lab.getState());
assert(lab.getState().document.engine === "volumetric", "the picker is rendered in the laboratory");
assert((labPicker.element.querySelector('[data-testid="scene-history-hint"]') as HTMLElement).textContent?.includes("n’a pas d’historique"), "laboratory has no undo history");
const ten = labPicker.element.querySelector('[data-testid="scene-ten"]') as HTMLButtonElement;
const gel = labPicker.element.querySelector('[data-testid="scene-lab"]') as HTMLButtonElement;
assert(ten.disabled, "a ten-letter scene is not offered in the laboratory");
assert((labPicker.element.querySelector('[data-testid="scene-mascots"]') as HTMLButtonElement).disabled, "eight mascots are not offered in the laboratory");
assert(ten.title.includes("limite"), "the laboratory limit is explained");
assert(!gel.disabled, "GEL remains offered in the laboratory");
const labBefore = snapshot(lab.getState().document);
ten.click();
await flush();
assert(snapshot(lab.getState().document) === labBefore, "clicking a blocked laboratory scene does not truncate or replace");
assert(lab.getState().document.objects.length === 1, "the laboratory scene is not truncated to fit");
gel.click();
await flush();
labPicker.render(lab.getState());
assert(snapshot(lab.getState().document) === snapshot(sceneForUI("lab")!), "GEL loads the laboratory demonstration");
assert(lab.getState().document.objects.length === 3, "GEL keeps three objects");
labPicker.dispose();

console.log(`verify-ui-scenes: ${assertions} assertions passed`);
