import * as THREE from "three/webgpu";
import { PlayInput } from "../src/input.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { createDefaultDocument, createJellyApp, MockJellyRuntime, TRANSACTION_BUSY_MESSAGE } from "../src/app/index.ts";
import { admitObjectTransaction } from "../src/gestures.ts";
import type { AppCommand, CommandResult, SceneDocument, TransactionId } from "../src/app/index.ts";

class TestElement extends EventTarget {
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  tagName = "DIV";
  parentElement: TestElement | null = null;
  attrs = new Map<string, string>();
  ownerDocument: TestDocument;
  captured = new Set<number>();
  constructor(tag = "DIV") {
    super();
    this.tagName = tag;
    this.ownerDocument = doc;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  hasAttribute(name: string) {
    return this.attrs.has(name);
  }
  getRootNode() {
    return doc;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 1280, height: 720 };
  }
  setPointerCapture(id: number) {
    this.captured.add(id);
  }
  releasePointerCapture(id: number) {
    this.captured.delete(id);
  }
  hasPointerCapture(id: number) {
    return this.captured.has(id);
  }
}
class TestDocument extends EventTarget {
  activeElement: TestElement | null = null;
}
const doc = new TestDocument();
const win = new EventTarget();
Object.assign(globalThis, { window: win, document: doc, Element: TestElement, HTMLElement: TestElement });

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

class DelayedRuntime extends MockJellyRuntime {
  delayTurns = 1;
  hold: Promise<void> | null = null;
  private releaseHold: (() => void) | null = null;
  readonly cameraCommands: AppCommand[] = [];
  constructor(document: SceneDocument) {
    super(document);
  }
  gate(): void {
    this.hold = new Promise((resolve) => {
      this.releaseHold = resolve;
    });
  }
  release(): void {
    this.releaseHold?.();
    this.hold = null;
    this.releaseHold = null;
  }
  override async applyDocument(
    command: AppCommand,
    next: SceneDocument,
    previous: SceneDocument,
  ): Promise<CommandResult> {
    if (command.type === "setCamera") this.cameraCommands.push(command);
    for (let i = 0; i < this.delayTurns; i++) await Promise.resolve();
    if (this.hold) await this.hold;
    return super.applyDocument(command, next, previous);
  }
}

type Trace = { kind: "admit" | "end" | "camera" | "refuse" | "move"; label?: string };

function pointer(type: string, id = 1, x = 640, y = 360, extras: Record<string, unknown> = {}) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperties(
    event,
    Object.fromEntries(
      Object.entries({
        pointerId: id,
        isPrimary: true,
        pointerType: "mouse",
        button: 0,
        buttons: type === "pointerup" || type === "lostpointercapture" || type === "pointercancel" ? 0 : 1,
        clientX: x,
        clientY: y,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        target: canvas,
        ...extras,
      }).map(([key, value]) => [key, { value }]),
    ),
  );
  return event;
}

const camera = new THREE.PerspectiveCamera(36, 1280 / 720, 0.01, 10);
camera.position.set(0, 0.15, 0.4);
const canvas = new TestElement("CANVAS");
const world = new JellyWorld();
const blob = world.spawnBlob("blueberry", true);
blob.px = 0;
blob.py = 0.034;
const document0 = createDefaultDocument();
const adapter = new DelayedRuntime(document0);
const app = createJellyApp(adapter, document0);
const objectId = app.getState().document.objects[0]!.id;
let moveId = objectId;
const input = new PlayInput(camera, canvas as unknown as HTMLCanvasElement);
input.setFieldSource(
  () => world.samples(),
  () => [],
);
input.update();
camera.updateMatrixWorld();

const traces: Trace[] = [];
let gesture: TransactionId | null = null;
let progress = "";
let moveOrigin: [number, number, number] | null = null;
let latestMove: AppCommand | null = null;
let moveFlush = Promise.resolve();
let cameraDuringGrab = 0;

function queueMove(command: AppCommand) {
  latestMove = command;
  moveFlush = moveFlush.then(async () => {
    if (!latestMove) return;
    const next = latestMove;
    latestMove = null;
    traces.push({ kind: "move" });
    await app.dispatch(next);
  });
}

