import { installMiniDom } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createDefaultDocument,
  decodeScene,
  encodeScene,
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

const requiredLines = [
  "Un visage à déplacer, malaxer et faire rebondir.",
  "Le mot JELLY, pour lire les formes et les rapprocher.",
  "Une goutte seule, à éclairer et à étirer.",
  "Deux lettres qui se touchent",
  "ZQSD marche",
  "Approche le personnage sur le côté d’une lettre.",
  "Monte la rampe",
  "Huit visages, pour la charge",
  "Trois lettres GEL",
];

const { app } = createMockApp();
const picker = mountScenePicker(app, { run: (command) => app.dispatch(command) });
document.body.append(picker.element);
picker.render(app.getState());

assert(
  picker.element.querySelector('[data-testid="scene-replace-warning"]')?.textContent?.includes("remplace"),
  "loading warns that the current composition is replaced",
);
assert(spoken(picker.element).includes("Annuler"), "hybrid undo is explained");
assert(!picker.element.querySelector("img"), "missing Codex thumbnails stay without a photographic img");
for (const line of requiredLines) {
  assert(spoken(picker.element).includes(line), `scene catalog includes ${line}`);
}
const discoveryIds = [...picker.element.querySelectorAll('[data-testid="scene-discovery"] button')].map(
  (node) => (node as HTMLElement).dataset.scene,
);
assert(
  discoveryIds.slice(0, 7).join() === "mascot,town,river,plunge,duo,jelly,blob" &&
    discoveryIds.includes("squeeze") &&
    discoveryIds.includes("shapes"),
  "the living-room basin follows the mascot; the family and narrow passage stay exposed",
);
const tests = picker.element.querySelector('[data-testid="scene-tests"]') as HTMLElement;
const testsToggle = picker.element.querySelector('[data-testid="scene-tests-toggle"]') as HTMLButtonElement;
assert(tests.hidden && tests.inert && testsToggle.getAttribute("aria-expanded") === "false", "load tests start folded");
assert(
  !!tests.querySelector('[data-testid="scene-ten"]')?.closest("[hidden]"),
  "folded tests stay out of the tab order",
);
testsToggle.click();
assert(!tests.hidden && testsToggle.getAttribute("aria-expanded") === "true", "the tests section opens");
assert(
  UI_SCENES.every((fixture) => picker.element.querySelector(`[data-testid="scene-${fixture.id}"]`)),
  "every Codex UI scene has a card",
);
assert(sceneForUI("unknown-fixture") === null, "an unknown fixture does not become a document");
const oneMascot = sceneForUI("mascot");
const duo = sceneForUI("duo");
assert(
  duo?.objects.length === 2 &&
    duo.objects.every((object) => object.mascot) &&
    duo.objects[0]?.id !== duo.objects[1]?.id,
  "Duo has two independent mascot identities",
);
assert(
  duo?.fusionMode === "contact" &&
    duo.objects[0]?.recipeId === "jelly" &&
    duo.objects[1]?.recipeId === "bonbon" &&
    duo.objects[0]?.flavor !== duo.objects[1]?.flavor,
  "Duo keeps two colors and distinct materials, and lets them become a chimera",
);
assert(
  duo !== null && duo.objects[0]?.parameters.softness !== duo.objects[1]?.parameters.softness,
  "Duo uses real recipe parameters rather than a cosmetic label",
);
assert(
  oneMascot?.objects.length === 1 && oneMascot.objects[0]?.mascot === true && oneMascot.quality === "high",
  "one-mascot demo is a high-quality hybrid drop",
);
assert(
  oneMascot?.floor === "salon" && oneMascot.light.preset === "soft",
  "the hero rests on the salon wood floor under soft light",
);
// A demonstration upgrade must never migrate a user's saved presentation.
const savedStudio = {
  ...oneMascot!,
  name: "Mascotte · Studio bleu",
  floor: "wood" as const,
  camera: {
    position: [0.06, 0.07, 0.13] as [number, number, number],
    target: [0, 0.04, 0] as [number, number, number],
  },
  light: { preset: "custom" as const, azimuth: 71, elevation: 28, intensity: 1.2 },
};
assert(
  snapshot(decodeScene(encodeScene(savedStudio))) === snapshot(savedStudio),
  "saved Studio bleu keeps its floor, custom light and camera",
);
const fusion = sceneForUI("fusion");
assert(
  fusion?.floor === "plain" &&
    fusion.objects.filter((object) => object.mascot).length === 1 &&
    fusion.objects.filter((object) => object.char !== "blob").length === 2,
  "the fusion scene is a mineral mascot with two letters",
);
const garden = sceneForUI("garden");
const squeeze = sceneForUI("squeeze");
assert(
  squeeze?.objects.filter((object) => object.prop === "post").length === 2 && squeeze.fusionMode === "off",
  "the passage demo contains two posts without fusion",
);
assert(
  picker.element.querySelector('[data-testid="scene-squeeze"]') !== null,
  "the passage is available in the scene picker",
);
assert(
  garden?.floor === "plain" &&
    garden.objects.some((object) => object.prop === "ramp") &&
    garden.objects.filter((object) => object.prop).length === 5,
  "the garden keeps its ramp and stones",
);
assert(oneMascot?.objects[0]?.flavor === "blueberry", "the témoin is blueberry");
const eightMascots = sceneForUI("mascots");
assert(
  eightMascots?.objects.length === 8 && eightMascots.objects.every((object) => object.mascot === true),
  "eight-mascot demo keeps eight identities",
);

