import { MiniEvent, installMiniDom } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { createMockApp, MemoryLibraryBackend, SceneLibrary } from "../src/app/index.ts";
import { createStudioStorageLock } from "../src/ui/save-dialog.ts";
import { mountLibraryPanel } from "../src/ui/library-panel.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const createdUrls = new Set<string>();
const revokedUrls: string[] = [];
let urlSeq = 0;
const originalCreate = typeof URL.createObjectURL === "function" ? URL.createObjectURL.bind(URL) : null;
const originalRevoke = typeof URL.revokeObjectURL === "function" ? URL.revokeObjectURL.bind(URL) : null;
URL.createObjectURL = ((blob: Blob) => {
  const url = originalCreate ? originalCreate(blob) : `blob:library-test-${++urlSeq}`;
  createdUrls.add(url);
  return url;
}) as typeof URL.createObjectURL;
URL.revokeObjectURL = ((url: string) => {
  revokedUrls.push(url);
  originalRevoke?.(url);
}) as typeof URL.revokeObjectURL;

const { app } = createMockApp();
const backend = new MemoryLibraryBackend();
let stored = 0;
const library = new SceneLibrary(backend, {
  now: () => 1_700_000_000_000 + stored,
  createId: () => `ui-lib-${++stored}`,
});
const lock = createStudioStorageLock();
let loadedCount = 0;
let saveRequests = 0;

const ui = mountLibraryPanel(app, {
  library,
  lock,
  run: (command) => app.dispatch(command),
  onLoaded: () => {
    loadedCount += 1;
  },
  onSaveRequest: () => {
    saveRequests += 1;
  },
});
document.body.append(ui.element);
ui.render(app.getState());
await flush();

const status = () => ui.element.querySelector('[data-testid="library-status"]') as HTMLElement;
const empty = () => ui.element.querySelector('[data-testid="library-empty"]') as HTMLElement;
const saveEmpty = () => ui.element.querySelector('[data-testid="library-save-empty"]') as HTMLButtonElement;
const rows = () => ui.element.querySelectorAll('[data-testid="library-row"]');
const opens = () => ui.element.querySelectorAll('[data-testid="library-open"]');
const objectIds = () => app.getState().document.objects.map((object) => object.id);

assert(ui.element.dataset.testid === "library-panel", "library panel mounts");
assert(empty() && !empty().hidden, "empty library shows the empty state");
assert(saveEmpty() && !saveEmpty().hidden, "empty library offers an explicit save action");
assert(rows().length === 0, "empty library has no rows");
assert(status().textContent?.includes("Aucune"), "empty copy is explicit");

const beforeEmptyClick = objectIds().join(",");
saveEmpty().click();
await flush();
assert(saveRequests === 1, "empty save asks the chrome to record the live scene");
assert(objectIds().join(",") === beforeEmptyClick, "empty save does not delete canvas objects");

const thumbnail = new Blob(["vignette"], { type: "image/png" });
await library.save({ name: "Été à Lorient", document: app.getState().document, thumbnail });
await library.save({ name: "Été à Lorient", document: app.getState().document });
await ui.refresh();
await flush();

assert(rows().length === 2, "duplicate names stay visible as two rows");
assert(
  [...opens()].every((node) => node.textContent === "Été à Lorient"),
  "both copies keep the typed name",
);
assert(
  [...rows()].map((row) => (row as HTMLElement).dataset.id).filter(Boolean).length === 2,
  "duplicate names keep distinct ids",
);
assert((rows()[0] as HTMLElement).dataset.id !== (rows()[1] as HTMLElement).dataset.id, "row ids differ");
assert(ui.element.querySelector('[data-testid="library-thumb"]'), "a stored thumbnail is shown");
assert(ui.element.querySelector('[data-testid="library-thumb-placeholder"]'), "a missing thumbnail uses a placeholder");
assert(!empty() || empty().hidden, "empty state hides once items exist");

const filter = ui.element.querySelector('[data-testid="library-filter"]') as HTMLInputElement;
assert(filter && !filter.parentElement?.hidden, "filter appears once the library has items");
filter.value = "été";
filter.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(rows().length === 2, "case-insensitive filter keeps accented names");
filter.value = "LORIENT";
filter.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(rows().length === 2, "filter is case-insensitive");
filter.value = "zzzz";
filter.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(rows().length === 0, "unmatched filter hides rows");
assert(
  !(ui.element.querySelector('[data-testid="library-nomatch"]') as HTMLElement).hidden,
  "unmatched filter is explained",
);
assert(empty().hidden, "unmatched filter is not the empty-library save state");
filter.value = "";
filter.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(rows().length === 2, "clearing the filter restores the list");

