import {
  captureRecordedCommand,
  createDefaultDocument,
  createDocumentCommandReplay,
  createMockApp,
  MockJellyRuntime,
  RecordingTimeline,
  ReplayCommandError,
} from "../src/app/index.ts";
import type { AppCommand, CommandResult, JellyRuntimeAdapter, SceneDocument } from "../src/app/index.ts";
import { GestureRecorder, parseClip, ReplayClock, serializeClip } from "../src/services/recording.ts";
import type { RecordedClip, RecordedCommandIntent } from "../src/services/recording.ts";
import { createComparisonClip } from "../src/services/app-scenarios.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
function equal(a: unknown, b: unknown, message: string): void {
  const canonical = (value: unknown) =>
    JSON.stringify(value, (_key, item: unknown) =>
      item && typeof item === "object" && !Array.isArray(item)
        ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
        : item,
    );
  assert(canonical(a) === canonical(b), message);
}
function accepted(result: CommandResult): void {
  assert(result.ok, JSON.stringify(result));
}

const live = createMockApp();
accepted(await live.app.dispatch({ type: "addText", text: "AB" }));
const initial = structuredClone(live.app.getState().document);
const [a, b] = initial.objects.filter((object) => object.char !== "blob").map((object) => object.id);
const recorder = new GestureRecorder(initial);
const timeline = new RecordingTimeline();
async function applyAndRecord(command: AppCommand): Promise<void> {
  const before = live.app.getState();
  const intent = captureRecordedCommand(command, {
    document: before.document,
    selection: before.presentation.selection,
  });
  accepted(await live.app.dispatch(command));
  if (intent) recorder.record(intent, timeline.elapsedMs);
  timeline.advance(0.1);
}
await live.app.dispatch({ type: "select", ids: [a!] });
await applyAndRecord({ type: "setColor", flavor: "strawberry" });
await live.app.dispatch({ type: "select", ids: [b!] });
await applyAndRecord({ type: "applyRecipe", recipeId: "slime" });
await live.app.dispatch({ type: "select", ids: [] });
await applyAndRecord({ type: "deleteSelection" });
await applyAndRecord({ type: "setColor", flavor: "blueberry" });
await applyAndRecord({ type: "recenter" });
const clip = recorder.finish(timeline.elapsedMs);
const roundTrip = parseClip(serializeClip(clip));
equal(
  (roundTrip.events[0]!.intent as RecordedCommandIntent).selection,
  [a],
  "clip codec preserves stable color targets",
);
equal(
  (roundTrip.events[2]!.intent as RecordedCommandIntent).selection,
  [b],
  "unselected deletion freezes the actual last letter",
);
equal(
  (roundTrip.events[3]!.intent as RecordedCommandIntent).selection,
  [],
  "default-color edit explicitly has no object targets",
);
equal(
  (roundTrip.events[4]!.intent as RecordedCommandIntent).selection,
  ["initial-blob", a],
  "unselected recenter freezes all current targets",
);

const replayRuntime = new MockJellyRuntime(initial);
const replay = createDocumentCommandReplay(replayRuntime, initial);
for (const event of clip.events) if (event.intent.type === "command") await replay.apply(event.intent);
equal(
  replay.app.getState().document,
  live.app.getState().document,
  "targeted command replay matches the live document",
);
assert(
  replay.app.getState().document.objects.find((object) => object.id === a)!.flavor === "strawberry",
  "replayed color targets the selected letter",
);
assert(
  replay.app.getState().document.defaults.flavor === "blueberry",
  "empty recorded selection changes insertion default despite previous replay selection",
);
const beforeMissing = replayRuntime.captureCheckpoint();
let missingError: unknown;
try {
  await replay.apply({ type: "command", command: { type: "setColor", flavor: "lime" }, selection: [b!] });
} catch (error) {
  missingError = error;
}
assert(
  missingError instanceof ReplayCommandError && missingError.code === "missing-target",
  "deleted recorded targets fail explicitly",
);
equal(
  replayRuntime.captureCheckpoint(),
  beforeMissing,
  "missing target does not mutate runtime or choose another object",
);

