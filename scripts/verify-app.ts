import {
  createDefaultDocument,
  createWelcomeDocument,
  createJellyApp,
  createMockApp,
  decodeScene,
  encodeScene,
  IndexedDBLibraryBackend,
  LibraryError,
  MemoryLibraryBackend,
  MockJellyRuntime,
  parseText,
  SceneLibrary,
} from "../src/app/index.ts";
import type {
  AppCommand,
  CommandResult,
  EngineCapabilities,
  EngineMode,
  JellyRuntimeAdapter,
  SceneDocument,
  StoredScene,
} from "../src/app/index.ts";

let assertions = 0;
function assert(condition: unknown, message: string): asserts condition {
  assertions += 1;
  if (!condition) throw new Error(message);
}
function canonical(value: unknown): string | undefined {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
      : item,
  );
}
function equal(actual: unknown, expected: unknown, message: string): void {
  assert(
    canonical(actual) === canonical(expected),
    `${message}\nActual: ${JSON.stringify(actual)}\nExpected: ${JSON.stringify(expected)}`,
  );
}
function accepted(result: CommandResult, message: string): void {
  assert(result.ok, `${message}: ${JSON.stringify(result)}`);
}
function refused(result: CommandResult, code: string, message: string): void {
  assert(!result.ok && result.code === code, `${message}: ${JSON.stringify(result)}`);
}
function throws(fn: () => unknown, message: string): void {
  let caught = false;
  try {
    fn();
  } catch {
    caught = true;
  }
  assert(caught, message);
}

equal(createDefaultDocument().labProfile, "light", "laboratory defaults to the recetté Light profile");
equal(createDefaultDocument().floor, "salon", "new scenes start in the salon");
equal(decodeScene(encodeScene(createDefaultDocument())).floor, "salon", "the salon survives scene export and import");
equal(createDefaultDocument().defaults.flavor, "blueberry", "new scenes insert blueberry");
const ceramicScene = createDefaultDocument();
ceramicScene.floor = "ceramic";
equal(decodeScene(encodeScene(ceramicScene)).floor, "ceramic", "saved ceramic floors stay ceramic");
const legacyRaw = JSON.parse(encodeScene(createDefaultDocument())) as Record<string, unknown>;
delete legacyRaw.fusionMode;
delete legacyRaw.floor;
delete legacyRaw.labProfile;
delete legacyRaw.quality;
const legacy = decodeScene(JSON.stringify(legacyRaw));
equal(legacy.fusionMode, "contact", "old files without fusionMode keep contact");
equal(legacy.floor, "wood", "old files without a floor become wood");
equal(legacy.labProfile, "light", "old files without a laboratory profile stay light");
equal(legacy.quality, "auto", "old files without a quality mode stay auto");
throws(() => {
  const raw = JSON.parse(encodeScene(createDefaultDocument())) as Record<string, unknown>;
  const objects = raw.objects as Record<string, unknown>[];
  delete objects[0]!.flavor;
  decodeScene(JSON.stringify(raw));
}, "an object without flavor is refused");
equal(createWelcomeDocument().text, "JELLY", "the live welcome scene spells JELLY");
assert(
  createWelcomeDocument().objects.some((object) => object.char === "blob"),
  "the welcome scene includes the character body",
);
assert(
  createWelcomeDocument().objects[0]!.mascot === true && createWelcomeDocument().objects[0]!.mascotShape === "ghost",
  "the welcome character is the default little ghost",
);
equal(createDefaultDocument().light.preset, "soft", "new scenes start in Studio bleu");