const objectsBeforeEdit = objectIds().join(",");
await app.dispatch({ type: "addText", text: "AB" });
const liveAfterEdit = objectIds().join(",");
assert(liveAfterEdit !== objectsBeforeEdit, "live scene has more objects before opening a copy");
(opens()[0] as HTMLButtonElement).click();
await flush();
assert(loadedCount === 1, "opening a copy notifies the chrome");
assert(app.getState().document.name === "Été à Lorient", "opening a copy loads that composition");
assert(objectIds().join(",") !== liveAfterEdit, "opening replaces the live scene through loadScene");

const liveName = app.getState().document.name;
const liveObjects = objectIds().join(",");
const rename = ui.element.querySelector('[data-testid="library-rename"]') as HTMLInputElement;
rename.value = "Autre scène";
rename.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
(ui.element.querySelector('[data-testid="library-rename-submit"]') as HTMLButtonElement).click();
await flush();
assert(
  [...opens()].some((node) => node.textContent === "Autre scène"),
  "rename updates the visible name",
);
assert(app.getState().document.name === liveName, "renaming a library copy does not rename the live scene");
assert(objectIds().join(",") === liveObjects, "renaming does not change canvas objects");

(ui.element.querySelector('[data-testid="library-duplicate"]') as HTMLButtonElement).click();
await flush();
assert(rows().length === 3, "duplicate adds a third library row");
assert(objectIds().join(",") === liveObjects, "duplicating a library copy does not change canvas objects");

const listedBeforeRemove = (await library.list()).items
  .map((item) => item.id)
  .sort()
  .join(",");
const removedId = (rows()[0] as HTMLElement).dataset.id;
(ui.element.querySelector('[data-testid="library-remove"]') as HTMLButtonElement).click();
await flush();
assert(rows().length === 2, "remove drops one library row");
assert(objectIds().join(",") === liveObjects, "a library delete does not delete canvas objects");
assert(app.getState().history.undoLabel !== "Supprimer", "library delete is not a canvas deleteSelection");
const undo = ui.element.querySelector('[data-testid="library-undo"]') as HTMLButtonElement;
assert(undo, "successful delete offers undo with a recovery id");
assert(undo.dataset.recoveryId, "undo carries the service recovery id");
assert(document.activeElement === undo, "delete moves focus to the recovery action");

undo.click();
await flush();
assert(rows().length === 3, "undo restore puts the copy back");
assert(
  document.activeElement === ui.element.querySelector(`[data-id="${removedId}"] [data-testid="library-open"]`),
  "undo returns focus to the restored copy",
);
assert(!ui.element.querySelector('[data-testid="library-undo"]'), "successful undo clears the recovery action");
assert(
  (await library.list()).items
    .map((item) => item.id)
    .sort()
    .join(",") === listedBeforeRemove,
  "undo restore keeps the original id",
);
assert(objectIds().join(",") === liveObjects, "undo restore does not mutate canvas objects");

(ui.element.querySelector('[data-testid="library-remove"]') as HTMLButtonElement).click();
await flush();
const staleUndo = ui.element.querySelector('[data-testid="library-undo"]') as HTMLButtonElement;
const staleId = staleUndo.dataset.recoveryId!;
await library.undoRemove(staleId);
staleUndo.click();
await flush();
assert(
  status().textContent?.includes("annulée") || status().textContent?.includes("existe"),
  "failed recovery keeps a precise message",
);
assert(!ui.element.querySelector('[data-testid="library-undo"]'), "failed recovery drops the dead undo control");
assert(
  (await library.list()).items.length === 3,
  "failed UI undo after a service restore leaves the copy in the library",
);

backend.entries.set("corrupt", {
  id: "corrupt",
  name: "Broken",
  modifiedAt: 0,
  engine: "hybrid",
  sceneJson: "not json",
  thumbnail: null,
});
await ui.refresh();
await flush();
assert(rows().length === 3, "a corrupt scene does not hide healthy rows");
const warning = ui.element.querySelector('[data-testid="library-warning"]') as HTMLElement;
assert(warning?.dataset.id === "corrupt", "corrupt scene is an isolated warning");
assert(status().textContent?.includes("invalide"), "status counts invalid files without blocking the list");
assert(!warning?.textContent?.includes("Été"), "the warning does not swallow healthy names");