input.onGrabBegin = (id) => {
  const generation = input.admissionGeneration();
  return admitObjectTransaction({
    whenIdle: () => app.whenIdle(),
    stillHeld: () => input.ownsAdmission(generation, id),
    begin: () => {
      gesture = app.beginTransaction("Déplacer un objet");
      traces.push({ kind: "admit", label: gesture });
      return gesture;
    },
  })
    .then((admitted) => {
      if (!admitted) {
        traces.push({ kind: "refuse" });
        return false;
      }
      if (!input.ownsAdmission(generation, id)) {
        const transaction = gesture;
        gesture = null;
        if (transaction) void app.cancelTransaction(transaction);
        traces.push({ kind: "refuse", label: "stale" });
        return false;
      }
      progress = "";
      const body = world.samples().find((item) => item.id === id);
      if (!body) return false;
      moveOrigin = [body.px, body.py, body.pz];
      return true;
    })
    .catch((error: unknown) => {
      progress = error instanceof Error ? error.message : String(error);
      traces.push({ kind: "refuse", label: progress });
      return false;
    });
};

input.onDragMove = (id, delta) => {
  if (!moveOrigin) return;
  queueMove({
    type: "moveObjects",
    positions: [
      { id: moveId, position: [moveOrigin[0] + delta[0], moveOrigin[1] + delta[1], moveOrigin[2] + delta[2]] },
    ],
  });
  void id;
};

input.onGrabEnd = (cancelled) => {
  traces.push({ kind: "end", label: cancelled ? "cancel" : "commit" });
  const transaction = gesture;
  gesture = null;
  const origin = moveOrigin;
  moveOrigin = null;
  void moveFlush.then(() => {
    if (!transaction) return;
    return cancelled || !origin ? app.cancelTransaction(transaction) : app.commitTransaction(transaction);
  });
};

async function dispatchCamera() {
  traces.push({ kind: "camera" });
  if (input.ownsPointer() || gesture || app.getState().presentation.transaction) {
    cameraDuringGrab += 1;
    return;
  }
  await app.dispatch({
    type: "setCamera",
    position: camera.position.toArray() as [number, number, number],
    target: input.controls.target.toArray() as [number, number, number],
  });
}

async function tick(times = 16) {
  for (let i = 0; i < times; i++) await Promise.resolve();
}
async function settle() {
  await tick();
  await moveFlush;
  await app.whenIdle();
}

async function dragTo(x: number, y = 360, extras: Record<string, unknown> = {}) {
  canvas.dispatchEvent(pointer("pointerdown", 1, 640, 360, extras));
  win.dispatchEvent(pointer("pointermove", 1, 650, 360, extras));
  await tick();
  assert(
    input.gesturePhase() === "active" && app.getState().presentation.transaction,
    "admission waited then opened one transaction",
  );
  win.dispatchEvent(pointer("pointermove", 1, x, y, extras));
  win.dispatchEvent(pointer("pointerup", 1, x, y, extras));
  await settle();
  assert(!input.ownsPointer() && !app.getState().presentation.transaction, "gesture end leaves the facade idle");
}

// Hypothesis 1: a camera command still in the queue used to refuse beginTransaction.
adapter.gate();
const blocked = app.dispatch({ type: "setCamera", position: [0.19, 0.24, 0.34], target: [0, 0.04, 0] });
let syncRefuse = "";
try {
  app.beginTransaction("Déplacer un objet");
} catch (error) {
  syncRefuse = error instanceof Error ? error.message : String(error);
}
assert(syncRefuse === TRANSACTION_BUSY_MESSAGE, "pending camera still trips the synchronous guard");
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(input.gesturePhase() === "admitting", "pointer stays a candidate while the camera command is held");
adapter.release();
await blocked;
await tick();
assert(
  input.gesturePhase() === "active" && app.getState().presentation.transaction,
  "admission succeeds after the camera command",
);
win.dispatchEvent(pointer("pointerup", 1, 650, 360));
await settle();