const { app, adapter } = createMockApp();
accepted(await app.dispatch({ type: "addBlob", prop: "block" }), "block obstacle is accepted");
equal(app.getState().document.objects.at(-1)?.prop, "block", "block is stored on the object");
accepted(await app.dispatch({ type: "addBlob", prop: "ramp" }), "ramp obstacle is accepted");
equal(app.getState().history.undoLabel, "Ajouter une rampe", "ramp history uses a distinct label");
equal(
  decodeScene(encodeScene(app.getState().document))
    .objects.filter((object) => object.prop)
    .map((object) => object.prop),
  ["block", "ramp"],
  "obstacles survive encode/load",
);
accepted(await app.dispatch({ type: "addBlob", prop: "post" }), "cylindrical obstacle is accepted");
equal(decodeScene(encodeScene(app.getState().document)).objects.at(-1)?.prop, "post", "posts survive save/load");
equal(app.getState().history.undoLabel, "Ajouter un poteau", "post insertion is independently undoable");
await app.dispatch({ type: "undo" });
refused(
  await app.dispatch({ type: "addBlob", mascot: true, prop: "block" }),
  "invalid-value",
  "a mascot cannot also be an obstacle",
);
await app.dispatch({ type: "undo" });
await app.dispatch({ type: "undo" });
let publications = 0;
const unsubscribe = app.subscribe(() => {
  publications++;
});
accepted(await app.dispatch({ type: "addText", text: "JELLY" }), "repeated letters accepted");
equal(
  app
    .getState()
    .document.objects.slice(1)
    .map((object) => object.char)
    .join(""),
  "JELLY",
  "no repeated-character debounce",
);
accepted(await app.dispatch({ type: "addText", text: "AAAA" }), "consecutive equal input accepted");
const lettersBeforePair = app.getState().document.objects.filter((object) => object.char !== "blob").length;
accepted(await app.dispatch({ type: "addText", text: "A" }), "first identical singleton");
accepted(await app.dispatch({ type: "addText", text: "A" }), "second identical singleton in the same frame");
equal(
  app.getState().document.objects.filter((object) => object.char !== "blob").length,
  lettersBeforePair + 2,
  "two identical letters typed in a row both insert",
);
accepted(await app.dispatch({ type: "addText", text: " oo  B8" }), "paste and spaces accepted");
equal(app.getState().document.text, "JELLYAAAAAA OO  B8", "text preserves intentional repeats and spaces");
const beforeInvalid = app.getState();
const appliedBeforeInvalid = adapter.applied.length;
refused(await app.dispatch({ type: "addText", text: "A🙂B" }), "invalid-value", "unsupported characters are explicit");
assert(app.getState() === beforeInvalid, "invalid command publishes no partial scene");
equal(adapter.applied.length, appliedBeforeInvalid, "validation precedes adapter mutation");
throws(() => parseText("A".repeat(4097)), "oversized paste is refused before allocation");

const selection = app
  .getState()
  .document.objects.slice(1, 3)
  .map((object) => object.id);
accepted(await app.dispatch({ type: "select", ids: selection }), "multi selection");
accepted(await app.dispatch({ type: "setColor", flavor: "strawberry" }), "selected color");
assert(
  app
    .getState()
    .document.objects.filter((object) => selection.includes(object.id))
    .every((object) => object.flavor === "strawberry"),
  "all selected objects change color",
);
equal(app.getState().document.defaults.flavor, "blueberry", "selection coloring preserves insertion default");
equal(app.getState().presentation.selection, selection, "color preserves selection");
accepted(await app.dispatch({ type: "select", ids: [] }), "deselect");
accepted(await app.dispatch({ type: "setColor", flavor: "lime" }), "default color");
equal(app.getState().document.defaults.flavor, "lime", "unselected color changes next insertion");

const snapshotBeforeDelete = app.getState().document;
accepted(await app.dispatch({ type: "deleteSelection" }), "delete fallback");
equal(
  app.getState().document.objects.length,
  snapshotBeforeDelete.objects.length - 1,
  "one command deletes exactly one last letter",
);
accepted(await app.dispatch({ type: "undo" }), "undo delete");
equal(app.getState().document, snapshotBeforeDelete, "undo preserves stable IDs and original document");

