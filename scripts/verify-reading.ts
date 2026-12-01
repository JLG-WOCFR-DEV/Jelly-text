import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();
import { createMockApp } from "../src/app/index.ts";
import { SceneReader, readingLean, readingReaction, type SceneTextSignal } from "../src/services/scene-reading.ts";
import { companionEnabled } from "../src/services/companion-memory.ts";
import { FaceController, pickSituation } from "../src/graphics/expression.ts";
import { breathingSamples } from "../src/graphics/mascot-breath.ts";
import { createCage } from "../src/physics/cage.ts";
import type { BodySample } from "../src/sdf/field.ts";
import { mountChrome } from "../src/ui/chrome.ts";

let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
async function flush() {
  for (let i = 0; i < 40; i++) await Promise.resolve();
}
assert(readingReaction("BONJOUR !") === "hello", "bonjour recognizes capitals and punctuation");
assert(
  readingReaction("dodo") === "dodo" && readingReaction("miam") === "miam",
  "French sleepy and hungry words are recognized",
);
assert(
  readingReaction("bonne journée") === "read" && readingReaction("bonjournee") === "read",
  "ordinary words and substrings do not trigger a greeting",
);
for (const [shape, word] of [
  ["drop", "goutte"],
  ["mochi", "mochi"],
  ["cloud", "nuage"],
  ["bunny", "lapin"],
  ["star", "étoile"],
  ["ghost", "petit fantôme"],
] as const) {
  assert(readingReaction(word, shape) === "delight", `${shape} recognizes its own French name`);
}
assert(readingReaction("lapin", "cloud") === "read", "a companion reacts only to its own shape name");
assert(readingReaction("bonjour dodo") === "dodo", "the current word takes priority over an earlier one");
const reader = new SceneReader();
reader.input({ text: "miam", point: { x: 100, y: 50 } }, 10);
assert(reader.attention("drop", 10)?.kind === "miam", "typing triggers the word's expression");
assert(reader.attention("drop", 13)?.kind === "read", "a word reaction settles back into attention");
assert(!reader.attention("drop", 17), "stopped typing does not hold attention forever");
reader.input({ text: "dodo puis jouer", caret: 4, point: { x: 50, y: 20 } }, 18);
assert(reader.attention("drop", 18)?.kind === "dodo", "editing in the middle reacts to the word at the caret");
reader.submit("lapin", [0.2, 0.03, 0.1], 20);
reader.input(null, 20);
assert(
  reader.attention("bunny", 21)?.kind === "delight" && reader.attention("cloud", 21)?.kind === "read",
  "submission keeps independent reactions after the editor blurs",
);
const attention = reader.attention("bunny", 21.3);
const lean = readingLean(attention, { px: 0, pz: 0 })!;
assert(
  Math.abs(Math.hypot(...lean) - 0.004) < 1e-9 && lean[0] > 0 && lean[1] > 0,
  "the gel leans 4 mm toward the word at the peak",
);
assert(!reader.attention("bunny", 23), "submitted attention ends after 2.6 seconds");
reader.clear();
assert(!reader.attention("drop", 20), "scene changes clear ephemeral text");

const cues = {
  time: 1,
  grabbing: false,
  reduced: false,
  companion: { kind: "dodo" as const, progress: 0.5 },
  mood: { joy: 1, energy: 1, fright: 0 },
};
assert(pickSituation(cues, 10, 1) === "drowsy", "dodo can interrupt a playful resting mood");
assert(pickSituation({ ...cues, grabbing: true }, 0, 0) === "grab", "physical gestures still outrank a text reaction");
const face = new FaceController("reading");
for (let i = 0; i < 20; i++)
  face.step({ ...cues, companion: { kind: "miam", progress: 0.5, look: { x: 0.8, y: 0.3 } } }, 0.05);
