import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { createDefaultDocument, createJellyApp, createMockApp, MockJellyRuntime } from "../src/app/index.ts";
import { mountSelectionActions } from "../src/ui/selection-actions.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const { app } = createMockApp();
const ui = mountSelectionActions(app, { run: (command) => app.dispatch(command) });
document.body.append(ui.element);
const unsubscribe = app.subscribe((state) => ui.render(state));
ui.render(app.getState());

const duplicate = ui.element.querySelector('[data-testid="duplicate-selection"]') as HTMLButtonElement;
const remove = ui.element.querySelector('[data-testid="delete-selection"]') as HTMLButtonElement;
const recenter = ui.element.querySelector('[data-testid="recenter-selection"]') as HTMLButtonElement;
const align = ui.element.querySelector('[data-testid="align-selection"]') as HTMLButtonElement;
const undo = ui.element.querySelector('[data-testid="selection-undo"]') as HTMLButtonElement;
const redo = ui.element.querySelector('[data-testid="selection-redo"]') as HTMLButtonElement;

assert(duplicate && remove && recenter && align && undo && redo, "selection actions mount");
assert(duplicate.disabled, "duplicate needs a selection");
assert(remove.disabled, "delete stays off when there is no letter");
assert(!recenter.disabled, "recenter acts on the whole scene");
assert(align.disabled, "align needs two selected objects");
assert(undo.disabled && redo.disabled, "history starts empty");
assert(undo.title === "Rien à annuler", "empty undo is explained");

await app.dispatch({ type: "addText", text: "AB" });
await flush();
ui.render(app.getState());
const letters = () => app.getState().document.objects.filter((object) => object.char !== "blob");
const ids = () => letters().map((object) => object.id);
assert(letters().length === 2, "AB adds two letters");
assert(!remove.disabled, "without selection, delete still offers the last letter");
assert(duplicate.disabled, "duplicate stays off until something is selected");

await app.dispatch({ type: "select", ids: ids() });
ui.render(app.getState());
assert(!duplicate.disabled, "duplicate enables with a selection");
assert(!align.disabled, "align enables with two selected objects");
assert(duplicate.title.includes("sélectionnés"), "duplicate help names the selection");

const beforeDuplicate = app.getState().document.objects.length;
duplicate.click();
await flush();
assert(app.getState().document.objects.length === beforeDuplicate + 2, "duplicate copies the selection");
assert(app.getState().history.undoLabel === "Dupliquer", "duplicate is one history entry");
assert(!undo.disabled, "undo enables after duplicate");
assert(undo.title === "Annuler : Dupliquer", "undo uses the history label");

undo.click();
await flush();
assert(app.getState().document.objects.length === beforeDuplicate, "undo restores the pre-duplicate scene");
assert(!redo.disabled, "redo becomes available after undo");
assert(redo.title === "Rétablir : Dupliquer", "redo uses the history label");
redo.click();
await flush();
assert(app.getState().document.objects.length === beforeDuplicate + 2, "redo restores the copies");

await app.dispatch({ type: "undo" });
await app.dispatch({ type: "select", ids: ids() });
const first = letters()[0]!;
await app.dispatch({
  type: "moveObjects",
  positions: [{ id: first.id, position: [first.position[0], 0.31, first.position[2]] }],
});
await app.dispatch({ type: "select", ids: ids() });
ui.render(app.getState());
const ys = () => letters().map((object) => object.position[1]);
const beforeAlign = ys().join(",");
assert(new Set(ys()).size > 1, "letters start at different heights before align");
align.click();
await flush();
assert(new Set(ys()).size === 1, "align puts selected letters on the same height");
assert(app.getState().history.undoLabel === "Aligner", "align is one history entry");
undo.click();
await flush();
assert(ys().join(",") === beforeAlign, "undo restores positions after align");

await app.dispatch({ type: "select", ids: ids() });
ui.render(app.getState());
const beforeDelete = letters().length;
remove.click();
await flush();
assert(letters().length === 0, "delete removes the two selected letters");
assert(
  app.getState().document.objects.some((object) => object.char === "blob"),
  "delete keeps the drop",
);
undo.click();
await flush();
assert(letters().length === beforeDelete, "undo restores the deleted letters");

await app.dispatch({ type: "select", ids: ids() });
ui.render(app.getState());
assert(!duplicate.disabled, "duplicate is available again after undo");
const transaction = app.beginTransaction("Glisser");
ui.render(app.getState());
assert(undo.disabled && redo.disabled, "history stays off during a transaction");
assert(duplicate.disabled, "scene edits wait for the transaction");
await app.cancelTransaction(transaction);
ui.render(app.getState());
assert(!duplicate.disabled, "duplicate returns after the transaction");

await app.dispatch({ type: "select", ids: [] });
ui.render(app.getState());
assert(duplicate.disabled, "clearing the selection disables duplicate");
assert(align.disabled, "clearing the selection disables align");

app.reportSimulation({ status: "busy" });
ui.render(app.getState());
assert(duplicate.disabled && remove.disabled && undo.disabled, "busy disables selection actions");
app.reportSimulation({ status: "ready" });
ui.render(app.getState());

const field = document.createElement("textarea");
document.body.append(field);
field.focus();
field.value = "AB";
field.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "z", metaKey: true }) as unknown as Event);
assert(letters().length === beforeDelete, "the panel does not steal editable-field shortcuts");

unsubscribe();
ui.dispose();
assert(ui.element.childNodes.length === 0, "dispose clears the actions");

const volumetricDocument = createDefaultDocument();
volumetricDocument.engine = "volumetric";
const volumetric = createJellyApp(new MockJellyRuntime(volumetricDocument, ["volumetric"]), volumetricDocument);
const noHistory = mountSelectionActions(volumetric, { run: (command) => volumetric.dispatch(command) });
noHistory.render(volumetric.getState());
const volumetricUndo = noHistory.element.querySelector('[data-testid="selection-undo"]') as HTMLButtonElement;
assert(volumetricUndo.disabled, "an engine without history keeps undo off");
assert(volumetric.getCapabilities().history === false, "the volumetric mock has no history");
noHistory.dispose();

console.log(`verify-ui-selection: ${assertions} assertions passed`);
