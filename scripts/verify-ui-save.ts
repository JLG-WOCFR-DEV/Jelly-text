import { MiniEvent, installMiniDom } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createMockApp,
  encodeScene,
  IndexedDBLibraryBackend,
  MemoryLibraryBackend,
  SceneLibrary,
} from "../src/app/index.ts";
import { createStudioStorageLock, mountSaveDialog } from "../src/ui/save-dialog.ts";
import { mountImportDialog } from "../src/ui/import-dialog.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

class SlowBackend extends MemoryLibraryBackend {
  release!: () => void;
  private readonly gate = new Promise<void>((resolve) => {
    this.release = resolve;
  });
  override async put(entry: Parameters<MemoryLibraryBackend["put"]>[0], createOnly: boolean): Promise<void> {
    await this.gate;
    return super.put(entry, createOnly);
  }
}

class QuotaBackend extends MemoryLibraryBackend {
  override async put(_entry: Parameters<MemoryLibraryBackend["put"]>[0], _createOnly: boolean): Promise<void> {
    throw new DOMException("Quota full", "QuotaExceededError");
  }
}

const { app } = createMockApp();
const backend = new MemoryLibraryBackend();
let stored = 0;
const library = new SceneLibrary(backend, { now: () => 1000 + stored, createId: () => `ui-save-${++stored}` });
const lock = createStudioStorageLock();
let savedCount = 0;
let loadedCount = 0;
let exported = 0;

const saveUi = mountSaveDialog(app, {
  library,
  lock,
  onSaved: () => {
    savedCount += 1;
  },
  onExportJson: () => {
    exported += 1;
  },
});
const importUi = mountImportDialog(app, {
  run: (command) => app.dispatch(command),
  lock,
  onLoaded: () => {
    loadedCount += 1;
  },
});
document.body.append(saveUi.element, importUi.element);
saveUi.render(app.getState());
importUi.render(app.getState());

const name = saveUi.element.querySelector('[data-testid="save-name"]') as HTMLInputElement;
const save = saveUi.element.querySelector('[data-testid="save-copy"]') as HTMLButtonElement;
const saveStatus = saveUi.element.querySelector('[data-testid="save-status"]') as HTMLElement;
const fallback = saveUi.element.querySelector('[data-testid="save-export-fallback"]') as HTMLButtonElement;
const importButton = importUi.element.querySelector('[data-testid="import-json"]') as HTMLButtonElement;
const importStatus = importUi.element.querySelector('[data-testid="import-status"]') as HTMLElement;

assert(name && save && importButton && fallback.hidden, "save and import dialogs mount");
assert(saveStatus.textContent?.includes("vitesses"), "idle copy says velocities are not stored");

await app.dispatch({ type: "addText", text: "AB" });
const liveName = app.getState().document.name;
const liveText = app.getState().document.text;
name.value = "Été à Lorient";
name.dispatchEvent(new Event("input", { bubbles: true }));
save.click();
await flush();
assert(savedCount === 1, "accented names save");
assert((await library.list()).items[0]?.name === "Été à Lorient", "library stores the accented copy name");
assert(app.getState().document.name === liveName, "saving does not rename the live composition");
assert(app.getState().document.text === liveText, "saving does not replace the live composition");
assert(saveStatus.textContent?.includes("enregistrée"), "success is announced only after IndexedDB-like save");

save.click();
await flush();
const listed = await library.list();
assert(listed.items.length === 2, "the same name can be saved twice");
assert(listed.items[0]!.id !== listed.items[1]!.id, "duplicate names keep distinct ids");
assert(
  listed.items.every((item) => item.name === "Été à Lorient"),
  "both copies keep the typed name",
);

name.value = "   ";
name.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
save.click();
await flush();
assert((await library.list()).items.length === 2, "empty name does not write a copy");
assert(saveStatus.textContent?.includes("1 et 120"), "empty name is an invalid-name message");
assert(fallback.hidden, "empty name does not offer JSON export");

const beforeImport = JSON.stringify(app.getState().document.objects.map((object) => object.id));
assert((await importUi.importText("not-json")) === false, "invalid JSON is refused");
assert(
  JSON.stringify(app.getState().document.objects.map((object) => object.id)) === beforeImport,
  "invalid JSON leaves the live scene",
);
assert(importStatus.textContent?.includes("JSON"), "invalid JSON is named");
assert(loadedCount === 0, "a refused import does not run onLoaded");

const versioned = JSON.parse(encodeScene(app.getState().document)) as { version: number };
versioned.version = 2;
assert((await importUi.importText(JSON.stringify(versioned))) === false, "unknown version is refused");
assert(importStatus.textContent?.includes("version 1"), "unknown version is named");
assert(
  JSON.stringify(app.getState().document.objects.map((object) => object.id)) === beforeImport,
  "unknown version leaves the live scene",
);