assert(
  face.pose.mouthOpen > 0.85 && face.pose.lookX > 0.7,
  "the real face controller opens its mouth and follows the current letter",
);
face.step({ ...cues, companion: undefined }, 0.05);
assert(face.situation === "rest", "a reaction releases even while simulation time stays paused");

const body: BodySample = {
  id: 1,
  char: "blob",
  flavor: "blueberry",
  px: 0,
  py: 0.03,
  pz: 0,
  squash: 1,
  scale: 1,
  slurp: 0,
  grabbing: false,
  grabLocalX: 0,
  grabLocalY: 0,
  grabLocalZ: 0,
  grabDispX: 0,
  grabDispY: 0,
  grabDispZ: 0,
  fusion: 0,
  radius: 0.03,
  mascot: true,
  vx: 0,
  vy: 0,
  vz: 0,
  impactAge: 99,
  cage: createCage(0.03, 0.03, 0.03),
};
const style = () => ({ cycle: 0, amplitude: 0, sag: 0, tremble: 0, lean });
const posed = breathingSamples([body], 0, false, undefined, style)[0]!;
assert(
  posed.cage!.displacements[6]! > 0 && posed.cage!.displacements[0] === 0,
  "only the upper cage bends toward the word; the base stays planted",
);
assert(
  body.cage!.displacements.every((v) => v === 0),
  "presentation never mutates the physical cage",
);
assert(breathingSamples([body], 0, true, undefined, style)[0] === body, "reduced motion disables body leaning");
assert(
  breathingSamples([{ ...body, grabbing: true }], 0, false, undefined, style)[0]!.cage === body.cage,
  "a hand on the body cancels leaning",
);

const { app } = createMockApp();
const root = document.createElement("div");
document.body.append(root);
const signals: SceneTextSignal[] = [];
const chrome = mountChrome(root, app, {
  reportOcclusion: () => {},
  onSceneTextInput: (signal) => signals.push(signal),
});
const input = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLInputElement;
const event = (field: HTMLElement, name: string, isComposing = false) =>
  field.dispatchEvent(new MiniEvent(name, { bubbles: true, isComposing }) as unknown as Event);
input("open-add").click();
await flush();
const capture = input("type-capture");
capture.value = "bonjour";
event(capture, "input");
assert(signals.at(-1)?.text === "bonjour", "the Add field alone emits a scene text signal");
event(capture, "compositionstart");
const duringIme = signals.length;
capture.value = "miam";
event(capture, "input", true);
event(capture, "keyup");
assert(signals.length === duringIme && signals.at(-1) === null, "IME composition never emits partial text reactions");
event(capture, "compositionend");
assert(signals.at(-1)?.text === "miam", "finished IME composition emits the completed text");
event(capture, "blur");
assert(signals.at(-1) === null, "leaving the Add field releases draft attention");
const editor = input("text-editor");
editor.value = "dodo";
event(editor, "input");
assert(signals.at(-1)?.text === "dodo", "the Studio scene editor is connected too");
event(editor, "blur");
assert(!input("library-filter"), "the library is deferred until Studio is opened");
await app.dispatch({ type: "openPanel", panel: "studio" });
for (let i = 0; i < 100 && !input("library-filter"); i++) await new Promise((resolve) => setTimeout(resolve, 5));
const count = signals.length;
for (const id of ["save-name", "library-filter", "position-x"]) {
  const field = input(id);
  assert(!!field, `${id} is an actual unrelated UI field`);
  field.value = "bonjour";
  event(field, "input");
  event(field, "keyup");
  event(field, "change");
}
assert(signals.length === count, "rename, library search and numeric settings never emit a scene text signal");
input("mascot-reading").click();
await flush();
assert(
  !companionEnabled("reading") && input("mascot-reading").getAttribute("aria-pressed") === "false",
  "the text reaction preference has an accessible off state",
);
input("mascot-reading").click();
await flush();
assert(companionEnabled("reading"), "text reactions can be re-enabled");
chrome.dispose();
root.remove();
console.log(`verify-reading: ${assertions} assertions passed`);
