const assert = {
  ok(value: unknown, message = "Assertion failed") {
    if (!value) throw new Error(message);
  },
  equal(actual: unknown, expected: unknown, message?: string) {
    if (actual !== expected) throw new Error(message ?? `Expected ${expected}, got ${actual}`);
  },
};

import {
  FaceController,
  FACE_BOARD,
  blinkWeight,
  expressionBoard,
  mouthCurveY,
  pickSituation,
  situationPose,
  faceCuesFromBody,
  walkingFromVelocity,
  walkLookX,
  grabStretch,
  TICKLE,
  type FaceCues,
} from "../src/graphics/expression.ts";
import { pokeCues } from "../src/graphics/mascot.ts";

const rest: FaceCues = { time: 1.2, grabbing: false, reduced: false };
const board = expressionBoard(1.2);
assert.equal(FACE_BOARD.length, 12, "the board lists every situation including fall anticipation");
assert.equal(pickSituation({ ...rest, vy: -0.6 }, 3, 1), "fall", "falling interrupts a recovery smile");
assert.equal(
  pickSituation({ ...rest, vy: -0.6, grabbing: true }, 3, 1),
  "grab",
  "a held body keeps the effort expression",
);
assert.equal(
  pickSituation({ ...rest, vy: -0.6, impactAge: 0 }, 3, 1),
  "impact",
  "actual contact interrupts falling anticipation",
);
assert.equal(pickSituation({ ...rest, vy: -0.1 }, 0, 1), "rest", "small resting vertical drift is not a fall");
assert.ok(
  board.fall.lookY < board.lift.lookY && board.fall.mouthOpen > 0.4,
  "falling looks toward the ground with an open mouth",
);
assert.ok(
  FACE_BOARD[0] === "rest" && FACE_BOARD.includes("walk") && FACE_BOARD.includes("drowsy"),
  "the board starts at rest",
);
assert.ok(board.impact.eyeOpen < 0.15 && board.grab.mouthOpen === 1, "impact and grab stay readable on the board");
assert.ok(board.lift.mouthOpen > 0.4 && board.lift.eyeOpen === 1, "lift is a small open-mouthed surprise");
assert.ok(board.joy.smile > board.rest.smile && board.curious.lookX > 0.4, "joy and curiosity differ from rest");
assert.ok(board.drowsy.eyeOpen < 0.35 && board.rest.eyeOpen > 0.9, "drowsy lowers the lids");
assert.ok(board.grab.smile < board.rest.smile, "effort is not a grin piled on rest");
assert.ok(
  board.walk.lookY > board.rest.lookY && board.walk.mouthOpen > board.rest.mouthOpen,
  "walk looks into the step",
);

assert.equal(pickSituation({ ...rest, impactAge: 0, grabbing: true }, 0, 1.2), "impact");
assert.equal(pickSituation({ ...rest, grabbing: true, vy: 0.5 }, 0, 1.2), "grab");
assert.equal(pickSituation({ ...rest, vy: 0.5 }, 0, 1.2), "lift");
assert.equal(pickSituation(rest, 2, 1.2), "joy");
assert.equal(pickSituation({ ...rest, pointer: { x: 0.2, y: 0 } }, 0, 1.2), "curious");
assert.equal(pickSituation(rest, 0, 1.2), "rest");
assert.equal(pickSituation({ ...rest, time: 10 }, 0, 1), "drowsy");
assert.equal(pickSituation({ ...rest, reduced: true, grabbing: true, impactAge: 0 }, 0, 0), "impact");

const held = new FaceController("held");
for (let i = 0; i < 8; i++) held.step({ ...rest, time: i * 0.05, grabbing: true }, 0.05);
assert.equal(held.situation, "grab");
held.step({ ...rest, time: 0.5, grabbing: true, impactAge: 0 }, 0.05);
assert.equal(held.situation, "impact", "impact interrupts grab");
held.step({ ...rest, time: 0.8, grabbing: true, impactAge: 1 }, 0.05);
assert.equal(held.situation, "grab", "grab resumes after the impact hold");

const a = new FaceController("alpha");
const b = new FaceController("beta");
a.step({ ...rest, time: 1, grabbing: true }, 0.08);
b.step({ ...rest, time: 1, grabbing: false }, 0.08);
assert.ok(a.pose.mouthOpen > b.pose.mouthOpen + 0.2, "two mascots keep independent mouths");
assert.ok(a.phase !== b.phase || a.pose.mouthOpen !== b.pose.mouthOpen);

const open = situationPose("rest", { time: 4.49, grabbing: false, reduced: false }, 0);
const quiet = situationPose("rest", { time: 4.49, grabbing: false, reduced: true }, 0);
assert.ok(blinkWeight(4.49, 0) > 0.9);
assert.ok(open.eyeOpen < 0.2, "blink closes the lids before wrap");
assert.equal(quiet.eyeOpen, 1);