const target = app.getState().document.objects[1]!.id;
await app.dispatch({ type: "select", ids: [target] });
const beforeSlider = app.getState().document.objects[1]!.parameters.softness;
const slider = app.beginTransaction("Modifier la souplesse");
const previews = [0.11, 0.25, 0.42, 0.77].map((value) => app.dispatch({ type: "setParameter", id: "softness", value }));
await app.commitTransaction(slider);
for (const preview of previews) accepted(await preview, "queued slider preview");
equal(app.getState().document.objects[1]!.parameters.softness, 0.77, "ordered previews complete before commit");
equal(app.getState().history.undoLabel, "Modifier la souplesse", "transaction label");
accepted(await app.dispatch({ type: "undo" }), "undo slider");
equal(app.getState().document.objects[1]!.parameters.softness, beforeSlider, "entire slider gesture is one undo");
accepted(await app.dispatch({ type: "redo" }), "redo slider");
equal(app.getState().document.objects[1]!.parameters.softness, 0.77, "redo final value");

const beforeCancel = adapter.captureCheckpoint();
const cancel = app.beginTransaction("Geste interrompu");
adapter.moveForTest(target, [0.5, 0.6, 0.7]);
await app.dispatch({ type: "setParameter", id: "softness", value: 0.3 });
await app.cancelTransaction(cancel);
equal(adapter.captureCheckpoint(), beforeCancel, "pointer cancel restores document and physical checkpoint");
equal(app.getState().presentation.transaction, null, "cancel clears active transaction");

const beforeDrag = adapter.captureCheckpoint();
const drag = app.beginTransaction("Déplacer une lettre");
adapter.moveForTest(target, [0.25, 0.15, -0.1]);
await app.commitTransaction(drag);
await app.dispatch({ type: "undo" });
equal(adapter.captureCheckpoint(), beforeDrag, "undo restores a physical-only gesture");
await app.dispatch({ type: "redo" });
equal(
  adapter.captureCheckpoint().positions[target],
  [0.25, 0.15, -0.1],
  "redo restores physical-only gesture endpoint",
);

class GatedRuntime extends MockJellyRuntime {
  private gate: Promise<void> | null = null;
  private releaseGate: (() => void) | null = null;
  hold(): void {
    this.gate = new Promise((resolve) => {
      this.releaseGate = resolve;
    });
  }
  release(): void {
    this.releaseGate?.();
    this.gate = null;
    this.releaseGate = null;
  }
  override async applyDocument(command: AppCommand, next: SceneDocument, previous: SceneDocument) {
    if (this.gate) await this.gate;
    return super.applyDocument(command, next, previous);
  }
}
const gatedDocument = createDefaultDocument();
const gatedAdapter = new GatedRuntime(gatedDocument);
const gatedApp = createJellyApp(gatedAdapter, gatedDocument);
gatedAdapter.hold();
const blockedCamera = gatedApp.dispatch({ type: "setCamera", position: [0.2, 0.2, 0.3], target: [0, 0.04, 0] });
throws(
  () => gatedApp.beginTransaction("Déplacer un objet"),
  "a pending camera command still refuses a synchronous transaction",
);
let idle = false;
const waiting = gatedApp.whenIdle().then(() => {
  idle = true;
});
assert(!idle, "whenIdle stays pending while a command is held");
gatedAdapter.release();
await blockedCamera;
await waiting;
assert(idle, "whenIdle resolves after the camera command");
const afterWait = gatedApp.beginTransaction("Déplacer un objet");
await gatedApp.cancelTransaction(afterWait);
equal(gatedApp.getState().presentation.transaction, null, "transaction opened after idle can be cancelled");

const documentBeforeFrames = app.getState().document;
const undoBeforeFrames = app.getState().history.undoLabel;
adapter.advanceForTest(5);
app.reportSimulation({ time: 5, status: "running" });
equal(app.getState().document, documentBeforeFrames, "physics does not rewrite document");
equal(app.getState().history.undoLabel, undoBeforeFrames, "physics does not fill undo history");

