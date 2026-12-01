import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();
import { createMockApp, encodeScene } from "../src/app/index.ts";
import { DRAFT_KEY, readDraft, watchDraft, type DraftStatus } from "../src/services/draft.ts";
import { mountObjectList } from "../src/ui/object-list.ts";
import { mountPositionEditor } from "../src/ui/position-editor.ts";
import { mountEditorShortcuts } from "../src/ui/editor-shortcuts.ts";
import { mountToolbar } from "../src/ui/toolbar.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
async function flush() {
  for (let i = 0; i < 40; i++) await Promise.resolve();
}
const { app } = createMockApp();
let stored: string | null = null;
let writes = 0;
let failing = false;
const storage = {
  getItem(key: string) {
    assert(key === DRAFT_KEY, "draft uses an isolated key");
    return stored;
  },
  setItem(key: string, value: string) {
    if (failing) throw new Error("QuotaExceededError");
    assert(key === DRAFT_KEY, "draft does not touch the library");
    stored = value;
    writes++;
  },
};
const statuses: DraftStatus[] = [];
const draft = watchDraft(app, { storage, delay: 0, onStatus: (status) => statuses.push(status) });
assert(writes === 0, "opening the app does not overwrite an earlier session");
await app.dispatch({ type: "addText", text: "AB" });
assert(statuses.at(-1) === "pending", "a committed edit marks the draft pending");
draft.flush();
assert(readDraft(storage)?.text === "AB", "a complete composition can be restored");
assert(statuses.at(-1) === "saved", "success is reported only after the write");
const previous = stored;
const count = writes;
app.reportSimulation({ time: 10 });
await app.dispatch({ type: "select", ids: [] });
draft.flush();
assert(writes === count, "clock and selection updates do not write drafts");
const transaction = app.beginTransaction("Glisser");
await app.dispatch({ type: "setColor", flavor: "strawberry" });
draft.flush(true);
assert(stored === previous, "an unfinished gesture cannot replace a recoverable draft");
await app.cancelTransaction(transaction);
draft.flush();
assert(readDraft(storage)?.defaults.flavor !== "strawberry", "a cancelled gesture is not persisted");
await app.dispatch({ type: "setColor", flavor: "strawberry" });
failing = true;
draft.flush();
assert(
  statuses.at(-1) === "unavailable" && stored === previous,
  "storage failure preserves the previous draft and is visible",
);
failing = false;
draft.flush();
assert(readDraft(storage)?.defaults.flavor === "strawberry", "failed storage can be retried");
assert(readDraft({ getItem: () => "{ broken", setItem() {} }) === undefined, "invalid JSON is never restored");
assert(
  readDraft({ getItem: () => JSON.stringify({ format: "jelly-text", version: 999 }), setItem() {} }) === undefined,
  "unknown document versions are rejected",
);
assert(
  readDraft({
    getItem() {
      throw new Error("denied");
    },
    setItem() {},
  }) === undefined,
  "denied storage does not prevent startup",
);
assert(readDraft(null) === undefined, "startup works without browser storage");
await app.dispatch({ type: "renameScene", name: "Brouillon repris" });
const idleGesture = app.beginTransaction("Geste sans déplacement");
const beforeDeferred = writes;
draft.flush();
assert(writes === beforeDeferred, "pending save waits while a gesture is active");
await app.commitTransaction(idleGesture);
await new Promise((resolve) => setTimeout(resolve, 10));
assert(readDraft(storage)?.name === "Brouillon repris", "a save deferred by an unchanged gesture resumes when it ends");