const paused = new FaceController("pause");
paused.step({ ...rest, time: 2, grabbing: true }, 0.05);
const frozen = { ...paused.pose };
paused.step({ ...rest, time: 2, grabbing: true }, 0);
assert.equal(JSON.stringify(paused.pose), JSON.stringify(frozen), "dt 0 freezes the pose for pause and export");

const rewind = new FaceController("rewind");
rewind.step({ ...rest, time: 3, grabbing: true }, 0.05);
rewind.step({ ...rest, time: 0.2, grabbing: false }, 0.05);
assert.equal(rewind.situation, "rest");
assert.ok(
  Math.abs(rewind.pose.mouthOpen - situationPose("rest", { ...rest, time: 0.2 }, rewind.phase).mouthOpen) < 1e-6,
  "rewind snaps instead of lerping backward",
);

const joy = new FaceController("joy");
joy.step({ ...rest, time: 1, grabbing: true }, 0.05);
joy.step({ ...rest, time: 1.1, grabbing: false }, 0.05);
assert.equal(joy.situation, "joy");

const bounceFace = new FaceController("bounce");
bounceFace.step({ ...rest, time: 1, impactAge: 0 }, 0.05);
assert.equal(bounceFace.situation, "impact");
bounceFace.step({ ...rest, time: 1.22, impactAge: 0.2 }, 0.05);
assert.equal(bounceFace.situation, "joy", "landing returns to a smile");

for (const x of [-0.0065, 0, 0.0065]) {
  const y = mouthCurveY(x, -0.0058, { smile: 1, mouthOpen: 1 });
  assert.ok(y >= -0.0125 && y <= -0.0022, "mouth stays on the front of the drop");
}
assert.ok(
  mouthCurveY(0.0065, -0.0058, { smile: 1, mouthOpen: 0 }) > mouthCurveY(0, -0.0058, { smile: 1, mouthOpen: 0 }),
  "smile corners sit above the centre",
);

assert.equal(walkingFromVelocity(0.03, 0), false);
assert.equal(walkingFromVelocity(0.05, 0), true);
assert.ok(walkLookX(0.2, 0, 0) > 0.2);
assert.ok(Math.abs(walkLookX(0.2, 0, Math.PI / 2)) < 0.05, "a yawed walk looks forward, not sideways");
const restBody = { grabbing: false, radius: 0.04, vx: 0, vz: 0 };
assert.equal(grabStretch(restBody), 0);
assert.ok(
  grabStretch({ grabbing: true, radius: 0.04, grabDispX: 0.04, grabDispY: 0, grabDispZ: 0 }) > 0.9,
  "a long grab reports full stretch",
);
const keyed = faceCuesFromBody({ grabbing: false, radius: 0.04, walking: true }, 1, false);
assert.equal(keyed.walking, true, "a keyboard step is a walk before speed builds");
assert.equal(pickSituation(keyed, 0, 1), "walk");
const walkCues = faceCuesFromBody({ grabbing: false, radius: 0.04, vx: 0.2, vz: 0, vy: 0, yaw: Math.PI / 2 }, 1, false);
assert.equal(walkCues.walking, true);
assert.equal(pickSituation(walkCues, 0, 1), "walk");
assert.equal(pickSituation({ ...walkCues, pointer: { x: 0.2, y: 0 } }, 0, 1), "curious");
const walkFace = new FaceController("stroll");
walkFace.step({ ...walkCues, time: 1 }, 0.08);
assert.equal(walkFace.situation, "walk");
assert.ok(Math.abs(walkFace.pose.lookX) < 0.2, "forward walk does not glance along world X");
const liftCues = faceCuesFromBody({ grabbing: false, radius: 0.04, vy: 0.5 }, 1, false);
assert.equal(pickSituation(liftCues, 0, 1), "lift");

console.log("verify-expression: board, priority, independence, blink, pause, rewind, walk look and mouth clamp passed");

// The controller, not just its target pose, must actually close at all cadences.
for (const hz of [30, 60, 120]) {
  const controller = new FaceController("blink");
  let minimum = 1;
  let maxStep = 0;
  let previousEye = 1;
  for (let frame = 0; frame < hz * 5; frame++) {
    const pose = controller.step({ ...rest, time: frame / hz }, 1 / hz);
    minimum = Math.min(minimum, pose.eyeOpen);
    maxStep = Math.max(maxStep, Math.abs(pose.eyeOpen - previousEye));
    previousEye = pose.eyeOpen;
    assert.ok(Object.values(pose).every(Number.isFinite), "all interpolated traits are finite");
  }
  assert.equal(minimum, 0, `${hz} Hz reaches a fully closed eyelid`);
  // Smoothstep peaks at 1.5. The 75 ms close is the steep side: 20 per second.
  assert.ok(maxStep <= 20 / hz + 1e-9, `${hz} Hz eyelid step stays on the blink slope (${maxStep})`);
}
const envelope = Array.from({ length: 280 }, (_, ms) => blinkWeight(4.38 + ms / 1000, 0));
const shutAt = envelope.findIndex((weight) => weight === 1);
const openAgain = envelope.findIndex((weight, index) => index > shutAt && weight === 0);
assert.equal(shutAt, 75, "the retained close lasts 75 ms");
assert.equal(envelope.lastIndexOf(1), 115, "the retained shut hold ends at 115 ms");
assert.equal(openAgain, 270, "the retained reopen ends at 270 ms");
assert.ok(openAgain - 115 > shutAt, "reopening stays softer than the close");
const interrupt = new FaceController("interrupted");
interrupt.step({ ...rest, time: 1 }, 1 / 60);
const beforeInterrupt = { ...interrupt.pose };
interrupt.step({ ...rest, time: 1 + 1 / 120, grabbing: true, stretch: 1 }, 1 / 120);
assert.ok(
  Math.abs(interrupt.pose.eyeOpen - beforeInterrupt.eyeOpen) < 0.15,
  "a new effort starts from the current eyes",
);
assert.ok(
  interrupt.pose.mouthOpen > beforeInterrupt.mouthOpen && interrupt.pose.mouthOpen < 0.3,
  "the mouth retargets without snapping",
);
assert.ok(!("cheek" in interrupt.pose), "blush follows the smile without a separate animation clock");

