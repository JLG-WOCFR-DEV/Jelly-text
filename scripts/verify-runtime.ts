import { Vector3 } from "three/webgpu";
import { createExplorerSession, type ExplorerSessionPorts } from "../src/runtime/explorer-session.ts";
import { createDefaultDocument, createJellyApp, MockJellyRuntime } from "../src/app/index.ts";
import type { RecordedIntent } from "../src/services/recording.ts";
import type { InteractionMode } from "../src/app/types.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { createCanvasDiagnostics, type CanvasDiagnosticsPorts } from "../src/runtime/canvas-diagnostics.ts";
import { createRuntimeReplay, type RuntimeReplayPorts } from "../src/runtime/replay.ts";
import type { GrabState } from "../src/physics/world.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const turns = async () => {
  for (let i = 0; i < 60; i++) await Promise.resolve();
};
const document = createDefaultDocument();
document.objects = [{ ...document.objects[0]!, id: "mascot", mascot: true }];
const app = createJellyApp(new MockJellyRuntime(document), document);
const world = new JellyWorld();
const body = world.spawnBlob("blueberry", true);
body.mascot = true;
body.px = body.pz = 0;
body.py = 0.08;
const recorded: RecordedIntent[] = [];
let entered = 0,
  focused = 0,
  progress = "",
  follow: number[] = [];
let reduced = false;
const input = {
  mode: "move" as InteractionMode,
  controls: { target: new Vector3(), enableDamping: true },
  setMode(mode: InteractionMode) {
    this.mode = mode;
  },
  follow: (...pose: number[]) => {
    follow = pose;
  },
};
// Only the narrow host methods used by this module are doubled. Physics body and facade are real.
const host = {
  objectId: () => "mascot",
  hybrid: { world, positions: () => [{ id: "mascot", position: [body.px, body.py, body.pz] }], grafts: () => [] },
} as unknown as ExplorerSessionPorts["host"];
const session = createExplorerSession({
  host,
  input: input as ExplorerSessionPorts["input"],
  camera: { position: new Vector3(0, 0.1, 0.4) },
  canvas: {
    tabIndex: 0,
    focus: () => {
      focused++;
    },
  },
  app: () => app,
  ui: () => ({
    setProgress: (text) => {
      progress = text;
    },
    setToolMode: (mode) => {
      input.mode = mode;
    },
  }),
  document: () => document,
  reduced: () => reduced,
  recording: () => true,
  record: (intent) => {
    recorded.push(intent);
  },
  entered: () => {
    entered++;
  },
});
session.changeMode("explore");
await turns();
assert(
  entered === 1 && focused === 1 && session.keys.enabled && !input.controls.enableDamping,
  "entry admits a real transaction and focuses the canvas",
);
assert(app.getState().presentation.transaction?.label === "Incarner une mascotte", "Explorer owns a transaction");
session.keys.control("forward", true);
session.keys.control("run", true);
session.keys.control("jump", true);
session.applyIntent();
session.applyIntent();
assert(
  body.control?.z === -1 && body.control.running && body.control.jump,
  "camera relative run and pending jump reach body.control",
);
assert(
  recorded.filter((i) => i.type === "jump").length === 1 && recorded.filter((i) => i.type === "walk").length === 1,
  "jump is an edge and unchanged walk is recorded once",
);
body.py = -1;
session.recoverAndFollow();
assert(body.py >= 0.18 && !body.control && follow[1] === body.py, "recovery releases control and follows safe pose");
session.returnToStart();
await turns();
assert(
  app.getState().presentation.transaction?.label === "Explorer",
  "return cancels and readmits the Explorer transaction",
);
reduced = true;
session.changeMode("move");
await turns();
assert(
  !session.keys.enabled && !body.control && !input.controls.enableDamping && !app.getState().presentation.transaction,
  "leave releases controls, commits and respects reduced motion",
);
assert(
  recorded.at(-1)?.type === "walk" && (recorded.at(-1) as { active?: boolean }).active === false,
  "leave records one final stop",
);
const size = recorded.length;
session.flushRecordedWalk();
assert(recorded.length === size, "flushing twice adds no stop");
session.resetRecording();
await app.dispatch({ type: "select", ids: ["mascot"] });
await app.dispatch({ type: "deleteSelection" });
session.changeMode("explore");
await turns();
assert(
  input.mode === "move" && !session.keys.enabled && progress.includes("Ajoute une mascotte"),
  "missing mascot returns to move with the established message",
);
const dataset: DOMStringMap = { reach: "stale", caress: "1", readingPhase: "stale", bodyEvent: "stale" };
let withPose = true;
const counter = { liveCount: () => 3 };
const diagnosticHost = {
  ...host,
  metrics: () => ({ bricks: 12, dirtyBricks: 2, allocatedBufferBytes: 42 }),
  samples: () => world.samples(),
  tethers: () => [],
} as unknown as CanvasDiagnosticsPorts["host"];
const canvasDiagnostics = createCanvasDiagnostics({
  dataset,
  host: diagnosticHost,
  input: { grab: null },
  salon: { group: { visible: true }, meshCount: 13 },
  contactShadows: { mesh: { count: 1 } },
  mascotFaces: { pose: () => undefined, report: () => [] },
  mascotBubbles: counter,
  freeBubbles: counter,
  inclusions: counter,
  eatenLetters: counter,
  quality: { getSettings: () => ({ pixelBudget: 1_000_000, causticSize: 256 }) },
  pokes: new Map([[body.id, [1, 2]]]),
  mascotBody: () => (withPose ? body : null),
  readingAttention: () => undefined,
  welcomeCue: () => undefined,
  memory: () => ({ geometries: 4, textures: 5 }),
  state: () => ({ document, time: 1.23456, paused: true, touch: null }),
  ui: () => null,
});
canvasDiagnostics.paint();
assert(
  dataset.simulationTime === "1.235" && dataset.paused === "1" && dataset.bricks === "12" && dataset.allocated === "42",
  "diagnostic precision and resource values remain established",
);
assert(
  dataset.mascot === `${body.px.toFixed(3)},${body.py.toFixed(3)},${body.pz.toFixed(3)},${body.yaw.toFixed(3)}` &&
    dataset.taps === "2" &&
    dataset.freeBubbles === "3",
  "pose and effect counters preserve formatting",
);
assert(
  !("reach" in dataset) && !("caress" in dataset) && !("readingPhase" in dataset) && !("bodyEvent" in dataset),
  "optional stale diagnostics are removed",
);
withPose = false;
canvasDiagnostics.paint();
assert(
  !("mascot" in dataset) && !("running" in dataset) && !("contactDepth" in dataset),
  "missing mascot clears pose diagnostics",
);
for (let i = 0; i < 44; i++) canvasDiagnostics.frame(16, false, null);
assert(!("p95" in dataset), "frame statistics wait for 45 accepted frames");
canvasDiagnostics.frame(18, false, { id: "test" as never });
assert(
  dataset.p95 === "16.0" &&
    dataset.median === "16.0" &&
    dataset.frameSamples === "45" &&
    dataset.transaction === "test",
  "frame statistics and transaction preserve values",
);
canvasDiagnostics.frame(900, false, null);
canvasDiagnostics.frame(20, true, null);
assert(
  dataset.frameSamples === "45" && dataset.transaction === "",
  "interruptions and boot frames do not contaminate frame samples",
);
canvasDiagnostics.reset();
assert(
  !("p95" in dataset) && !("median" in dataset) && dataset.frameSamples === "45",
  "reset matches the existing contract, including the retained sample label",
);
const mock = new MockJellyRuntime(document);
let replaySeconds = 0,
  grabs = 0,
  ended = 0,
  observedGrab: GrabState | null = null,
  stamp = 0,
  transportPaused = false,
  transportPlaying = false,
  presented = 0;