const crowded = new MemoryLibraryBackend();
let crowdedSeq = 0;
const crowdedLibrary = new SceneLibrary(crowded, {
  now: () => 2_000_000_000_000 + crowdedSeq,
  createId: () => `crowd-${++crowdedSeq}`,
});
for (let index = 1; index <= 20; index++) {
  await crowdedLibrary.save({ name: `Scène ${String(index).padStart(2, "0")}`, document: app.getState().document });
}
const crowdedUi = mountLibraryPanel(app, {
  library: crowdedLibrary,
  lock: createStudioStorageLock(),
  run: (command) => app.dispatch(command),
});
document.body.append(crowdedUi.element);
await flush();
const crowdedRows = crowdedUi.element.querySelectorAll('[data-testid="library-row"]');
assert(crowdedRows.length === 20, "twenty items remain listed");
assert(
  (crowdedUi.element.querySelector('[data-testid="library-open"]') as HTMLElement).textContent === "Scène 20",
  "the service sort keeps the newest first",
);
const crowdedFilter = crowdedUi.element.querySelector('[data-testid="library-filter"]') as HTMLInputElement;
crowdedFilter.value = "scène 0";
crowdedFilter.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(
  crowdedUi.element.querySelectorAll('[data-testid="library-row"]').length === 9,
  "local filter does not re-sort away from the service order",
);

const held = createStudioStorageLock();
let releaseHeld!: () => void;
const heldUi = mountLibraryPanel(app, {
  library,
  lock: held,
  run: (command) => app.dispatch(command),
});
document.body.append(heldUi.element);
await flush();
void held.run(
  () =>
    new Promise<void>((resolve) => {
      releaseHeld = resolve;
    }),
);
heldUi.render(app.getState());
const heldRemove = heldUi.element.querySelector('[data-testid="library-remove"]') as HTMLButtonElement;
const heldOpen = heldUi.element.querySelector('[data-testid="library-open"]') as HTMLButtonElement;
assert(heldRemove.disabled && heldOpen.disabled, "the shared storage lock disables library actions");
releaseHeld();
await flush();
heldUi.render(app.getState());
assert(!heldRemove.disabled, "library actions return after the lock clears");

app.reportSimulation({ status: "busy" });
ui.render(app.getState());
assert(
  (ui.element.querySelector('[data-testid="library-remove"]') as HTMLButtonElement).disabled,
  "busy simulation locks library edits",
);
app.reportSimulation({ status: "ready" });
ui.render(app.getState());

const remaining = (await library.list()).items;
assert(remaining.length >= 1, "library still has copies before the reload simulation");
(ui.element.querySelector('[data-testid="library-remove"]') as HTMLButtonElement).click();
await flush();
const sessionUndo = ui.element.querySelector('[data-testid="library-undo"]') as HTMLButtonElement;
assert(sessionUndo?.dataset.recoveryId, "the current session still offers undo");
const sessionRecovery = sessionUndo.dataset.recoveryId!;
ui.dispose();
assert(ui.element.childNodes.length === 0, "dispose clears the panel");

const reloaded = new SceneLibrary(backend, { now: () => Date.now(), createId: () => `reload-${Date.now()}` });
const reloadedUi = mountLibraryPanel(app, {
  library: reloaded,
  lock: createStudioStorageLock(),
  run: (command) => app.dispatch(command),
});
document.body.append(reloadedUi.element);
await flush();
assert(
  reloadedUi.element.querySelectorAll('[data-testid="library-row"]').length === remaining.length - 1,
  "scenes persist on a new library instance",
);
assert(
  !reloadedUi.element.querySelector('[data-testid="library-undo"]'),
  "deletion recovery tokens do not persist on a new session",
);
await reloaded.undoRemove(sessionRecovery).then(
  () => {
    throw new Error("reloaded service must not keep the previous session token");
  },
  (error) => {
    assert(error instanceof Error, "missing recovery is an error");
  },
);

crowdedUi.dispose();
heldUi.dispose();
reloadedUi.dispose();
assert(createdUrls.size === 0 || revokedUrls.length > 0, "dispose revokes thumbnail object URLs");
assert(
  [...createdUrls].every((url) => revokedUrls.includes(url)),
  "every created thumbnail URL is revoked",
);

console.log(`verify-ui-library: ${assertions} assertions passed`);