const nanScene = JSON.parse(encodeScene(app.getState().document)) as { objects: { position: number[] }[] };
nanScene.objects[0]!.position[0] = Number.NaN;
assert((await importUi.importText(JSON.stringify(nanScene))) === false, "NaN coordinates are refused");
assert(importStatus.textContent?.includes("Position"), "NaN coordinates are named");
assert(app.getState().document.text === liveText, "NaN coordinates leave the live scene");

const incoming = JSON.parse(encodeScene(app.getState().document)) as { name: string; text: string };
incoming.name = "Importée";
incoming.text = "AB";
assert((await importUi.importText(JSON.stringify(incoming))) === true, "a valid file loads");
assert(app.getState().document.name === "Importée", "valid import replaces through loadScene");
assert(loadedCount === 1, "successful import notifies the chrome");

const quotaLibrary = new SceneLibrary(new QuotaBackend());
const quotaLock = createStudioStorageLock();
const quotaUi = mountSaveDialog(app, {
  library: quotaLibrary,
  lock: quotaLock,
  onExportJson: () => {
    exported += 1;
  },
});
document.body.append(quotaUi.element);
quotaUi.render(app.getState());
const quotaName = quotaUi.element.querySelector('[data-testid="save-name"]') as HTMLInputElement;
const quotaSave = quotaUi.element.querySelector('[data-testid="save-copy"]') as HTMLButtonElement;
const quotaStatus = quotaUi.element.querySelector('[data-testid="save-status"]') as HTMLElement;
const quotaExport = quotaUi.element.querySelector('[data-testid="save-export-fallback"]') as HTMLButtonElement;
quotaName.value = "Plein";
quotaSave.click();
await flush();
assert(quotaStatus.textContent?.includes("plein"), "quota is not presented as a format error");
assert(quotaStatus.textContent?.includes("JSON"), "quota offers a JSON export");
assert(!quotaExport.hidden, "quota reveals the export fallback");
quotaExport.click();
await flush();
assert(exported === 1, "failed storage can still export JSON");

const missing = new SceneLibrary(new IndexedDBLibraryBackend(undefined));
const missingUi = mountSaveDialog(app, { library: missing, lock: createStudioStorageLock() });
document.body.append(missingUi.element);
missingUi.render(app.getState());
const missingName = missingUi.element.querySelector('[data-testid="save-name"]') as HTMLInputElement;
const missingSave = missingUi.element.querySelector('[data-testid="save-copy"]') as HTMLButtonElement;
const missingStatus = missingUi.element.querySelector('[data-testid="save-status"]') as HTMLElement;
const missingExport = missingUi.element.querySelector('[data-testid="save-export-fallback"]') as HTMLButtonElement;
missingName.value = "Hors ligne";
missingSave.click();
await flush();
assert(
  missingStatus.textContent?.includes("disponible") || missingStatus.textContent?.includes("IndexedDB"),
  "unavailable storage is explicit",
);
assert(!missingExport.hidden, "unavailable storage offers JSON export");

const slow = new SlowBackend();
const slowLibrary = new SceneLibrary(slow, { createId: () => "slow-1" });
const slowLock = createStudioStorageLock();
const slowSave = mountSaveDialog(app, { library: slowLibrary, lock: slowLock });
const slowImport = mountImportDialog(app, { run: (command) => app.dispatch(command), lock: slowLock });
document.body.append(slowSave.element, slowImport.element);
slowSave.render(app.getState());
slowImport.render(app.getState());
const slowName = slowSave.element.querySelector('[data-testid="save-name"]') as HTMLInputElement;
const slowButton = slowSave.element.querySelector('[data-testid="save-copy"]') as HTMLButtonElement;
const slowPick = slowImport.element.querySelector('[data-testid="import-json"]') as HTMLButtonElement;
slowName.value = "Lente";
slowButton.click();
await flush(8);
assert(slowLock.busy(), "save holds the shared lock");
assert(slowPick.disabled, "import waits while save runs");
assert(slowButton.disabled, "save cannot be started twice");
slow.release();
await flush();
assert(!slowLock.busy(), "the lock clears after save");
slowImport.render(app.getState());
assert(!slowPick.disabled, "import returns after save");

app.reportSimulation({ status: "busy" });
saveUi.render(app.getState());
importUi.render(app.getState());
assert(save.disabled && importButton.disabled, "busy simulation locks save and import");
app.reportSimulation({ status: "ready" });

saveUi.dispose();
importUi.dispose();
assert(
  saveUi.element.childNodes.length === 0 && importUi.element.childNodes.length === 0,
  "dispose clears both dialogs",
);

console.log(`verify-ui-save: ${assertions} assertions passed`);
