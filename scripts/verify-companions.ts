import {
  createDefaultDocument,
  createJellyApp,
  MockJellyRuntime,
  validateScene,
  encodeScene,
  decodeScene,
} from "../src/app/index.ts";
import { CompanionMemory, COMPANION_MEMORY_KEY, LONG_ABSENCE_MS, isEvening } from "../src/services/companion-memory.ts";
import { CALM_MOOD, MoodTracker, stepMood } from "../src/graphics/mascot-mood.ts";
import { FaceController, pickSituation, situationPose } from "../src/graphics/expression.ts";

let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const values = new Map<string, string>();
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => {
    values.set(key, value);
  },
};
const happy = { joy: 0.92, energy: 0.76, fright: 0.08 };
const time = 1_000_000;
const first = new CompanionMemory(storage);
assert(first.enter("one", time).welcome === null, "a new companion has no previous visit to celebrate");
first.remember("one", happy, time);
first.flush();
const reopened = new CompanionMemory(storage);
const short = reopened.enter("one", time + 10_000);
assert(
  short.welcome === "hello" && short.mood.joy === happy.joy && short.mood.energy === happy.energy,
  "a short absence restores this companion's mood and a hello",
);
assert(
  reopened.enter("one", time + 11_000).welcome === null,
  "loading or resetting within a visit does not repeat the welcome",
);
const long = new CompanionMemory(storage).enter("one", time + LONG_ABSENCE_MS);
assert(long.welcome === "yawn", "four hours away triggers a waking yawn");
assert(
  new CompanionMemory(storage).enter("other", time).mood.joy === CALM_MOOD.joy,
  "another companion keeps its own mood",
);
assert(
  new CompanionMemory(storage).enter("one", time - 100).welcome === "hello",
  "a backwards system clock cannot create an enormous absence",
);
const blocked = {
  getItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("blocked");
  },
};
const privateMemory = new CompanionMemory(blocked);
assert(privateMemory.enter("one", time).mood.energy === CALM_MOOD.energy, "blocked storage starts calm");
privateMemory.remember("one", happy, time);
privateMemory.flush();
values.set(COMPANION_MEMORY_KEY, '{"bad":{"lastVisit":4,"mood":{"joy":2,"energy":0,"fright":0}}}');
assert(new CompanionMemory(storage).enter("bad", time).mood.joy === CALM_MOOD.joy, "invalid stored moods are ignored");
values.set(COMPANION_MEMORY_KEY, "not json");
assert(new CompanionMemory(storage).enter("bad", time).welcome === null, "corrupt storage does not prevent startup");
assert(
  isEvening(new Date(2026, 9, 15, 21)) && isEvening(new Date(2026, 9, 15, 3)) && !isEvening(new Date(2026, 9, 15, 12)),
  "evening follows local hours, including after midnight",
);
assert(
  stepMood(CALM_MOOD, 20, false, null, true).energy < stepMood(CALM_MOOD, 20, false).energy,
  "evening makes unhandled mascots doze sooner",
);
assert(
  stepMood(CALM_MOOD, 20, false, "swell", true).energy === stepMood(CALM_MOOD, 20, false, "swell").energy,
  "evening does not undo play in a swell",
);

const scene = createDefaultDocument();
scene.objects[0]!.mascot = true;
const adopted = validateScene(scene),
  key = adopted.objects[0]!.companionId;
assert(
  !!key && validateScene(scene).objects[0]!.companionId === key,
  "legacy adoption is deterministic without a clock or randomness",
);
adopted.name = "Nouveau nom";
adopted.objects[0]!.position[0] += 0.2;
adopted.objects[0]!.mascotShape = "bunny";
assert(
  decodeScene(encodeScene(adopted)).objects[0]!.companionId === key,
  "rename, move, shape, save and load retain the companion identity",
);
const app = createJellyApp(new MockJellyRuntime(adopted), adopted);
await app.dispatch({ type: "select", ids: [adopted.objects[0]!.id] });
await app.dispatch({ type: "duplicateSelection" });
assert(app.getState().document.objects[1]!.companionId !== key, "duplicating a companion creates a separate memory");
await app.dispatch({ type: "undo" });
await app.dispatch({ type: "redo" });
assert(app.getState().document.objects[1]!.companionId !== key, "history preserves separate identities");

const tracker = new MoodTracker();
tracker.seed(4, happy);
tracker.step([4], 0.2, null);
const checkpoint = tracker.snapshot();
tracker.step([4], 2, null);
const expected = JSON.stringify(tracker.snapshot());
tracker.clear();
tracker.restore(checkpoint);
tracker.step([4], 2, null);
assert(
  JSON.stringify(tracker.snapshot()) === expected,
  "restoring a checkpoint repeats the exact mood, breath and bubble evolution",
);
const hello = { time: 1, grabbing: false, reduced: false, companion: { kind: "hello" as const, progress: 0.5 } };
assert(pickSituation(hello, 0, 0) === "joy", "a welcome has a smile");
assert(
  pickSituation({ ...hello, grabbing: true }, 0, 0) === "grab",
  "playing with the body takes priority over a welcome",
);
const yawn = { ...hello, companion: { kind: "yawn" as const, progress: 0.5 } };
assert(
  pickSituation(yawn, 0, 0) === "drowsy" && situationPose("drowsy", yawn).mouthOpen > 0.8,
  "a long absence opens a sleepy yawn",
);
assert(
  pickSituation({ ...yawn, reduced: true }, 0, 0) === "joy",
  "reduced motion uses a quiet welcome without yawning",
);
const face = new FaceController("welcome");
for (let i = 0; i < 20; i++) face.step(yawn, 0.05);
assert(
  face.pose.mouthOpen > 0.8,
  "the animated controller applies the actual yawning mouth, not only the preview pose",
);
face.step({ ...hello, companion: undefined }, 0.05);
assert(face.situation === "rest", "a welcome ends even while simulation time is paused");
console.log(`verify-companions: ${assertions} assertions passed`);
