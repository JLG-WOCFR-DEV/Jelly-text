import * as THREE from "three/webgpu";
import { LONG_PRESS_MS, PlayInput } from "../src/input.ts";
import { consumeTextInput } from "../src/ui/text-input.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { ExploreInput } from "../src/explore.ts";
import { admitObjectTransaction } from "../src/gestures.ts";
import type { GrabState } from "../src/physics/world.ts";
// Minimal DOM surface: events travel through the production PlayInput listeners.
// These tests supplement a real-browser capture/IME smoke test, not emulate layout.
class TestElement extends EventTarget {
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  value = "";
  tagName = "DIV";
  parentElement: TestElement | null = null;
  attrs = new Map<string, string>();
  ownerDocument: TestDocument;
  clientHeight = 720;
  clientWidth = 1280;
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
  closest(selector: string): TestElement | null {
    let el: TestElement | null = this;
    while (el) {
      if (
        selector.split(",").some((part) => {
          const s = part.trim();
          const role = s.match(/^\[role="(.+)"\]$/);
          if (role) return el!.getAttribute("role") === role[1];
          if (s === "input" || s === "textarea" || s === "select" || s === "button" || s === "a[href]")
            return el!.tagName === s.toUpperCase();
          if (s.startsWith("[contenteditable")) return el!.hasAttribute("contenteditable");
          if (s === "[data-jelly-ui]") return el!.hasAttribute("data-jelly-ui");
          if (s === '[role="dialog"]') return el!.getAttribute("role") === "dialog";
          if (s === '[role="button"]') return el!.getAttribute("role") === "button";
          return false;
        })
      )
        return el;
      el = el.parentElement;
    }
    return null;
  }
  get isContentEditable(): boolean {
    return this.attrs.get("contenteditable") === "true" || !!this.parentElement?.isContentEditable;
  }
}
class TestInput extends TestElement {
  constructor() {
    super("INPUT");
  }
}
class TestDocument extends EventTarget {
  activeElement: TestElement | null = null;
}
const doc = new TestDocument(),
  win = new EventTarget();
Object.assign(globalThis, {
  window: win,
  document: doc,
  Element: TestElement,
  HTMLElement: TestElement,
  HTMLInputElement: TestInput,
  HTMLTextAreaElement: class extends TestElement {},
});
function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
function keyboard(key: string, target: TestElement, extras: Record<string, unknown> = {}) {
  const e = new Event("keydown", { cancelable: true });
  Object.defineProperties(
    e,
    Object.fromEntries(
      Object.entries({
        key,
        target,
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
        isComposing: false,
        composedPath: () => [target],
        ...extras,
      }).map(([k, v]) => [k, { value: v }]),
    ),
  );
  return e;
}
const camera = new THREE.PerspectiveCamera(36, 1280 / 720, 0.01, 10);
camera.position.set(0, 0.15, 0.4);
const canvas = new TestElement("CANVAS");
const input = new PlayInput(camera, canvas as unknown as HTMLCanvasElement);
input.controls.target.set(0, 0, 0);
camera.position.set(0, 0.04, 0.12);
input.follow(0, 0.35, 0);
assert(
  0.35 - input.controls.target.y <= 0.07 + 1e-9,
  "fast vertical motion cannot leave the body outside the followed frame",
);
for (let i = 0; i < 120; i++) input.follow(0, 0.35, 0);
assert(
  input.controls.target.y > 0.34 && camera.position.distanceTo(input.controls.target) >= 0.5 - 1e-9,
  "exploration follows the full body height and leaves room for wall jumps",
);
input.controls.target.set(0, 0, 0);
camera.position.set(0, 0.15, 0.4);
let insertions: string[] = [];
input.typed = (char) => insertions.push(char);
const editor = new TestElement();
editor.setAttribute("contenteditable", "true");
const child = new TestElement("SPAN");
child.parentElement = editor;
win.dispatchEvent(keyboard("A", child));
assert(insertions.length === 0, "scene shortcut must not type from a nested contenteditable child");
const focused = new TestInput();
doc.activeElement = focused;
win.dispatchEvent(keyboard("B", canvas));
assert(insertions.length === 0, "focused editor owns keyboard even when event target is canvas");
doc.activeElement = null;
const portal = new TestElement();
portal.setAttribute("contenteditable", "true");
win.dispatchEvent(keyboard("C", canvas, { composedPath: () => [canvas, portal] }));
assert(insertions.length === 0, "composed path protects shadow or portalled editor");
const button = new TestElement("BUTTON");
win.dispatchEvent(keyboard("D", button));
assert(insertions.length === 0, "buttons never generate scene characters");
win.dispatchEvent(keyboard("E", canvas, { isComposing: true }));
assert(insertions.length === 0, "IME event never generates scene character");
const prevented = keyboard("F", canvas);
prevented.preventDefault();
win.dispatchEvent(prevented);
assert(insertions.length === 0, "already owned keyboard event ignored");
win.dispatchEvent(keyboard("L", canvas));
win.dispatchEvent(keyboard("L", canvas));
assert(insertions.join("") === "LL", "rapid repeated scene keys each insert");
let deletes = 0,
  undos = 0,
  redos = 0,
  escapes = 0;