const legacy = createDocumentCommandReplay(new MockJellyRuntime(initial), initial);
await legacy.apply({ type: "command", command: { type: "select", ids: [a!] } });
await legacy.apply({ type: "command", command: { type: "setColor", flavor: "lemon" } });
assert(
  legacy.app.getState().document.objects.find((object) => object.id === a)!.flavor === "lemon",
  "legacy command intents retain a persistent replay selection",
);
const defaultLegacy = createDocumentCommandReplay(new MockJellyRuntime(initial), initial);
await defaultLegacy.apply({ type: "command", command: { type: "setColor", flavor: "lemon" } });
assert(
  defaultLegacy.app.getState().document.defaults.flavor === "lemon",
  "legacy clips without selection keep the empty initial-selection behavior",
);

const resetTarget = createDefaultDocument();
const resetIntent = captureRecordedCommand(
  { type: "reset" },
  { document: initial, selection: [a!], nextDocument: resetTarget },
)!;
assert(resetIntent.command.type === "loadScene", "reset records its actual initial document target");
await legacy.apply(resetIntent);
equal(
  legacy.app.getState().document,
  { ...resetTarget, nextObjectId: initial.nextObjectId },
  "reset baseline can predate the recording start while identity allocation remains monotonic",
);

const monotonic = new RecordingTimeline();
const timedRecorder = new GestureRecorder(createDefaultDocument());
monotonic.advance(1);
timedRecorder.record({ type: "command", command: { type: "setQuality", quality: "eco" } }, monotonic.elapsedMs);
// Runtime simTime can become zero here after Reset/applyText/prepare; clip time is independent.
monotonic.advance(0.25);
timedRecorder.record(resetIntent, monotonic.elapsedMs);
equal(
  timedRecorder.finish(monotonic.elapsedMs).events.map((event) => event.atMs),
  [1000, 1250],
  "recording clock cannot move backwards after structural scene resets",
);
monotonic.advance(1000);
assert(monotonic.complete && monotonic.elapsedMs === 120000, "independent clock enforces clip duration limit");
let invalidAdvance = false;
try {
  monotonic.advance(Number.NaN);
} catch {
  invalidAdvance = true;
}
assert(invalidAdvance && monotonic.elapsedMs === 120000, "invalid elapsed time cannot poison the recorder clock");

const invalidClip = structuredClone(clip);
(invalidClip.events[0]!.intent as RecordedCommandIntent).selection = [a!, a!];
let invalidSelection = false;
try {
  parseClip(JSON.stringify(invalidClip));
} catch {
  invalidSelection = true;
}
assert(invalidSelection, "clip codec rejects duplicate selection targets");

const empty = createDefaultDocument();
empty.objects = [];
assert(
  captureRecordedCommand({ type: "deleteSelection" }, { document: empty, selection: [] }) === null,
  "no-op deletion records no ambiguous fallback intent",
);
let refused = false;
try {
  await createDocumentCommandReplay(new MockJellyRuntime(initial), initial).apply({
    type: "command",
    command: { type: "exportImage", size: 1080, ratio: 1 },
  });
} catch {
  refused = true;
}
assert(refused, "document replay refuses external renderer operations");

const allocated = createMockApp();
await allocated.app.dispatch({ type: "addText", text: "A" });
const allocatedId = allocated.app.getState().document.objects.at(-1)!.id;
await allocated.app.dispatch({ type: "undo" });
const recordingStart = structuredClone(allocated.app.getState().document);
assert(recordingStart.nextObjectId === 2, "undo leaves document allocator at the monotonic runtime counter");
equal(
  allocated.adapter.captureCheckpoint().document.nextObjectId,
  2,
  "adapter restoration receives the same monotonic allocator document",
);
const addIntent = captureRecordedCommand({ type: "addText", text: "B" }, { document: recordingStart, selection: [] })!;
await allocated.app.dispatch({ type: "addText", text: "B" });
const idAfterUndo = allocated.app.getState().document.objects.at(-1)!.id;
assert(idAfterUndo !== allocatedId, "deleted identities are not reused after undo");
const allocatedReplay = createDocumentCommandReplay(new MockJellyRuntime(recordingStart), recordingStart);
await allocatedReplay.apply(addIntent);
equal(
  allocatedReplay.app.getState().document.objects,
  allocated.app.getState().document.objects,
  "recording after undo assigns identical stable IDs during replay",
);
const beforeAllocatorReset = allocated.app.getState().document.nextObjectId;
await allocated.app.dispatch({ type: "reset" });
equal(allocated.app.getState().document.nextObjectId, beforeAllocatorReset, "Reset never rewinds identity allocation");

