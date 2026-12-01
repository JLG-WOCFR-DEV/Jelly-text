import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { createDefaultDocument, createJellyApp, createMockApp, MockJellyRuntime, RECIPES } from "../src/app/index.ts";
import { mountRecipePicker } from "../src/ui/recipe-picker.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const { app, adapter } = createMockApp();
const dispatched: string[] = [];
const picker = mountRecipePicker(app, {
  run: async (command) => {
    dispatched.push(command.type);
    return app.dispatch(command);
  },
});
document.body.append(picker.element);
picker.render(app.getState());

const status = picker.element.querySelector('[data-testid="recipe-status"]') as HTMLElement;
const target = picker.element.querySelector('[data-testid="recipe-target"]') as HTMLElement;
const restore = picker.element.querySelector('[data-testid="restore-recipe"]') as HTMLButtonElement;
const cards = Object.fromEntries(
  RECIPES.map((recipe) => [
    recipe.id,
    picker.element.querySelector(`[data-testid="recipe-${recipe.id}"]`) as HTMLButtonElement,
  ]),
);

assert(target.textContent === "Matière des prochains objets", "without selection the picker targets future objects");
assert(status.textContent === "Gelée", "the default named recipe is Gelée");
assert(cards.jelly?.getAttribute("aria-checked") === "true", "Gelée is selected by default");
assert(!picker.element.querySelector("img"), "missing Codex thumbnails stay without a photographic img");
assert(
  picker.element.querySelectorAll('[data-preview="neutral"]').length === RECIPES.length,
  "each recipe has a neutral preview",
);
for (const recipe of RECIPES) {
  const card = cards[recipe.id]!;
  const name = card.querySelector(".recipe-name");
  const description = card.querySelector(".recipe-description");
  assert(
    name?.textContent === recipe.label && description?.textContent === recipe.description,
    `${recipe.label} reads name and description from the registry`,
  );
  assert(
    card.getAttribute("aria-label") === `${recipe.label}. ${recipe.description}`,
    `${recipe.label} exposes its registry copy to assistive tech`,
  );
}

const blobId = app.getState().document.objects[0]!.id;
await app.dispatch({ type: "select", ids: [blobId] });
picker.render(app.getState());
assert(
  target.textContent === "Matière des objets sélectionnés",
  "with a selection the picker names the current objects",
);

async function choose(id: (typeof RECIPES)[number]["id"]): Promise<void> {
  cards[id]!.click();
  await flush();
  picker.render(app.getState());
}

const camera = JSON.stringify(app.getState().document.camera);
const geometry = JSON.stringify(app.getState().document.objects[0]!.geometry);
const hybridRecipes = RECIPES.filter((recipe) => recipe.engines.includes("hybrid"));
for (const recipe of hybridRecipes) {
  await choose(recipe.id);
  const object = app.getState().document.objects[0]!;
  assert(object.recipeId === recipe.id, `${recipe.label} applies to the selection`);
  assert(
    JSON.stringify(object.parameters) === JSON.stringify(recipe.parameters),
    `${recipe.label} copies registry parameters rather than local constants`,
  );
  assert(JSON.stringify(object.geometry) === geometry, `${recipe.label} does not change geometry`);
  assert(JSON.stringify(app.getState().document.camera) === camera, `${recipe.label} does not change framing`);
}

const flavorBefore = app.getState().document.objects[0]!.flavor;
const recipeBeforeColor = app.getState().document.objects[0]!.recipeId;
await app.dispatch({ type: "setColor", flavor: "strawberry" });
picker.render(app.getState());
assert(app.getState().document.objects[0]!.flavor !== flavorBefore, "color actually changes");
assert(
  app.getState().document.objects[0]!.recipeId === recipeBeforeColor,
  "a color change does not mark the material custom",
);
assert(status.textContent !== "Personnalisé", "the picker stays on the named recipe after a color change");

await app.dispatch({ type: "setParameter", id: "softness", value: 0.22 });
picker.render(app.getState());
assert(app.getState().document.objects[0]!.recipeId === "custom", "editing a parameter marks the material custom");
assert(status.textContent === "Personnalisé", "custom is a distinct status");
assert(
  cards.syrup?.getAttribute("aria-checked") !== "true" && cards.jelly?.getAttribute("aria-checked") !== "true",
  "no named recipe stays selected while custom",
);

const customSoftness = app.getState().document.objects[0]!.parameters.softness;
restore.click();
await flush();
picker.render(app.getState());
assert(
  app.getState().document.objects[0]!.recipeId === recipeBeforeColor,
  "restore reapplies the last named recipe id",
);
assert(
  app.getState().document.objects[0]!.parameters.softness !== customSoftness,
  "restore writes the recipe parameters back",
);
assert(
  JSON.stringify(app.getState().document.objects[0]!.geometry) === geometry,
  "restore still leaves geometry alone",
);