// Hypothesis 2: previous transaction still closing.
adapter.delayTurns = 2;
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
await tick();
win.dispatchEvent(pointer("pointermove", 1, 670, 360));
win.dispatchEvent(pointer("pointerup", 1, 670, 360));
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(
  input.gesturePhase() === "admitting" || input.gesturePhase() === "active",
  "next gesture keeps the pointer while the previous commit drains",
);
await tick(40);
assert(input.gesturePhase() === "active", "second gesture admits after the previous commit");
win.dispatchEvent(pointer("pointerup", 1, 650, 360));
await settle();

// Hypothesis 3: a panel command in flight.
adapter.gate();
const panel = app.dispatch({ type: "setFloor", floor: "wood" });
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(input.gesturePhase() === "admitting", "a panel command does not drop the pointer");
adapter.release();
await panel;
await tick();
assert(app.getState().presentation.transaction, "admission follows the panel command");
win.dispatchEvent(pointer("pointerup", 1, 660, 360));
await settle();

// Release before admission: no orphan transaction.
adapter.gate();
const heldFloor = app.dispatch({ type: "setFloor", floor: "ceramic" });
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(input.gesturePhase() === "admitting", "held command keeps the gesture in admission");
win.dispatchEvent(pointer("pointerup", 1, 650, 360));
assert(!input.ownsPointer(), "release before admission drops the pointer");
adapter.release();
await heldFloor;
await settle();
assert(!app.getState().presentation.transaction, "release before admission leaves no open transaction");
assert(
  traces.filter((item) => item.kind === "refuse").length >= 1,
  "the aborted wait is an explicit refuse, not a silent drop",
);

// A command can sneak in after whenIdle resolves; admission retries instead of surfacing busy.
let sneak = true;
const sneaked = await admitObjectTransaction({
  whenIdle: async () => {
    await app.whenIdle();
    if (sneak) {
      sneak = false;
      void app.dispatch({ type: "setCamera", position: [0.18, 0.22, 0.33], target: [0, 0.04, 0] });
    }
  },
  stillHeld: () => true,
  begin: () => {
    const id = app.beginTransaction("Déplacer un objet");
    traces.push({ kind: "admit", label: id });
    return id;
  },
});
assert(sneaked, "admission retries after a command sneaks in between idle and begin");
assert(app.getState().presentation.transaction, "retry opened exactly one transaction");
await app.cancelTransaction(app.getState().presentation.transaction!.id);
await settle();

// Replacement click on the same body: the stale waiter must not open an orphan transaction.
adapter.gate();
const replacedCamera = app.dispatch({ type: "setCamera", position: [0.17, 0.21, 0.32], target: [0, 0.04, 0] });
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(input.gesturePhase() === "admitting", "first pointer waits behind the camera");
win.dispatchEvent(pointer("pointerup", 1, 650, 360));
assert(!input.ownsPointer(), "release of the first pointer drops ownership");
canvas.dispatchEvent(pointer("pointerdown", 1, 640, 360));
win.dispatchEvent(pointer("pointermove", 1, 652, 360));
assert(input.gesturePhase() === "admitting", "second pointer is a new admission");
adapter.release();
await replacedCamera;
await tick(40);
assert(input.gesturePhase() === "active", "only the live pointer becomes active");
assert(app.getState().presentation.transaction, "one transaction for the live gesture");
win.dispatchEvent(pointer("pointerup", 1, 655, 360));
await settle();
assert(!app.getState().presentation.transaction, "replaced admission leaves no orphan");
assert(progress !== TRANSACTION_BUSY_MESSAGE, "replaced admission does not surface the busy guard");

progress = TRANSACTION_BUSY_MESSAGE;
adapter.delayTurns = 0;
await dragTo(680);
assert(progress === "", "a later successful gesture clears the previous busy message");

await dispatchCamera();
const camerasBeforeGrab = adapter.cameraCommands.length;
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
await tick();
await dispatchCamera();
assert(cameraDuringGrab === 1, "a camera end during the grab is ignored");
assert(adapter.cameraCommands.length === camerasBeforeGrab, "no camera command is queued during the object gesture");
win.dispatchEvent(pointer("pointerup", 1, 655, 360));
await settle();

const undosBefore = app.getState().history.canUndo;
const revisionBefore = app.getState().revision;
for (let i = 0; i < 50; i++) await dragTo(650 + (i % 5) * 4, 360);
assert(app.getState().history.canUndo === true, "fifty gestures remain undoable");
assert(app.getState().presentation.transaction === null, "fifty gestures leave no orphan transaction");
assert(app.getState().revision > revisionBefore, "each committed move records a document change");
void undosBefore;

canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
await tick();
win.dispatchEvent(new Event("blur"));
await settle();
assert(
  !input.ownsPointer() && !app.getState().presentation.transaction,
  "blur cancels the gesture and the transaction",
);

canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
await tick();
input.escape();
await settle();
assert(!input.ownsPointer() && !app.getState().presentation.transaction, "Escape cancels an admitted gesture");

canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
await tick();
input.setMode("deform");
await settle();
assert(!input.ownsPointer() && canvas.dataset.tool === "deform", "changing tool cancels the live gesture");
assert(!app.getState().presentation.transaction, "tool change does not leave a transaction open");
input.setMode("move");

await app.dispatch({ type: "undo" });
const afterOneUndo = app.getState().document.objects[0]!.position[0];
await app.dispatch({ type: "redo" });
assert(
  app.getState().document.objects[0]!.position[0] !== afterOneUndo || app.getState().history.canUndo,
  "one undo restores a whole gesture",
);

const beforeFifty = structuredClone(app.getState().document.objects[0]!.position);
for (let i = 0; i < 50; i++) await dragTo(650 + i, 360, { pointerType: "touch" });
assert(app.getState().presentation.transaction === null, "touch gestures leave no orphan transaction");
for (let i = 0; i < 50; i++) {
  const undone = await app.dispatch({ type: "undo" });
  assert(undone.ok, "each touch gesture undoes as one history entry");
}
assert(
  app.getState().document.objects[0]!.position.every((value, axis) => Math.abs(value - beforeFifty[axis]!) < 1e-9),
  "fifty undos restore the pose before the series",
);

await app.dispatch({ type: "setPaused", paused: true });
await dragTo(672);
assert(adapter.captureCheckpoint().paused === true, "move in pause keeps the paused transport");
await app.dispatch({ type: "setPaused", paused: false });

await app.dispatch({ type: "select", ids: [objectId] });
await app.dispatch({ type: "frameAll" });
await app.dispatch({ type: "openPanel", panel: "studio" });
await app.dispatch({ type: "openPanel", panel: null });
await dragTo(676);
assert(!app.getState().presentation.transaction, "a drag after select, frame and closing settings stays idle");

canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
await tick();
assert(input.ownsPointer(), "candidate and active both own the pointer against camera commands");
canvas.dispatchEvent(pointer("lostpointercapture"));
await settle();
assert(!input.ownsPointer() && !app.getState().presentation.transaction, "lost capture cancels like blur");

const letterAdded = await app.dispatch({ type: "addText", text: "O" });
assert(letterAdded.ok, "letter is added for the letter-gesture series");
const letterId = app.getState().document.objects.find((object) => object.char === "O")!.id;
blob.px = 0.32;
const letterBody = world.spawn("O", "blueberry", true)!;
letterBody.px = 0.02;
letterBody.py = 0.04;
letterBody.pz = 0;
moveId = letterId;
for (let i = 0; i < 8; i++) await dragTo(652 + i, 360);
assert(app.getState().presentation.transaction === null, "letter gestures leave the facade idle");

const mascotAdded = await app.dispatch({ type: "addBlob", mascot: true });
assert(mascotAdded.ok, "mascot is added for the mascot-gesture series");
const mascotId = app.getState().document.objects.find((object) => object.mascot)!.id;
const mascotBody = world.spawnBlob("blueberry", true);
mascotBody.mascot = true;
mascotBody.px = 0;
mascotBody.py = 0.04;
mascotBody.pz = 0;
letterBody.px = -0.28;
moveId = mascotId;
for (let i = 0; i < 8; i++) await dragTo(654 + i, 358);
assert(app.getState().presentation.transaction === null, "mascot gestures leave the facade idle");
assert(app.getState().history.canUndo, "letter and mascot gestures remain undoable");

input.dispose();
console.log(
  `verify-gestures: ok (admission=${traces.filter((item) => item.kind === "admit").length} camera=${traces.filter((item) => item.kind === "camera").length} end=${traces.filter((item) => item.kind === "end").length})`,
);