const beforeReject = adapter.captureCheckpoint();
const beforeRejectDoc = app.getState().document;
adapter.rejectNextApply();
refused(await app.dispatch({ type: "setColor", flavor: "lemon" }), "recoverable-error", "adapter failure surfaced");
equal(adapter.captureCheckpoint(), beforeReject, "failed partial adapter application is rolled back");
equal(app.getState().document, beforeRejectDoc, "failed adapter operation preserves document");
refused(
  await app.dispatch({ type: "setParameter", id: "softness", value: Number.NaN }),
  "invalid-value",
  "NaN slider refused",
);
refused(
  await app.dispatch({ type: "setParameter", id: "size", value: 2 }),
  "restart-required",
  "shape changes require explicit restart",
);
accepted(
  await app.dispatch({ type: "setParameter", id: "size", value: 2, restart: true }),
  "explicit shape reconstruction",
);
assert(app.getState().simulation.paused, "structural operation pauses simulation");

const json = encodeScene(app.getState().document);
equal(encodeScene(decodeScene(json)), json, "scene JSON round trip is stable");
throws(() => decodeScene("no-json"), "invalid JSON refused");
const badVersion = JSON.parse(json) as SceneDocument;
(badVersion as unknown as { version: number }).version = 100;
throws(() => encodeScene(badVersion), "unsupported version refused");
const badIds = decodeScene(json);
badIds.objects[1]!.id = badIds.objects[0]!.id;
throws(() => encodeScene(badIds), "duplicate IDs refused");
const badPosition = decodeScene(json);
badPosition.objects[0]!.position[0] = Number.POSITIVE_INFINITY;
throws(() => encodeScene(badPosition), "non-finite scene coordinate refused");
const beforeImport = adapter.captureCheckpoint();
refused(await app.dispatch({ type: "loadScene", scene: badIds }), "invalid-value", "invalid imported scene refused");
equal(adapter.captureCheckpoint(), beforeImport, "invalid import preserves current runtime");

refused(
  await app.dispatch({ type: "setEngine", engine: "volumetric", restart: true }),
  "unavailable",
  "unimplemented engine never pretends to run",
);
refused(
  await app.dispatch({ type: "exportImage", size: 1080, ratio: 1 }),
  "unavailable",
  "mock does not fake rendered images",
);
const labDoc = createDefaultDocument();
labDoc.objects = [];
labDoc.text = "";
const labRuntime = new MockJellyRuntime(labDoc, ["hybrid", "volumetric"]);
const labApp = createJellyApp(labRuntime, labDoc);
await labApp.dispatch({ type: "addText", text: "AAAA" });
const beforeLimit = labRuntime.captureCheckpoint();
refused(
  await labApp.dispatch({ type: "setEngine", engine: "volumetric", restart: true }),
  "limit-reached",
  "laboratory limit checked before changing engines",
);
equal(labRuntime.captureCheckpoint(), beforeLimit, "laboratory limit never truncates scene");
await labApp.dispatch({ type: "deleteSelection" });
refused(
  await labApp.dispatch({ type: "setEngine", engine: "volumetric" }),
  "restart-required",
  "engine switch requires restart acknowledgement",
);
accepted(
  await labApp.dispatch({ type: "setEngine", engine: "volumetric", restart: true }),
  "explicit compatible engine transition",
);
refused(await labApp.dispatch({ type: "undo" }), "unavailable", "laboratory does not claim hybrid history");

const publicationAtUnsubscribe = publications;
unsubscribe();
await app.dispatch({ type: "select", ids: [] });
equal(publications, publicationAtUnsubscribe, "unsubscribe releases listener");
throws(() => {
  app.getState().document.objects.push(app.getState().document.objects[0]!);
}, "subscribers cannot mutate state");

const resetPair = createMockApp();
resetPair.adapter.moveForTest("initial-blob", [0.5, 0.6, 0.7]);
const beforePhysicalReset = resetPair.adapter.captureCheckpoint();
accepted(await resetPair.app.dispatch({ type: "reset" }), "reset runs even when only physics changed");
equal(resetPair.adapter.applied.at(-1)?.type, "reset", "reset reaches adapter despite identical document");
equal(
  resetPair.adapter.captureCheckpoint().positions["initial-blob"],
  createDefaultDocument().objects[0]!.position,
  "reset restores initial physical placement",
);
accepted(await resetPair.app.dispatch({ type: "undo" }), "physical reset is undoable");
equal(resetPair.adapter.captureCheckpoint(), beforePhysicalReset, "undo reset restores physical-only changes");