input.slurp = () => deletes++;
input.undo = () => undos++;
input.redo = () => redos++;
input.onEscape = () => escapes++;
const capture = new TestInput();
const chunks: string[] = [];
const releaseText = consumeTextInput(capture as unknown as HTMLInputElement, (text) => chunks.push(text));
capture.value = "AA";
win.dispatchEvent(keyboard("Backspace", capture));
assert(deletes === 0, "nonempty typing capture owns native deletion");
capture.value = "";
const del = keyboard("Backspace", capture);
win.dispatchEvent(del);
assert(deletes === 1 && del.defaultPrevented, "empty dedicated capture routes one deletion");
const shell = new TestElement();
shell.setAttribute("data-jelly-ui", "true");
capture.parentElement = shell;
doc.activeElement = capture;
capture.value = "";
const nested = keyboard("Backspace", capture);
win.dispatchEvent(nested);
assert(deletes === 2 && nested.defaultPrevented, "empty capture inside data-jelly-ui still deletes one scene object");
insertions.length = 0;
const typedInCapture = keyboard("H", capture);
win.dispatchEvent(typedInCapture);
assert(insertions.length === 0, "PlayInput does not type while the capture field owns insertion");
capture.parentElement = null;
doc.activeElement = null;
insertions.length = 0;
win.dispatchEvent(keyboard("J", canvas));
assert(insertions.join("") === "J", "canvas typing still inserts after the capture blurs");
win.dispatchEvent(keyboard("Backspace", button));
assert(deletes === 2, "button backspace cannot remove scene object");
win.dispatchEvent(keyboard("z", canvas, { metaKey: true }));
win.dispatchEvent(keyboard("z", canvas, { ctrlKey: true, shiftKey: true }));
assert(undos === 1 && redos === 1, "platform undo and redo shortcuts");
win.dispatchEvent(keyboard("z", focused, { ctrlKey: true }));
assert(undos === 1, "native text undo remains native");
win.dispatchEvent(keyboard("Escape", canvas));
assert(escapes === 1, "Escape closes tool and never resets scene");
capture.dispatchEvent(new Event("compositionstart"));
capture.value = "E";
capture.dispatchEvent(new Event("input"));
assert(capture.value === "E" && chunks.length === 0, "composition remains intact until commit");
capture.value = "É";
capture.dispatchEvent(new Event("compositionend"));
capture.dispatchEvent(new Event("input"));
assert(chunks.join("") === "É", "IME commit consumed once");
capture.value = "JELLYAAAA";
capture.dispatchEvent(new Event("input"));
assert(chunks[1] === "JELLYAAAA", "paste and repeated characters stay whole");
releaseText();
capture.value = "Z";
capture.dispatchEvent(new Event("input"));
assert(chunks.length === 2, "text subscription disposal removes listeners");
assert(capture.dataset.jellyTextCapture === undefined, "text ownership marker removed on dispose");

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
        buttons: type === "pointerup" ? 0 : 1,
        clientX: x,
        clientY: y,
        timeStamp: performance.now(),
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
const world = new JellyWorld();
const blob = world.spawnBlob("lime", true);
blob.px = 0;
blob.py = 0.034;
input.setFieldSource(
  () => world.samples(),
  () => [],
);
input.update();
camera.updateMatrixWorld();
let begins = 0,
  ends: boolean[] = [],
  selections: (number | null)[] = [];
