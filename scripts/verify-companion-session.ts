import { appendText, createDefaultDocument, createJellyApp, MockJellyRuntime } from "../src/app/index.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { createCompanionSession, type CompanionSessionPorts } from "../src/runtime/companion-session.ts";
import { createChimeraSync } from "../src/runtime/chimera-sync.ts";
import { ChallengeLog, SALON_CHALLENGES, type ChallengeId } from "../src/services/challenges.ts";
import type { CoachSignal } from "../src/services/coach.ts";
import type { MoodStimulus } from "../src/graphics/mascot-mood.ts";
import type { JellyCueKind } from "../src/jelly-sound.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}

function fixture() {
  const document = createDefaultDocument();
  document.objects[0]!.mascot = true;
  document.objects[0]!.mascotShape = "ghost";
  appendText(document, "J");
  const runtime = new MockJellyRuntime(document),
    app = createJellyApp(runtime, document);
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  body.px = body.pz = 0;
  body.py = 0.08;
  // Only the engine facade is doubled; bodies, challenge tracker/log and transactions are real.
  const host = {
    hybrid: {
      world,
      positions: () => [{ id: document.objects[0]!.id, position: [0.01, 0.08, 0] as [number, number, number] }],
      grafts: () => [
        {
          id: document.objects[1]!.id,
          host: document.objects[0]!.id,
          seat: [0.05, 0, 0, 0] as [number, number, number, number],
        },
      ],
    },
  };
  const state = { playing: false, operating: false, recording: false, exploring: true, gesturing: false, time: 0 };
  const live = () => !state.playing && !state.operating && !state.recording;
  const progress: string[] = [],
    announcements: string[] = [],
    cues: CoachSignal[] = [],
    completed: ChallengeId[] = [],
    vibrations: boolean[] = [];
  const stimuli: { id: number; stimulus: MoodStimulus }[] = [],
    sounds: { id: number; kind: JellyCueKind }[] = [],
    swallowed: number[][] = [];
  const pending: Promise<void>[] = [],
    log = new ChallengeLog(null),
    pokes = new Map<number, number[]>();
  const chimera = createChimeraSync({
    host,
    app: () => app,
    live,
    exploring: () => state.exploring,
    gesturing: () => state.gesturing,
    progress: (text) => progress.push(text),
  });
  const companion = createCompanionSession({
    host: host as unknown as CompanionSessionPorts["host"],
    ui: () => ({
      cue: (signal) => {
        cues.push(signal);
      },
      announce: (text) => {
        announcements.push(text);
      },
      completeChallenge: (id) => {
        completed.push(id);
        return log.complete(id);
      },
    }),
    document: () => document,
    live,
    playing: () => state.playing,
    operating: () => state.operating,
    exploring: () => state.exploring,
    reduced: () => false,
    mascotBody: () => body,
    transaction: () => app.getState().presentation.transaction?.id ?? "",
    time: () => state.time,
    pokes,
    moods: {
      stimulate: (id, stimulus) => {
        stimuli.push({ id, stimulus });
      },
    },
    ring: (id, kind) => {
      sounds.push({ id, kind });
    },
    swallow: async (mascot, letter) => {
      swallowed.push([mascot, letter]);
    },
    recordChimera: (kind) => {
      pending.push(chimera.record(kind));
    },
    vibrate: (live) => {
      vibrations.push(live);
    },
  });
  return {
    document,
    runtime,
    app,
    host,
    world,
    body,
    state,
    progress,
    announcements,
    cues,
    completed,
    vibrations,
    stimuli,
    sounds,
    swallowed,
    pending,
    log,
    pokes,
    chimera,
    companion,
  };
}

const direct = fixture();
direct.companion.onBodyEvent({ type: "swallow", id: direct.body.id, letter: 42 });
direct.companion.stepExplore(250, 0.1, 0.1);
assert(
  direct.completed.join() === "snack" && direct.log.done().has("snack"),
  "a live embodied mascot completes the real snack challenge",
);
assert(direct.swallowed[0]?.join() === `${direct.body.id},42`, "live swallowing reaches the document port");
assert(direct.stimuli.at(-1)?.stimulus.type === "tickle", "a first success celebrates through the mood port");
assert(direct.cues.length === 0, "the coach waits strictly more than 250 ms");
direct.companion.stepExplore(251, 0.2, 0.1);
direct.companion.stepExplore(500, 0.3, 0.1);
assert(
  direct.cues.length === 1 && direct.cues[0]?.type === "explore",
  "coach sampling keeps the established real-time cadence",
);
const tickles = direct.stimuli.length;
direct.companion.onBodyEvent({ type: "swallow", id: direct.body.id });
direct.companion.stepExplore(502, 0.4, 0.1);
assert(direct.stimuli.length === tickles, "an already completed challenge adds no celebration");
direct.companion.onBodyEvent({ type: "swallow", id: direct.body.id + 1 });
direct.companion.stepExplore(600, 0.5, 0.1);
assert(direct.completed.length === 2, "another body's event never completes the embodied mascot's challenge");