const softImpact = situationPose("impact", { ...rest, compression: 0.1 });
const hardImpact = situationPose("impact", { ...rest, compression: 0.9 });
assert.ok(
  hardImpact.mouthOpen > softImpact.mouthOpen && hardImpact.browHeight < softImpact.browHeight,
  "impact follows actual body compression",
);

// Touch: a tap boops, petting cuddles, three quick taps tickle into a giggle.
{
  assert.equal(pickSituation({ ...rest, pokeAge: 0.1, pokeCount: 1 }, 0, 1.2), "boop");
  assert.equal(pickSituation({ ...rest, caress: true }, 0, 1.2), "cuddle");
  assert.equal(
    pickSituation({ ...rest, caress: true, pokeAge: 0.1, pokeCount: 1 }, 0, 1.2),
    "boop",
    "a tap interrupts petting",
  );
  assert.equal(pickSituation({ ...rest, pokeAge: 0.1, pokeCount: TICKLE.taps }, 0, 1.2), "joy", "a tickle giggles");
  assert.equal(pickSituation({ ...rest, grabbing: true, caress: true }, 0, 1.2), "grab", "effort outranks petting");
  assert.equal(pickSituation({ ...rest, pokeAge: 0.6, pokeCount: 1 }, 0, 1.2), "rest", "a boop fades");
  assert.ok(board.cuddle.eyeOpen === 0 && board.cuddle.smile === 1, "petting closes the eyes on a wide smile");
  assert.ok(
    board.boop.eyeOpen === 1 && board.boop.browHeight > board.rest.browHeight && board.boop.smile < board.rest.smile,
    "a boop widens the eyes",
  );
  // A cuddle lingers between strokes, then the face relaxes.
  const petted = new FaceController("pet");
  petted.step({ ...rest, time: 2, caress: true }, 0.05);
  assert.equal(petted.situation, "cuddle");
  petted.step({ ...rest, time: 2.3 }, 0.05);
  assert.equal(petted.situation, "cuddle", "a short gap between strokes keeps the cuddle");
  petted.step({ ...rest, time: 2.7 }, 0.05);
  assert.ok(petted.situation !== "cuddle", "the cuddle ends after the hold");
  // Giggling outlasts the last tap of a tickle.
  const tickled = new FaceController("tickle");
  tickled.step({ ...rest, time: 3, pokeAge: 0, pokeCount: TICKLE.taps }, 0.05);
  tickled.step({ ...rest, time: 3.8 }, 0.05);
  assert.equal(tickled.situation, "joy", "a tickle keeps giggling after the last tap");
  const quick = new FaceController("quick");
  quick.step({ ...rest, time: 5, pokeAge: 0, pokeCount: 1 }, 0.05);
  assert.equal(quick.situation, "boop");
  quick.step({ ...rest, time: 5.15, pokeAge: 0, pokeCount: TICKLE.taps }, 0.05);
  assert.equal(quick.situation, "joy", "the third tap giggles at once, without waiting for the boop to end");
  assert.ok(board.boop.mouthOpen > 0.6, "a boop opens a round mouth");
  // Tap bookkeeping.
  assert.equal(Object.keys(pokeCues(undefined, 1)).length, 0);
  const cues = pokeCues([0.1, 1.4, 1.9, 2.0], 2.1);
  assert.ok(Math.abs(cues.pokeAge! - 0.1) < 1e-9 && cues.pokeCount === 3, "only taps inside the tickle window count");
  assert.equal(
    pickSituation({ ...rest, time: 20, mood: { joy: 0.7, energy: 0.8, fright: 0 } }, 0, 1),
    "rest",
    "a lively mood does not doze",
  );
  assert.equal(
    pickSituation({ ...rest, time: 20, mood: { joy: 0.5, energy: 0.2, fright: 0 } }, 0, 1),
    "drowsy",
    "a tired mood dozes",
  );
  console.log("verify-expression: boop, cuddle and tickle passed");
}