input.onSelect = (id) => selections.push(id);
input.onGrabBegin = () => {
  begins++;
};
input.onGrabEnd = (cancelled) => ends.push(cancelled);
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointerup"));
assert(begins === 0 && selections.at(-1) === blob.id, "click selects without starting drag transaction");
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 641, 360));
assert(begins === 0, "sub-threshold motion stays a click");
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(begins === 1 && input.grab?.bodyId === blob.id, "threshold begins one grab");
win.dispatchEvent(pointer("pointerup", 2, 650, 360));
assert(input.grab !== null, "another pointer cannot release active grab");
win.dispatchEvent(pointer("pointercancel", 1, 650, 360));
assert(
  input.grab === null && ends[0] === true && input.controls.enabled,
  "pointercancel restores interaction ownership",
);
canvas.dispatchEvent(pointer("lostpointercapture"));
assert(ends.length === 1, "late capture loss does not finish twice");
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
win.dispatchEvent(new Event("blur"));
assert(ends[1] === true && input.grab === null, "window blur cancels exactly once");
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
win.dispatchEvent(keyboard("Escape", canvas));
assert(ends[2] === true && escapes === 1, "Escape cancels current gesture before closing tools");
const menuPopup = new TestElement("DIV");
menuPopup.setAttribute("role", "menu");
const menuItem = new TestElement("BUTTON");
menuItem.setAttribute("role", "menuitem");
menuItem.parentElement = menuPopup;
win.dispatchEvent(keyboard("Escape", menuItem));
assert(escapes === 1, "an open menu owns Escape before scene tools");
menuPopup.setAttribute("hidden", "");
win.dispatchEvent(keyboard("Escape", menuItem));
assert(escapes === 2, "a closed menu lets Escape reach the scene");
capture.dataset.jellyTextCapture = "true";
capture.value = "Gelée";
win.dispatchEvent(keyboard("Escape", capture));
assert(escapes === 2, "nonempty text keeps Escape");
capture.value = "";
win.dispatchEvent(keyboard("Escape", capture));
assert(escapes === 3, "empty capture Escape stays a scene shortcut");
delete capture.dataset.jellyTextCapture;
win.dispatchEvent(keyboard("Escape", canvas, { isComposing: true }));
assert(escapes === 3, "IME Escape is ignored");
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
win.dispatchEvent(pointer("pointerup", 1, 650, 360));
assert(ends[3] === false && input.grab === null, "pointerup commits grab");
input.onGrabBegin = () => false;
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(input.grab === null && input.controls.enabled && ends.length === 4, "refused grab cannot move or commit");
canvas.dispatchEvent(pointer("pointerdown", 1, 10, 10));
win.dispatchEvent(pointer("pointerup", 1, 10, 10));
assert(selections.at(-1) === null, "background click clears selection");
let queuedSelection = 0,
  acceptedBeforeSelection = false;