class FramingRuntime extends MockJellyRuntime {
  override perform(command: Parameters<JellyRuntimeAdapter["perform"]>[0]): CommandResult | Promise<CommandResult> {
    if (command.type !== "frameAll") return super.perform(command);
    const previous = this.captureCheckpoint().document;
    const next = structuredClone(previous);
    next.camera = { position: [0.1, 0.7, 0.9], target: [0.2, 0.1, 0] };
    this.applyDocument(command, next, previous);
    return { ok: true, data: { camera: next.camera } };
  }
}
const framingApp = createJellyApp(new FramingRuntime());
const beforeFrame = framingApp.getState().document.camera;
accepted(await framingApp.dispatch({ type: "frameAll" }), "frameAll succeeds");
equal(framingApp.getState().document.camera.position, [0.1, 0.7, 0.9], "frameAll saves actual camera in document");
equal(
  decodeScene(encodeScene(framingApp.getState().document)).camera,
  framingApp.getState().document.camera,
  "export preserves framing",
);
await framingApp.dispatch({ type: "undo" });
equal(framingApp.getState().document.camera, beforeFrame, "frameAll makes one undoable camera change");

class AutoFrameRuntime extends MockJellyRuntime {
  frames = 0;
  override perform(command: Parameters<JellyRuntimeAdapter["perform"]>[0]): CommandResult | Promise<CommandResult> {
    if (command.type !== "frameAll") return super.perform(command);
    this.frames += 1;
    const camera = {
      position: [0.2, 0.35, 0.55] as [number, number, number],
      target: [0, 0.05, 0] as [number, number, number],
    };
    return { ok: true, data: { camera } };
  }
}
const autoRuntime = new AutoFrameRuntime();
const autoApp = createJellyApp(autoRuntime);
accepted(await autoApp.dispatch({ type: "addText", text: "A" }), "addText is accepted");
equal(autoRuntime.frames, 1, "addText requests frameAll");
equal(autoApp.getState().document.camera.position, [0.2, 0.35, 0.55], "addText stores the framed camera");
accepted(await autoApp.dispatch({ type: "addBlob" }), "addBlob is accepted");
equal(autoRuntime.frames, 2, "addBlob also frames");
const loaded = structuredClone(autoApp.getState().document);
loaded.camera = { position: [0.4, 0.5, 0.6], target: [0.1, 0.02, 0] };
const framesBeforeLoad = autoRuntime.frames;
accepted(await autoApp.dispatch({ type: "loadScene", scene: loaded }), "loadScene is accepted");
equal(autoRuntime.frames, framesBeforeLoad, "loadScene does not auto-frame");
equal(autoApp.getState().document.camera, loaded.camera, "loadScene keeps the document camera");
const framesBeforeReset = autoRuntime.frames;
accepted(await autoApp.dispatch({ type: "reset" }), "reset after loadScene is accepted");
equal(autoRuntime.frames, framesBeforeReset, "reset does not auto-frame");
// Audit of 28 October, B1: an imported village starts its own history; undo cannot bring the previous village back.
assert(autoApp.getState().history.canUndo, "an ordinary loadScene stays undoable");
const imported = structuredClone(autoApp.getState().document);
accepted(
  await autoApp.dispatch({ type: "loadScene", scene: imported, freshHistory: true }),
  "a loadScene with a fresh history is accepted",
);
assert(
  !autoApp.getState().history.canUndo && !autoApp.getState().history.canRedo,
  "a fresh history has nothing to undo or redo",
);
accepted(await autoApp.dispatch({ type: "addBlob" }), "editing after a fresh history is accepted");
accepted(await autoApp.dispatch({ type: "undo" }), "the edit after the import can be undone");
assert(!autoApp.getState().history.canUndo, "undo stops at the imported scene");