for (const mode of ["playing", "operating", "recording"] as const) {
  const quiet = fixture();
  quiet.state[mode] = true;
  quiet.companion.onBodyEvent({ type: "graft", id: quiet.body.id });
  quiet.companion.stepExplore(1000, 0.1, 0.1);
  quiet.companion.cue({ type: "scene", hasMascot: true });
  quiet.companion.entered();
  quiet.companion.videoReady();
  await Promise.all(quiet.pending);
  assert(
    !quiet.completed.length && !quiet.cues.length && !quiet.announcements.length,
    `${mode} never emits a goal, hint or announcement`,
  );
  assert(
    !quiet.runtime.applied.length && !quiet.app.getState().history.canUndo,
    `${mode} never records a spontaneous chimera`,
  );
  quiet.state[mode] = false;
  quiet.companion.stepExplore(1300, 0.2, 0.1);
  assert(!quiet.completed.length, `${mode} events are discarded before returning to live play`);
}

const finale = fixture();
for (const challenge of SALON_CHALLENGES) if (challenge.id !== "snack") finale.log.complete(challenge.id);
finale.companion.onBodyEvent({ type: "swallow", id: finale.body.id });
finale.companion.stepExplore(300, 0.1, 0.1);
assert(
  finale.log.takeCelebration() && !finale.log.takeCelebration(),
  "the last live goal reaches the existing one-shot celebration",
);

const contact = fixture();
contact.world.solids = [
  { id: "sofa", kind: "block", surface: "furniture", px: 0, py: 0.02, pz: 0, hx: 0.1, hy: 0.02, hz: 0.1 },
];
contact.body.py = 0.04 + bodyHalfHeight(contact.body.toSample());
contact.companion.onBodyEvent({ type: "impact", id: contact.body.id });
contact.companion.onBodyEvent({ type: "impact", id: contact.body.id });
assert(contact.vibrations.join() === "true", "a first furniture contact vibrates once, without repetition at rest");
contact.companion.jump();
contact.companion.onBodyEvent({ type: "impact", id: contact.body.id });
assert(contact.vibrations.length === 3, "a jump vibrates and rearms the next furniture contact");
contact.state.playing = true;
contact.companion.onBodyEvent({ type: "impact", id: contact.body.id });
assert(contact.vibrations.length === 3, "replayed impacts never vibrate");

const spontaneous = fixture();
spontaneous.state.exploring = false;
spontaneous.companion.onBodyEvent({ type: "graft", id: spontaneous.body.id });
spontaneous.companion.onBodyEvent({ type: "graft", id: spontaneous.body.id });
await Promise.all(spontaneous.pending);
assert(
  spontaneous.app.getState().history.undoLabel === "Devenir une chimère",
  "a graft outside a gesture owns the named undo transaction",
);
assert(
  spontaneous.runtime.applied.filter((command) => command.type === "syncGrafts").length === 1,
  "concurrent graft events coalesce into one synchronization",
);
assert(
  spontaneous.app.getState().document.objects[1]!.graftedTo?.host === spontaneous.document.objects[0]!.id,
  "the transaction writes the physical graft into the composition",
);
assert(
  spontaneous.app.getState().document.objects[0]!.position[0] === 0.01,
  "the same synchronization writes the physical positions",
);
assert(
  spontaneous.announcements[0] === "La lettre fait maintenant partie de la mascotte.",
  "the live graft keeps its announcement",
);
assert(
  spontaneous.sounds[0]?.kind === "gulp" && spontaneous.stimuli[0]?.stimulus.type === "eat",
  "grafting keeps its sound and mood",
);
await spontaneous.app.dispatch({ type: "undo" });
assert(!spontaneous.app.getState().document.objects[1]!.graftedTo, "undo frees the recorded part");
await spontaneous.app.dispatch({ type: "redo" });
assert(!!spontaneous.app.getState().document.objects[1]!.graftedTo, "redo restores the recorded chimera");

const gesture = fixture();
gesture.state.exploring = false;
gesture.state.gesturing = true;
const transaction = gesture.app.beginTransaction("Attraper la gelée");
gesture.companion.onBodyEvent({ type: "graft", id: gesture.body.id });
await Promise.all(gesture.pending);
assert(
  !gesture.runtime.applied.length && gesture.app.getState().presentation.transaction?.id === transaction,
  "a graft during a gesture opens no separate transaction",
);
void gesture.chimera.sync();
await gesture.app.commitTransaction(transaction);
assert(
  gesture.app.getState().history.undoLabel === "Attraper la gelée" &&
    !!gesture.app.getState().document.objects[1]!.graftedTo,
  "the gesture commit includes its queued graft",
);
await gesture.app.dispatch({ type: "undo" });
assert(
  !gesture.app.getState().document.objects[1]!.graftedTo && !gesture.app.getState().history.canUndo,
  "one undo removes the whole gesture, without an extra chimera step",
);

const waiting = fixture();
waiting.state.exploring = false;
let releaseIdle = () => {};
const idle = new Promise<void>((resolve) => {
  releaseIdle = resolve;
});
const deferred = createChimeraSync({
  host: waiting.host,
  app: () => ({
    whenIdle: () => idle,
    getState: () => waiting.app.getState(),
    beginTransaction: (label) => waiting.app.beginTransaction(label),
    dispatch: (command) => waiting.app.dispatch(command),
    commitTransaction: (transaction) => waiting.app.commitTransaction(transaction),
  }),
  live: () => !waiting.state.playing,
  exploring: () => false,
  gesturing: () => false,
  progress: (text) => waiting.progress.push(text),
});
// Use the same physical facade as the real session, with an independently delayed admission.
const blocked = deferred.record("graft");
waiting.state.playing = true;
releaseIdle();
await blocked;
assert(
  !waiting.runtime.applied.length && !waiting.app.getState().history.canUndo,
  "a state change while awaiting admission suppresses the transaction",
);

console.log(`verify-companion-session: ${assertions} assertions passed`);