input.onSelect = () => {
  queuedSelection++;
};
input.onGrabBegin = () => {
  acceptedBeforeSelection = queuedSelection === 0;
  return acceptedBeforeSelection;
};
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(
  acceptedBeforeSelection && queuedSelection === 1 && input.grab !== null,
  "transaction begins before selection enqueues a pending command",
);
win.dispatchEvent(pointer("pointerup", 1, 650, 360));
let asyncAdmitted = false,
  asyncEnded = 0;
input.onSelect = () => {};
input.onGrabBegin = () =>
  Promise.resolve(true).then(() => {
    asyncAdmitted = true;
    return true;
  });
input.onGrabEnd = () => {
  asyncEnded++;
};
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
assert(input.gesturePhase() === "admitting" && input.ownsPointer(blob.id), "async admission keeps the pointer");
await Promise.resolve();
await Promise.resolve();
assert(asyncAdmitted && input.gesturePhase() === "active", "async admission becomes an active grab");
win.dispatchEvent(pointer("pointerup", 1, 650, 360));
assert(asyncEnded === 1 && !input.ownsPointer(), "async grab still ends once");
let late = false;
input.onGrabBegin = () =>
  new Promise((resolve) =>
    setTimeout(() => {
      late = true;
      resolve(true);
    }, 0),
  );
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 650, 360));
win.dispatchEvent(pointer("pointerup", 1, 650, 360));
await new Promise((resolve) => setTimeout(resolve, 20));
assert(late && !input.ownsPointer() && input.grab === null, "release before admission ignores a late approval");
// Imported scenes may position the camera farther than the old 0.9 m pick limit.
camera.position.set(0, 0.034, 1.4);
camera.lookAt(0, 0.034, 0);
camera.updateMatrixWorld();
let deltaX = 0;
input.onGrabBegin = () => true;
input.onDragMove = (_id, delta) => {
  deltaX = delta[0];
};
input.setMode("move");
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 655, 360));
assert(input.grab?.bodyId === blob.id && deltaX > 0, "distant objects can be picked and emit world-space movement");
input.setMode("deform");
assert(
  input.grab === null && input.controls.enabled && canvas.dataset.tool === "deform",
  "switching tools cancels an active pointer safely",
);
let bounces = 0;
input.onBounce = () => bounces++;
win.dispatchEvent(keyboard(" ", canvas));
assert(bounces === 1, "Space bounces in edit modes");
const explore = new ExploreInput();
input.explore = explore;
explore.enabled = true;
input.setMode("explore");
win.dispatchEvent(keyboard(" ", canvas));
assert(bounces === 1 && explore.consumeJump(), "Space jumps in explore and does not bounce");
insertions.length = 0;
win.dispatchEvent(keyboard("z", canvas));
assert(insertions.length === 0 && explore.buttons().forward, "AZERTY Z walks instead of typing");
explore.clear();
const chromeButton = new TestElement("BUTTON");
win.dispatchEvent(keyboard("q", chromeButton));
assert(explore.buttons().left, "AZERTY Q strafes even when a toolbar button is focused");
const exploreEscapes = escapes;
chromeButton.setAttribute("data-testid", "tool-explore");
doc.activeElement = chromeButton;
win.dispatchEvent(keyboard("Escape", chromeButton));
assert(escapes === exploreEscapes + 1, "Escape still leaves explore while its command keeps focus");
const beforeBlur = escapes;
win.dispatchEvent(new Event("blur"));
assert(escapes === beforeBlur + 1, "losing window focus leaves Explorer so a wall grip cannot remain active");
doc.activeElement = null;
explore.clear();
const field = new TestInput();
win.dispatchEvent(keyboard("q", field));
assert(!explore.buttons().left, "Q stays in a text field while exploring");
explore.clear();
// The keyboard plays at once: a direction outside Incarner asks the scene to embody the mascot.
input.setMode("move");
let exploreAsks = 0;
input.onExploreKey = () => {
  exploreAsks++;
  input.setMode("explore");
  return true;
};
win.dispatchEvent(keyboard("ArrowUp", canvas));
assert(
  exploreAsks === 1 && input.mode === "explore" && explore.buttons().forward,
  "an arrow outside Incarner embodies the mascot and keeps walking",
);
explore.clear();
input.setMode("move");
win.dispatchEvent(keyboard("d", chromeButton));
assert(exploreAsks === 2 && explore.buttons().right, "a focused toolbar button does not swallow the first step");
explore.clear();
input.setMode("move");
win.dispatchEvent(keyboard("z", field));
assert(exploreAsks === 2, "typing in a field never embodies the mascot");
const slider = new TestElement();
slider.setAttribute("role", "slider");
win.dispatchEvent(keyboard("ArrowLeft", slider));
assert(exploreAsks === 2, "a slider keeps its arrow keys");
win.dispatchEvent(keyboard(" ", canvas));
assert(exploreAsks === 2 && bounces === 2, "Space still bounces outside Incarner");
input.onExploreKey = () => false;
win.dispatchEvent(keyboard("ArrowUp", canvas));
assert(input.mode === "move" && !explore.buttons().forward, "without a mascot, arrows stay inert");
input.onExploreKey = null;
// One touch tool: a quick drag grabs, a long press or Alt lifts for placement, and touching leaves Incarner.
let touches = 0;
input.onExploreTouch = () => {
  touches++;
  input.setMode("move");
};
const lifts: boolean[] = [];
input.onGrabBegin = (_id, _x, _y, _z, lift) => {
  lifts.push(lift);
  return true;
};
input.setMode("explore");
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 655, 360));
assert(
  touches === 1 && input.mode === "move" && input.grab !== null && lifts.at(-1) === false,
  "a press on a shape leaves Incarner and grabs it",
);
win.dispatchEvent(pointer("pointerup", 1, 655, 360));
canvas.dispatchEvent(pointer("pointerdown", 1, 640, 360, { timeStamp: 1000 }));
win.dispatchEvent(pointer("pointermove", 1, 655, 360, { timeStamp: 1000 + LONG_PRESS_MS + 20 }));
assert(lifts.at(-1) === true, "holding still before dragging lifts for placement");
win.dispatchEvent(pointer("pointerup", 1, 655, 360));
canvas.dispatchEvent(pointer("pointerdown", 1, 640, 360, { altKey: true }));
win.dispatchEvent(pointer("pointermove", 1, 655, 360));
assert(lifts.at(-1) === true, "Alt-drag places precisely");
win.dispatchEvent(pointer("pointerup", 1, 655, 360));
input.onExploreTouch = null;
// Desktop right click names the shape under the pointer, and never opens the browser menu over the scene.
const picks: { bodyId: number | null; solidId: string | null }[] = [];
input.onContextPick = (pick) => picks.push(pick);
const context = pointer("contextmenu");
canvas.dispatchEvent(context);
assert(
  picks.at(-1)?.bodyId === blob.id && context.defaultPrevented,
  "right click picks the shape and keeps the browser menu away",
);
canvas.dispatchEvent(pointer("contextmenu", 1, 10, 10));
assert(picks.at(-1)?.bodyId === null && picks.at(-1)?.solidId === null, "right click on the background picks nothing");
canvas.dispatchEvent(pointer("pointerdown"));
const held = pointer("contextmenu");
canvas.dispatchEvent(held);
assert(picks.length === 2 && held.defaultPrevented, "a touch long press firing contextmenu stays with the lift");
win.dispatchEvent(pointer("pointerup"));
input.onContextPick = null;
await new Promise((resolve) => setTimeout(resolve, LONG_PRESS_MS + 30));
canvas.dispatchEvent(pointer("pointerdown"));
await new Promise((resolve) => setTimeout(resolve, LONG_PRESS_MS + 30));
assert(canvas.dataset.gesture === "lift", "a held press shows the lift before any movement");
win.dispatchEvent(pointer("pointerup"));
assert(canvas.dataset.gesture === "rest", "releasing clears the lift");
win.dispatchEvent(pointer("pointermove", 9, 640, 360, { buttons: 0 }));
assert(input.hoverNdc !== null && Math.abs(input.hoverNdc.x) < 0.05, "hover tracks canvas NDC");
win.dispatchEvent(pointer("pointermove", 9, 2000, 360, { buttons: 0 }));
assert(input.hoverNdc === null, "hover clears outside the canvas");
win.dispatchEvent(pointer("pointermove", 9, 640, 360, { buttons: 0 }));
canvas.dispatchEvent(pointer("pointerleave", 9, 640, 360, { buttons: 0 }));
assert(input.hoverNdc === null, "pointerleave clears hover");
input.setMode("move");
input.setFieldSource(
  () => [],
  () => [],
);
let machineTaps = 0;
input.pickDecoration = () => "wave-machine";
input.onDecorationTap = () => machineTaps++;
canvas.dispatchEvent(pointer("pointerdown"));
assert(!input.controls.enabled && input.grab === null, "machine press owns the pointer without a body grab");
win.dispatchEvent(pointer("pointerup"));
assert(machineTaps === 1 && input.controls.enabled, "one machine tap restores orbit and emits once");
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointermove", 1, 660, 360));
win.dispatchEvent(pointer("pointerup", 1, 660, 360));
assert(
  machineTaps === 1 && input.grab === null && input.controls.enabled,
  "dragging the machine does not change its mode",
);
canvas.dispatchEvent(pointer("pointerdown"));
win.dispatchEvent(pointer("pointercancel"));
win.dispatchEvent(pointer("pointerup"));
assert(machineTaps === 1 && input.controls.enabled, "cancelling a machine tap never activates it");
input.dispose();
const old = insertions.length;
win.dispatchEvent(keyboard("A", canvas));
assert(insertions.length === old, "input dispose removes global shortcuts");