const objects = mountObjectList(app, { run: (command) => app.dispatch(command) });
const position = mountPositionEditor(app, { run: (command) => app.dispatch(command) });
document.body.append(objects.element, position.element);
const stopRender = app.subscribe((state) => {
  objects.render(state);
  position.render(state);
});
const button = (root: HTMLElement, id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const letters = () => app.getState().document.objects.filter((object) => object.char !== "blob");
const firstId = letters()[0]!.id;
const secondId = letters()[1]!.id;
button(objects.element, `object-${firstId}`).click();
await flush();
assert(
  app.getState().presentation.selection.join() === firstId,
  "the object list selects a hidden or visible letter by ID",
);
const additive = new MiniEvent("click");
Object.assign(additive, { shiftKey: true });
button(objects.element, `object-${secondId}`).dispatchEvent(additive as unknown as Event);
await flush();
assert(app.getState().presentation.selection.length === 2, "Shift-click adds to selection");
assert(
  button(objects.element, `object-${firstId}`).getAttribute("aria-pressed") === "true",
  "list selection is accessible",
);
const search = objects.element.querySelector('[data-testid="object-search"]') as HTMLInputElement;
search.value = "lettre b";
search.dispatchEvent(new MiniEvent("input") as unknown as Event);
assert(
  button(objects.element, `object-${firstId}`).hidden && !button(objects.element, `object-${secondId}`).hidden,
  "object search filters by name",
);
assert(button(objects.element, `object-${firstId}`).inert, "filtered objects leave the tab order");
search.value = "";
search.dispatchEvent(new MiniEvent("input") as unknown as Event);

const originals = letters().map((object) => [...object.position]);
const x = position.element.querySelector('[data-testid="position-x"]') as HTMLInputElement;
const y = position.element.querySelector('[data-testid="position-y"]') as HTMLInputElement;
const z = position.element.querySelector('[data-testid="position-z"]') as HTMLInputElement;
assert(Number(y.value) === 18, "positions are displayed in centimeters");
x.value = "25";
x.dispatchEvent(new MiniEvent("input") as unknown as Event);
const form = x.closest("form")!;
form.dispatchEvent(new MiniEvent("submit") as unknown as Event);
await flush();
const moved = letters().map((object) => object.position);
assert(Math.abs((moved[0]![0] + moved[1]![0]) / 2 - 0.25) < 1e-9, "numeric input moves the group center");
assert(
  Math.abs(moved[1]![0] - moved[0]![0] - (originals[1]![0]! - originals[0]![0]!)) < 1e-9,
  "numeric group editing keeps relative spacing",
);
assert(app.getState().simulation.paused, "position edits leave the composition stable");
assert(app.getState().history.undoLabel === "Déplacer", "group positioning is a single undo step");
await app.dispatch({ type: "undo" });
assert(
  JSON.stringify(letters().map((object) => object.position)) === JSON.stringify(originals),
  "undo restores all group coordinates",
);
x.value = "";
x.dispatchEvent(new MiniEvent("input") as unknown as Event);
assert(button(position.element, "apply-position").disabled, "empty coordinates cannot be applied");
button(position.element, "discard-position").click();
await flush();
assert(x.value !== "", "discard restores the current coordinates");
x.value = "1001";
x.dispatchEvent(new MiniEvent("input") as unknown as Event);
assert(button(position.element, "apply-position").disabled, "out of range coordinates cannot be applied");
button(position.element, "discard-position").click();
await flush();
assert(z.value === "0", "unmodified axes are retained");

let exploring = false;
let saves = 0;
const stopKeys = mountEditorShortcuts(app, {
  run: (command) => app.dispatch(command),
  save: () => {
    saves++;
    draft.flush(true);
  },
  isExploring: () => exploring,
});
const key = (value: string, shiftKey = false) => {
  const event = new MiniEvent("keydown", { key: value, metaKey: true });
  Object.assign(event, { shiftKey });
  window.dispatchEvent(event as unknown as Event);
  return event;
};
assert(key("a").defaultPrevented, "select-all suppresses browser page selection");
await flush();
assert(
  app.getState().presentation.selection.length === app.getState().document.objects.length,
  "Cmd+A selects scene objects",
);
const beforeDuplicate = app.getState().document.objects.length;
key("d");
await flush();
assert(app.getState().document.objects.length === beforeDuplicate * 2, "Cmd+D duplicates selected objects");
key("s");
assert(
  saves === 1 && readDraft(storage)?.objects.length === app.getState().document.objects.length,
  "Cmd+S saves the current composition without adding library copies",
);
key("e", true);
await flush();
assert(app.getState().presentation.panel === "export", "Cmd+Shift+E opens the actual export panel");
search.focus();
assert(!key("a").defaultPrevented, "native select-all is preserved in a text field");
key("s");
assert(saves === 1, "editor shortcuts leave text-field editing alone");
search.blur();
exploring = true;
key("d");
await flush();
assert(
  app.getState().document.objects.length === beforeDuplicate * 2,
  "shortcuts do not modify the scene during exploration",
);
exploring = false;
app.reportSimulation({ status: "busy" });
assert(!key("d").defaultPrevented, "shortcuts wait for ongoing operations");
assert(button(objects.element, "select-all").disabled && x.disabled, "authoring controls respect busy state");
app.reportSimulation({ status: "ready" });

const toolbar = mountToolbar(app, { run: (command) => app.dispatch(command) });
document.body.append(toolbar.element);
toolbar.focusCapture();
toolbar.capture.value = "étoile";
toolbar.capture.dispatchEvent(new MiniEvent("input") as unknown as Event);
assert(!button(toolbar.element, "add-text").disabled, "supported accented input is normalized before submit");
toolbar.capture.value = "🪼";
toolbar.capture.dispatchEvent(new MiniEvent("input") as unknown as Event);
assert(
  button(toolbar.element, "add-text").disabled && toolbar.capture.getAttribute("aria-invalid") === "true",
  "unsupported characters are blocked before submission",
);
const beforeInvalid = encodeScene(app.getState().document);
toolbar.capture.closest("form")!.dispatchEvent(new MiniEvent("submit") as unknown as Event);
await flush();
assert(encodeScene(app.getState().document) === beforeInvalid, "invalid submission does not alter the scene");
toolbar.capture.value = "OK";
toolbar.capture.dispatchEvent(new MiniEvent("input") as unknown as Event);
toolbar.capture.dispatchEvent(new MiniEvent("compositionstart") as unknown as Event);
assert(button(toolbar.element, "add-text").disabled, "IME composition cannot submit intermediate text");
toolbar.capture.dispatchEvent(new MiniEvent("compositionend") as unknown as Event);
assert(!button(toolbar.element, "add-text").disabled, "submission returns after IME commits");
button(toolbar.element, "open-studio").click();
await flush();
assert(app.getState().presentation.panel === "studio", "document name opens Studio directly");
toolbar.dispose();
stopKeys();
stopRender();
objects.dispose();
position.dispose();
draft.dispose();
const finalStored = stored;
await app.dispatch({ type: "applyText", text: "DONE" });
assert(stored === finalStored, "disposed persistence does not write from later edits");
console.log(`verify-authoring: ${assertions} assertions passed`);
