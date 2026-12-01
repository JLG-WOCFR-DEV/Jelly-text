import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();
import { createJellyApp, createDefaultDocument, MockJellyRuntime } from "../src/app/index.ts";
import { mountMascotPanel } from "../src/ui/mascot-panel.ts";
import { expressionBoard, tongueReveal, cheekWarmth } from "../src/graphics/expression.ts";

let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
async function flush() {
  for (let i = 0; i < 50; i++) await Promise.resolve();
}
const documentState = createDefaultDocument();
const app = createJellyApp(new MockJellyRuntime(documentState, ["hybrid", "volumetric"]), documentState);
let bounces = 0;
let bouncedIds: string[] = [];
let currentMode = "move";
let extraBusy = false;
const panel = mountMascotPanel(app, {
  run: (command) => app.dispatch(command),
  extraBusy: () => extraBusy,
  onBounce: () => {
    bounces++;
    bouncedIds = [...app.getState().presentation.selection];
  },
  onModeChange: (mode) => {
    currentMode = mode;
    panel.setMode(mode);
  },
});
document.body.append(panel.element);
const stop = app.subscribe((state) => panel.render(state));
panel.render(app.getState());
const button = (id: string) => panel.element.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const choose = panel.element.querySelector('[data-testid="mascot-target"]') as HTMLSelectElement;
const reaction = panel.element.querySelector('[data-testid="mascot-reaction"]')!;
assert(
  button("mascot-bounce").disabled && button("mascot-explore").disabled,
  "empty scenes cannot play with a missing mascot",
);
assert(!button("mascot-add").disabled, "empty state offers the actual add action");
button("mascot-add").click();
await flush();
const first = app.getState().document.objects.find((object) => object.mascot)!.id;
assert(choose.value === first && !button("mascot-bounce").disabled, "adding creates and targets a real mascot");
const shape = panel.element.querySelector('[data-testid="mascot-shape"]') as HTMLSelectElement;
shape.value = "bunny";
shape.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
assert(
  app.getState().document.objects.find((object) => object.id === first)!.mascotShape === "bunny",
  "the shape control edits the selected live mascot",
);
await app.dispatch({ type: "undo" });
assert(shape.value === "ghost", "undo restores the default ghost in both document and control");
button("mascot-add").click();
await flush();
const second = app.getState().document.objects.filter((object) => object.mascot)[1]!.id;
assert(
  choose.value === second && choose.querySelectorAll("option").length === 2,
  `new mascots retain independent selectable identities (picker=${choose.value}, second=${second}, options=${choose.querySelectorAll("option").length})`,
);
choose.value = first;
choose.dispatchEvent(new MiniEvent("change") as unknown as Event);
await flush();
assert(app.getState().presentation.selection.join() === first, "target picker selects the chosen identity");
await app.dispatch({ type: "addText", text: "A" });
button("mascot-bounce").click();
await flush();
assert(bounces === 1 && bouncedIds.join() === first, "a mascot rebound excludes unrelated selected letters");
await app.dispatch({ type: "select", ids: [second] });
button("mascot-bounce").click();
await flush();
assert(bounces === 2 && bouncedIds.join() === second, "rebound respects the selected mascot");
panel.setFaces([
  { id: first, situation: "grab" },
  { id: second, situation: "joy" },
]);
assert(reaction.textContent?.startsWith("Joie"), "reaction reports the selected body's actual situation");
await app.dispatch({ type: "setPaused", paused: true });
assert(reaction.textContent === "Joie · en pause", "a frozen expression clearly reports pause");
const staticMark = panel.element.querySelector("svg")!.innerHTML;
panel.setFaces([
  { id: first, situation: "grab" },
  { id: second, situation: "joy" },
]);
assert(panel.element.querySelector("svg")!.innerHTML === staticMark, "identical frame reports retain the same markup");
app.reportSimulation({ status: "busy" });
assert(button("mascot-bounce").disabled && button("mascot-add").disabled, "operations gate play and insertion");
button("mascot-bounce").click();
await flush();
assert(bounces === 2, "programmatic busy click also respects the gate");
app.reportSimulation({ status: "ready" });
const tx = app.beginTransaction("Geste");
assert(button("mascot-bounce").disabled && choose.disabled, "a gesture protects its target identity");
await app.commitTransaction(tx);
extraBusy = true;
panel.render(app.getState());
assert(button("mascot-explore").disabled, "external GPU work also gates mascot play");
extraBusy = false;
panel.render(app.getState());
assert(!button("mascot-deform"), "the panel no longer offers a separate stretch tool");
button("mascot-explore").click();
await flush();
assert(
  currentMode === "explore" && choose.disabled && button("mascot-bounce").disabled,
  "explore protects the chosen mascot and disables competing actions",
);
const exploreTx = app.beginTransaction("Explorer");
assert(
  !button("mascot-explore").disabled && button("mascot-explore").textContent === "Quitter la mascotte",
  "exploration can be exited during its own transaction",
);
button("mascot-explore").click();
await flush();
assert(currentMode === "move", "exit restores the move tool");
await app.commitTransaction(exploreTx);
const laboratory = structuredClone(app.getState().document);
laboratory.engine = "volumetric";
laboratory.objects = [];
laboratory.text = "";
const loaded = await app.dispatch({ type: "loadScene", scene: laboratory });
assert(loaded.ok, "laboratory test uses an available engine and a valid document");
assert(
  button("mascot-add").disabled && button("mascot-explore").disabled,
  "volumetric mode does not promise an attached face",
);
assert(
  panel.element.querySelector('[data-testid="mascot-play-hint"]')!.textContent?.includes("moteur standard"),
  "unsupported mode explains how to recover",
);
const poses = expressionBoard();
assert(poses.joy.mouthOpen > 0.6 && poses.joy.eyeOpen < 0.4, "joy has a clear open grin and smiling eyes");
assert(
  tongueReveal(poses.joy) > 0.5 && tongueReveal(poses.grab) === 0 && tongueReveal(poses.rest) === 0,
  "tongue belongs to the happy opening, never effort or a closed mouth",
);
assert(cheekWarmth(poses.joy) > cheekWarmth(poses.impact), "blush follows the smile");
stop();
panel.dispose();
assert(!document.body.contains(panel.element), "dispose removes the panel and its board");
console.log(`verify-ui-mascot: ${assertions} assertions passed`);