// The runtime admits a physical grab asynchronously. Reproduce a flick through
// real pointer listeners, including a direction change delivered by pointerup.
const flick = new PlayInput(camera, canvas as unknown as HTMLCanvasElement);
flick.setMode("deform");
flick.setFieldSource(
  () => world.samples(),
  () => [],
);
let pointerTime = 1000;
const originalNow = Object.getOwnPropertyDescriptor(performance, "now");
Object.defineProperty(performance, "now", { configurable: true, value: () => pointerTime });
let released: GrabState | null = null;
const failures: string[] = [];
const checkFlick = (value: unknown, message: string) => {
  if (!value) failures.push(message);
};
const drainAdmission = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
flick.onGrabBegin = (id, x, y, z) =>
  admitObjectTransaction({
    whenIdle: () => Promise.resolve(),
    stillHeld: () => flick.ownsPointer(id),
    begin: () => "test-flick",
  }).then((ok) => {
    if (ok) world.beginGrab(id, x, y, z);
    return ok;
  });
flick.onGrabEnd = (cancelled) => {
  released = flick.grab && { ...flick.grab };
  if (cancelled) world.cancelGrab(flick.grab);
  else world.endGrab(flick.grab);
};
const pressFlick = async () => {
  blob.px = 0;
  blob.py = 0.034;
  blob.pz = 0;
  blob.vx = blob.vy = blob.vz = 0;
  blob.grabbing = false;
  released = null;
  camera.position.set(0, 0.034, 1.4);
  camera.lookAt(0, 0.034, 0);
  camera.updateMatrixWorld();
  canvas.dispatchEvent(pointer("pointerdown"));
  pointerTime += 20;
  win.dispatchEvent(pointer("pointermove", 1, 740, 360));
  await drainAdmission();
};
try {
  await pressFlick();
  checkFlick(
    (flick.grab?.targetX ?? 0) > 0.08,
    `async admission must keep the first drag point; got x=${flick.grab?.targetX}`,
  );
  pointerTime += 20;
  win.dispatchEvent(pointer("pointermove", 1, 760, 320));
  pointerTime += 20;
  win.dispatchEvent(pointer("pointerup", 1, 420, 380));
  const reversed = released as GrabState | null;
  checkFlick(
    !!reversed && reversed.targetX < -0.08 && reversed.velX < 0,
    `release must use the final leftward direction; got ${JSON.stringify(reversed)}`,
  );
  checkFlick(blob.vx < 0, "the physical body must inherit the final leftward stroke");
  const releasedX = blob.px;
  for (let i = 0; i < 12; i++) world.step(null, false);
  checkFlick(blob.px < releasedX, "the released mascot must continue left instead of resetting to a drop point");
  await pressFlick();
  pointerTime += 20;
  win.dispatchEvent(pointer("pointermove", 1, 760, 320));
  pointerTime += 20;
  win.dispatchEvent(pointer("pointermove", 1, 670, 350));
  pointerTime += 10;
  win.dispatchEvent(pointer("pointerup", 1, 670, 350));
  const returned = released as GrabState | null;
  checkFlick(
    !!returned && returned.targetX > 0 && returned.velX < 0,
    `a return stroke must go left even while right of the initial hit; got ${JSON.stringify(returned)}`,
  );
  await pressFlick();
  pointerTime += 20;
  win.dispatchEvent(pointer("pointermove", 1, 760, 320));
  pointerTime += 400;
  flick.update();
  checkFlick(
    !!flick.grab && Math.hypot(flick.grab.velX, flick.grab.velY, flick.grab.velZ) < 0.01,
    "a stationary hand also stops velocity while the grab remains held",
  );
  win.dispatchEvent(pointer("pointerup", 1, 760, 320));
  const stopped = released as GrabState | null;
  checkFlick(
    !!stopped && Math.hypot(stopped.velX, stopped.velY, stopped.velZ) < 0.01,
    `holding still before release must stop the throw; got ${JSON.stringify(stopped)}`,
  );
  blob.mascot = true;
  blob.cage = blob.makeCage();
  await pressFlick();
  for (let i = 0; i < 12; i++) world.step(flick.grab, false);
  checkFlick(
    !!flick.grab && Math.abs(flick.grab.targetX - blob.px) < 0.068,
    `the mascot must follow a fast hand within its own width, instead of stretching from a fixed origin; hand=${flick.grab?.targetX}, body=${blob.px}`,
  );
  win.dispatchEvent(pointer("pointercancel", 1, 1000, 100));
  checkFlick(
    blob.vx === 0 && blob.vy === 0 && blob.vz === 0,
    "cancellation never turns the final cursor point into a throw",
  );
  let flickTaps = 0;
  flick.onTap = () => flickTaps++;
  await pressFlick();
  pointerTime += 20;
  win.dispatchEvent(pointer("pointermove", 1, 760, 320));
  pointerTime += 20;
  win.dispatchEvent(pointer("pointerup", 1, 640, 360));
  checkFlick(flickTaps === 0, "a swing returning to its initial point remains a throw, not a tap");
  await pressFlick();
  pointerTime += 120;
  win.dispatchEvent(pointer("pointermove", 1, 760, 320));
  checkFlick(
    !!flick.grab && flick.grab.velX > 0,
    "sparse pointer events on a slow frame must retain the new stroke velocity",
  );
  pointerTime += 10;
  win.dispatchEvent(pointer("pointerup", 1, 760, 320));
  checkFlick(!!released && (released as GrabState).velX > 0, "a sparse but recent movement still throws when released");
} finally {
  flick.dispose();
  if (originalNow) Object.defineProperty(performance, "now", originalNow);
  else delete (performance as unknown as { now?: unknown }).now;
}
if (failures.length) throw new Error(failures.join("\n"));
console.log(
  "verify-input: ok (editor ownership, IME, repeats, deletion, selection, pointer identity, cancellation, dispose)",
);