const replayHost = {
  ...host,
  physicalId: (id: string) => (id === "mascot" ? body.id : null),
  samples: () => world.samples(),
  capture: () => ({ mode: "hybrid", state: {} }),
  restore: async () => {},
  apply: async () => {},
  dispose: () => {},
  beginGrab: () => {
    grabs++;
  },
  endGrab: () => {
    ended++;
  },
  step: (_seconds: number, grab: GrabState | null) => {
    observedGrab = grab;
    world.step(grab, false);
  },
} as unknown as RuntimeReplayPorts["host"];
const replay = createRuntimeReplay({
  host: replayHost,
  capabilities: (engine) => mock.getCapabilities(engine),
  document: () => document,
  applyDocument: async () => {},
  advanceTime: (seconds) => {
    replaySeconds += seconds;
  },
  prepare: async () => {
    replay.reset();
  },
  paused: () => transportPaused,
  setPaused: (value) => {
    transportPaused = value;
  },
  setPlaying: (value) => {
    transportPlaying = value;
  },
  presentPlayback: () => {
    presented++;
  },
  nextFrame: async () => (stamp += 16),
  capture: async () => new Blob(),
  aspect: () => 1,
  progress: () => {},
});
await replay.apply({ type: "walk", objectId: "mascot", x: 1, z: 0 });
replay.step(1 / 240);
assert(body.control?.x === 1 && body.control.running === false, "old clips replay walking without running");
await replay.apply({ type: "jump", objectId: "mascot" });
replay.step(1 / 240);
assert(!body.control?.jump, "replay jump is consumed by the physical step once");
await replay.apply({ type: "walk", objectId: "mascot", x: 0, z: 0, active: false });
replay.step(1 / 240);
assert(!body.control && !body.climbing, "recorded stop releases the physical grip");
await replay.apply({ type: "grab-start", objectId: "mascot", localPoint: [0, 0, 0], target: [0.1, 0.2, 0.3] });
await replay.apply({ type: "grab-move", objectId: "mascot", target: [0.2, 0.3, 0.4] });
replay.step(1 / 240);
assert(
  grabs === 1 && (observedGrab as GrabState | null)?.targetX === 0.2,
  "replay grab anchors and targets reach physics",
);
await replay.apply({ type: "grab-end", objectId: "mascot" });
replay.step(1 / 240);
assert(ended === 1 && observedGrab === null, "grab end clears the replay constraint");
await replay.apply({ type: "command", command: { type: "setPaused", paused: true } });
const beforePause = replaySeconds;
replay.step(1);
assert(replaySeconds === beforePause, "only explicit clip pause stops physical time");
await replay.apply({ type: "command", command: { type: "setPaused", paused: false } });
replay.step(1 / 240);
assert(replaySeconds > beforePause, "clip resume restores physical steps");
replay.reset();
const source = {
  format: "jelly-clip" as const,
  version: 1 as const,
  scene: document,
  durationMs: 32,
  sampleHz: 60,
  events: [],
  loop: false as const,
};
const result = await replay.play(source, new AbortController().signal);
assert(
  result.completed && presented === 2 && !transportPlaying && !replay.hasTransport(),
  "playback uses frame timestamps, presents and clears transport",
);
let missing = false;
try {
  await replay.apply({ type: "jump", objectId: "absent" });
} catch {
  missing = true;
}
assert(missing, "missing replay targets retain their error");
console.log(`verify-runtime: ${assertions} assertions passed`);