let operationStarted!: () => void;
const operationReady = new Promise<void>((resolve) => {
  operationStarted = resolve;
});
let endOperation: ((result: CommandResult) => void) | undefined;
class CancellableRuntime extends MockJellyRuntime {
  override getCapabilities(engine: EngineMode): EngineCapabilities {
    const capabilities = super.getCapabilities(engine);
    return { ...capabilities, commands: [...capabilities.commands, "exportImage", "cancelOperation"] };
  }
  override perform(command: Parameters<JellyRuntimeAdapter["perform"]>[0]): CommandResult | Promise<CommandResult> {
    if (command.type === "exportImage") {
      return new Promise<CommandResult>((resolve) => {
        endOperation = resolve;
        operationStarted();
      });
    }
    if (command.type === "cancelOperation") {
      endOperation?.({ ok: true, data: { cancelled: true } });
      return { ok: true };
    }
    return super.perform(command);
  }
}
const cancellationApp = createJellyApp(new CancellableRuntime());
const pendingExport = cancellationApp.dispatch({ type: "exportImage", size: 1080, ratio: 1 });
refused(
  await cancellationApp.dispatch({ type: "addText", text: "A" }),
  "busy",
  "long operation reserves mutation lock before it starts",
);
await operationReady;
equal(cancellationApp.getState().simulation.status, "busy", "operation publishes busy state");
accepted(
  await cancellationApp.dispatch({ type: "openPanel", panel: "diagnostics" }),
  "presentation can change during a long operation",
);
equal(cancellationApp.getState().presentation.panel, "diagnostics", "openPanel is not queued behind export");
accepted(await cancellationApp.dispatch({ type: "cancelOperation" }), "cancellation bypasses blocked operation queue");
equal(await pendingExport, { ok: true, data: { cancelled: true } }, "cancelled operation settles");
assert(cancellationApp.getState().simulation.status !== "busy", "operation releases busy lock");
accepted(await cancellationApp.dispatch({ type: "addText", text: "A" }), "mutations resume after cancellation");

let playbackStarted!: () => void;
const playbackReady = new Promise<void>((resolve) => {
  playbackStarted = resolve;
});
let finishPlayback: ((result: CommandResult) => void) | undefined;
class PlaybackRuntime extends MockJellyRuntime {
  override getCapabilities(engine: EngineMode): EngineCapabilities {
    const capabilities = super.getCapabilities(engine);
    return { ...capabilities, commands: [...capabilities.commands, "playRecording", "stopPlayback"] };
  }
  override perform(command: Parameters<JellyRuntimeAdapter["perform"]>[0]): CommandResult | Promise<CommandResult> {
    if (command.type === "playRecording")
      return new Promise<CommandResult>((resolve) => {
        finishPlayback = resolve;
        playbackStarted();
      });
    if (command.type === "stopPlayback") {
      finishPlayback?.({ ok: true });
      return { ok: true };
    }
    return super.perform(command);
  }
}
const playbackRuntime = new PlaybackRuntime();
const playbackApp = createJellyApp(playbackRuntime);
const pendingPlayback = playbackApp.dispatch({ type: "playRecording" });
await playbackReady;
equal(playbackApp.getState().presentation.operation, "playRecording", "UI knows which exclusive operation is active");
let timeout: ReturnType<typeof setTimeout> | undefined;
const pauseResult = await Promise.race([
  playbackApp.dispatch({ type: "setPaused", paused: true }),
  new Promise<CommandResult>((resolve) => {
    timeout = setTimeout(
      () => resolve({ ok: false, code: "busy", message: "Playback pause was queued behind playback completion." }),
      1000,
    );
  }),
]);
clearTimeout(timeout);
accepted(pauseResult, "pause reaches playback without waiting for playback to finish");
assert(playbackRuntime.captureCheckpoint().paused, "adapter receives playback pause");
assert(playbackApp.getState().simulation.paused, "pause is reflected in presentation state");
equal(playbackApp.getState().simulation.status, "busy", "paused playback still locks edits");
playbackApp.reportSimulation({ status: "paused", time: 1 });
equal(playbackApp.getState().simulation.status, "busy", "runtime reports cannot unlock playback edits");
refused(await playbackApp.dispatch({ type: "addText", text: "A" }), "busy", "paused playback refuses document edits");
accepted(
  await playbackApp.dispatch({ type: "setPaused", paused: false }),
  "playback resumes through same interrupt path",
);
assert(!playbackRuntime.captureCheckpoint().paused, "adapter receives resume");
await playbackApp.dispatch({ type: "setPaused", paused: true });
accepted(await playbackApp.dispatch({ type: "stopPlayback" }), "stop reaches paused playback");
accepted(await pendingPlayback, "stopped playback resolves original operation");
assert(!playbackApp.getState().simulation.paused, "playback end restores interactive pause state");
equal(playbackApp.getState().presentation.operation, null, "playback end clears operation identity");