await app.dispatch({ type: "addText", text: "AB" });
const letters = app
  .getState()
  .document.objects.filter((object) => object.char !== "blob")
  .map((object) => object.id);
await app.dispatch({ type: "select", ids: [letters[0]!] });
await app.dispatch({ type: "applyRecipe", recipeId: "bonbon" });
await app.dispatch({ type: "select", ids: [letters[1]!] });
await app.dispatch({ type: "applyRecipe", recipeId: "slime" });
await app.dispatch({ type: "select", ids: letters });
picker.render(app.getState());
assert(status.textContent === "Plusieurs matières", "a mixed selection is labeled distinctly from custom");
assert(
  [...picker.element.querySelectorAll('[role="radio"]')].every((card) => card.getAttribute("aria-checked") !== "true"),
  "mixed selection checks no recipe",
);
assert(restore.disabled, "restore stays off while several recipes are selected");

const customScene = createDefaultDocument();
customScene.objects[0]!.recipeId = "custom";
customScene.objects[0]!.parameters.softness = 0.11;
customScene.defaults.recipeId = "custom";
await app.dispatch({ type: "loadScene", scene: customScene });
await app.dispatch({ type: "select", ids: [customScene.objects[0]!.id] });
picker.render(app.getState());
assert(status.textContent === "Personnalisé", "a loaded custom scene shows Personnalisé");

adapter.rejectNextApply("Recette refusée.");
await choose("bonbon");
assert(app.getState().document.objects[0]!.recipeId === "custom", "a refusal keeps the accepted custom material");
assert(cards.bonbon?.getAttribute("aria-checked") !== "true", "the refused recipe is not left selected");

app.reportSimulation({ status: "busy" });
picker.render(app.getState());
assert(RECIPES.every((recipe) => cards[recipe.id]!.disabled) && restore.disabled, "recipe commands disable while busy");
app.reportSimulation({ status: "ready" });
picker.render(app.getState());

picker.dispose();

const labDocument = createDefaultDocument();
const labRuntime = new MockJellyRuntime(labDocument, ["hybrid", "volumetric"]);
const lab = createJellyApp(labRuntime, labDocument);
const labPicker = mountRecipePicker(lab, { run: (command) => lab.dispatch(command) });
document.body.append(labPicker.element);
await lab.dispatch({ type: "setEngine", engine: "volumetric", restart: true });
const labBlob = lab.getState().document.objects[0]!.id;
await lab.dispatch({ type: "select", ids: [labBlob] });
labPicker.render(lab.getState());

const labCards = Object.fromEntries(
  RECIPES.map((recipe) => [
    recipe.id,
    labPicker.element.querySelector(`[data-testid="recipe-${recipe.id}"]`) as HTMLButtonElement,
  ]),
);
const labRestore = labPicker.element.querySelector('[data-testid="restore-recipe"]') as HTMLButtonElement;
assert(labRestore.textContent === "Repartir avec cette recette", "laboratory restore asks for an explicit restart");
assert(labCards.bonbon!.disabled && labCards.slime!.disabled, "hybrid-only recipes are disabled in the laboratory");
assert(!labCards.jelly!.disabled && !labCards.syrup!.disabled, "Gelée and Sirop stay available in the laboratory");

const beforeVolumetric = lab.getState().document.objects[0]!.recipeId;
labCards.bonbon!.click();
await flush();
labPicker.render(lab.getState());
assert(lab.getState().document.objects[0]!.recipeId === beforeVolumetric, "an incompatible recipe is not applied");

labCards.syrup!.click();
await flush();
labPicker.render(lab.getState());
assert(
  lab.getState().document.objects[0]!.recipeId === beforeVolumetric,
  "laboratory selection waits for an explicit restart",
);
assert(labCards.syrup!.getAttribute("aria-checked") === "true", "the pending laboratory recipe is previewed");

labRestore.click();
await flush();
labPicker.render(lab.getState());
assert(lab.getState().document.objects[0]!.recipeId === "syrup", "repartir applies the pending recipe with restart");

labCards.jelly!.click();
await flush();
const escape = new MiniEvent("keydown", { bubbles: true, key: "Escape" });
assert(labPicker.cancelDraft() === true, "escape cancels a laboratory draft");
void escape;
labPicker.render(lab.getState());
assert(lab.getState().document.objects[0]!.recipeId === "syrup", "cancelling the draft leaves the accepted recipe");
assert(labCards.syrup!.getAttribute("aria-checked") === "true", "the accepted recipe is shown again after cancel");

console.log(`verify-ui-recipes: ${assertions} assertions passed`);