const before = snapshot(app.getState().document);
const oo = picker.element.querySelector('[data-testid="scene-oo"]') as HTMLButtonElement;
const expectedOo = sceneForUI("oo");
assert(expectedOo !== null, "OO fixture converts to a v1 document");
assert(new Set(expectedOo!.objects.map((object) => object.flavor)).size >= 2, "OO carries at least two colors");
oo.click();
await flush();
picker.render(app.getState());
assert(snapshot(app.getState().document) === snapshot(expectedOo!), "OO loads the represented document");
assert(
  app.getState().document.objects.length === expectedOo!.objects.length,
  "loaded object count matches the fixture",
);
assert(
  (picker.element.querySelector('[data-testid="scene-current"]') as HTMLElement).textContent?.includes(
    expectedOo!.name,
  ),
  "the current composition names the loaded scene",
);
assert(oo.classList.contains("is-selected"), "the loaded card is marked current");
assert(app.getState().simulation.paused === true, "loading pauses the studio");

await app.dispatch({ type: "undo" });
picker.render(app.getState());
assert(snapshot(app.getState().document) === before, "hybrid undo restores the previous composition");
assert(!oo.classList.contains("is-selected"), "undo leaves the demo card");

oo.click();
await flush();
await app.dispatch({ type: "addText", text: "Z" });
assert(
  app.getState().document.objects.some((object) => object.char === "Z"),
  "the loaded scene can still be edited",
);
await app.dispatch({ type: "reset" });
picker.render(app.getState());
assert(snapshot(app.getState().document) === snapshot(expectedOo!), "reset returns to the loaded demonstration");

for (const fixture of UI_SCENES) {
  const card = picker.element.querySelector(`[data-testid="scene-${fixture.id}"]`) as HTMLButtonElement;
  card.click();
  await flush();
  const expected = sceneForUI(fixture.id);
  assert(expected !== null, `${fixture.id} converts`);
  assert(
    snapshot(app.getState().document) === snapshot(expected!),
    `${fixture.id} loads exactly the represented scene`,
  );
}

const beforeRefused = snapshot(app.getState().document);
const refused = await app.dispatch({ type: "loadScene", scene: { format: "not-jelly", version: 9 } });
assert(!refused.ok && refused.code === "invalid-value", "an invalid fixture is refused");
assert(snapshot(app.getState().document) === beforeRefused, "a refused load leaves the current scene intact");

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
assert(
  (labPicker.element.querySelector('[data-testid="scene-history-hint"]') as HTMLElement).textContent?.includes(
    "n’a pas d’historique",
  ),
  "laboratory has no undo history",
);
const ten = labPicker.element.querySelector('[data-testid="scene-ten"]') as HTMLButtonElement;
const gel = labPicker.element.querySelector('[data-testid="scene-lab"]') as HTMLButtonElement;
assert(ten.disabled, "a ten-letter scene is not offered in the laboratory");
assert(
  (labPicker.element.querySelector('[data-testid="scene-mascots"]') as HTMLButtonElement).disabled,
  "eight mascots are not offered in the laboratory",
);
assert(ten.title.includes("limite"), "the laboratory limit is explained");
assert(!gel.disabled, "GEL remains offered in the laboratory");
const labBefore = snapshot(lab.getState().document);
ten.click();
await flush();
assert(
  snapshot(lab.getState().document) === labBefore,
  "clicking a blocked laboratory scene does not truncate or replace",
);
assert(lab.getState().document.objects.length === 1, "the laboratory scene is not truncated to fit");
gel.click();
await flush();
labPicker.render(lab.getState());
assert(snapshot(lab.getState().document) === snapshot(sceneForUI("lab")!), "GEL loads the laboratory demonstration");
assert(lab.getState().document.objects.length === 3, "GEL keeps three objects");
labPicker.dispose();

console.log(`verify-ui-scenes: ${assertions} assertions passed`);