let storedSequence = 0;
const backend = new MemoryLibraryBackend();
const library = new SceneLibrary(backend, {
  now: () => 1234 + storedSequence,
  createId: () => `saved-${++storedSequence}`,
});
const original = app.getState().document;
const thumbnail = new Blob(["small test image"], { type: "image/png" });
const saved = await library.save({ name: "Été à Lorient", document: original, thumbnail });
equal(saved.name, "Été à Lorient", "accented library name");
equal(original.name, app.getState().document.name, "saving does not mutate live document");
const duplicate = await library.duplicate(saved.id);
assert(duplicate.id !== saved.id, "duplicates use independent IDs");
equal(duplicate.name, saved.name, "duplicate names are valid");
equal((await library.list()).items.length, 2, "library lists both equal-named scenes");
await library.rename(duplicate.id, "Autre scène");
equal((await library.load(duplicate.id)).name, "Autre scène", "rename updates encoded scene and metadata together");
equal((await library.load(saved.id)).name, saved.name, "renaming duplicate preserves original");
equal(
  (await library.list()).items.find((item) => item.id === saved.id)?.thumbnail?.type,
  "image/png",
  "thumbnail survives storage round trip",
);
const removed = await library.remove(saved.id);
equal((await library.list()).items.length, 1, "delete removes one entry");
await library.undoRemove(removed.recoveryId);
equal((await library.list()).items.length, 2, "undo deletion restores entry");
equal((await library.load(saved.id)).objects, original.objects, "library restores validated scene objects");

async function rejectsLibrary(work: () => Promise<unknown>, code: string, message: string): Promise<void> {
  let error: unknown;
  try {
    await work();
  } catch (caught) {
    error = caught;
  }
  assert(error instanceof LibraryError && error.code === code, message);
}
await rejectsLibrary(
  () => library.save({ name: "  ", document: original }),
  "invalid-name",
  "empty name has explicit error",
);
await rejectsLibrary(() => library.load("missing"), "not-found", "missing scene has explicit error");
await rejectsLibrary(
  () => library.save({ name: "Invalid", document: badIds }),
  "invalid-scene",
  "invalid scene cannot reach storage",
);
backend.entries.set("corrupt", {
  id: "corrupt",
  name: "Broken",
  modifiedAt: 0,
  engine: "hybrid",
  sceneJson: "not json",
  thumbnail: null,
});
const listed = await library.list();
equal(listed.items.length, 2, "one corrupt scene does not hide healthy entries");
equal(
  listed.warnings.map((warning) => warning.id),
  ["corrupt"],
  "corrupt entry is reported explicitly",
);
await rejectsLibrary(() => library.load("corrupt"), "invalid-scene", "corrupt scene is not loaded");
class QuotaBackend extends MemoryLibraryBackend {
  override async put(_entry: StoredScene, _createOnly: boolean): Promise<void> {
    throw new DOMException("Quota full", "QuotaExceededError");
  }
}
const fullLibrary = new SceneLibrary(new QuotaBackend());
await rejectsLibrary(
  () => fullLibrary.save({ name: "Valid", document: original }),
  "quota",
  "quota failure is distinguished from format errors",
);
const unavailableLibrary = new SceneLibrary(new IndexedDBLibraryBackend(undefined));
await rejectsLibrary(() => unavailableLibrary.list(), "storage-unavailable", "unavailable IndexedDB is explicit");
console.log(`App contracts: ${assertions} assertions passed.`);