// Exercise the public facade with the actual comparison clip and the replay adapter
// contract: only an explicit recorded pause controls physics; transport still advances.
function replayTransport(source: RecordedClip<SceneDocument>) {
  const runtime = new MockJellyRuntime(source.scene);
  let explicitPause = false,
    physicalSeconds = 0,
    editorPauseCalls = 0;
  const adapter: JellyRuntimeAdapter = {
    getCapabilities: (engine) => runtime.getCapabilities(engine),
    captureCheckpoint: () => runtime.captureCheckpoint(),
    restoreCheckpoint: (checkpoint, document) => runtime.restoreCheckpoint(checkpoint, document),
    applyDocument: (command, next, previous) => runtime.applyDocument(command, next, previous),
    perform: (command) => {
      if (command.type === "setPaused") {
        editorPauseCalls++;
        return { ok: true };
      }
      return runtime.perform(command);
    },
  };
  const documentReplay = createDocumentCommandReplay(adapter, source.scene);
  const clock = new ReplayClock(source, {
    apply: async (intent) => {
      if (intent.type !== "command") throw new Error("Command-only test clip expected");
      await documentReplay.apply(intent);
      if (intent.command.type === "setPaused") explicitPause = intent.command.paused === true;
    },
    step: (seconds) => {
      if (!explicitPause) physicalSeconds += seconds;
    },
  });
  return { clock, app: documentReplay.app, state: () => ({ explicitPause, physicalSeconds, editorPauseCalls }) };
}
const lightClip = createComparisonClip(createDefaultDocument(), "light");
const lightReplay = replayTransport(lightClip);
await lightReplay.clock.advanceTo(20_000);
equal(
  lightReplay.state().physicalSeconds,
  0,
  "light scenario keeps the physical scene immobile while the clip advances",
);
equal(lightReplay.clock.elapsedMs, 20_000, "explicit physics pause does not deadlock the replay clock");
const lastLight = lightClip.events
  .filter((event) => event.intent.type === "command" && event.intent.command.type === "setLight")
  .at(-1)!.intent as RecordedCommandIntent;
equal(
  lightReplay.app.getState().document.light,
  lastLight.command.value,
  "light commands after an explicit pause are actually applied",
);
await lightReplay.clock.advanceTo(lightClip.durationMs);
assert(
  lightReplay.clock.complete && !lightReplay.state().explicitPause && lightReplay.state().physicalSeconds === 0,
  "light scenario completes and applies its final explicit resume without adding a physics step",
);

const structuralRecorder = new GestureRecorder(createDefaultDocument());
structuralRecorder.record({ type: "command", command: { type: "applyText", text: "AA" } }, 100);
structuralRecorder.record({ type: "command", command: { type: "setLight", value: { azimuth: 35 } } }, 250);
const structuralReplay = replayTransport(structuralRecorder.finish(500));
await structuralReplay.clock.advanceTo(500);
assert(
  structuralReplay.state().editorPauseCalls > 0,
  "structural text editing really invokes the facade's internal pause",
);
assert(
  Math.abs(structuralReplay.state().physicalSeconds - 0.5) < 1e-8,
  "internal editor pause does not freeze later replay physics",
);
assert(
  structuralReplay.clock.complete &&
    structuralReplay.app.getState().document.text === "AA" &&
    structuralReplay.app.getState().document.light.azimuth === 35,
  "events after a structural pause finish with their intended document values",
);
console.log(`Replay document commands: ${assertions} assertions passed.`);
