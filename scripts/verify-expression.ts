const assert = {
  ok(value: unknown, message = "Assertion failed") { if (!value) throw new Error(message); },
  equal(actual: unknown, expected: unknown, message?: string) {
    if (actual !== expected) throw new Error(message ?? `Expected ${expected}, got ${actual}`);
  },
};

import {
  FaceController,
  blinkWeight,
  expressionBoard,
  mouthCurveY,
  pickSituation,
  situationPose,
  type FaceCues,
} from "../src/graphics/expression.ts";

const rest: FaceCues = { time: 1.2, grabbing: false, reduced: false };
const board = expressionBoard(1.2);
assert.ok(board.impact.eyeOpen < 0.15 && board.grab.mouthOpen === 1, "impact and grab stay readable on the board");
assert.ok(board.lift.mouthOpen > 0.4 && board.lift.eyeOpen === 1, "lift is a small open-mouthed surprise");
assert.ok(board.joy.smile > board.rest.smile && board.curious.lookX > 0.4, "joy and curiosity differ from rest");
assert.ok(board.drowsy.eyeOpen < 0.35 && board.rest.eyeOpen > 0.9, "drowsy lowers the lids");
assert.ok(board.grab.smile < board.rest.smile, "effort is not a grin piled on rest");

assert.equal(pickSituation({ ...rest, impactAge: 0, grabbing: true }, 0, 1.2), "impact");
assert.equal(pickSituation({ ...rest, grabbing: true, vy: 0.5 }, 0, 1.2), "grab");
assert.equal(pickSituation({ ...rest, vy: 0.5 }, 0, 1.2), "lift");
assert.equal(pickSituation(rest, 2, 1.2), "joy");
assert.equal(pickSituation({ ...rest, pointer: { x: 0.2, y: 0 } }, 0, 1.2), "curious");
assert.equal(pickSituation(rest, 0, 1.2), "rest");
assert.equal(pickSituation({ ...rest, time: 10 }, 0, 1), "drowsy");
assert.equal(pickSituation({ ...rest, reduced: true, grabbing: true, impactAge: 0 }, 0, 0), "rest");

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
assert.ok(Math.abs(rewind.pose.mouthOpen - situationPose("rest", { ...rest, time: 0.2 }, rewind.phase).mouthOpen) < 1e-6, "rewind snaps instead of lerping backward");

const joy = new FaceController("joy");
joy.step({ ...rest, time: 1, grabbing: true }, 0.05);
joy.step({ ...rest, time: 1.1, grabbing: false }, 0.05);
assert.equal(joy.situation, "joy");

for (const x of [-0.0065, 0, 0.0065]) {
  const y = mouthCurveY(x, -0.0058, { smile: 1, mouthOpen: 1 });
  assert.ok(y >= -0.0125 && y <= -0.0022, "mouth stays on the front of the drop");
}
assert.ok(
  mouthCurveY(0.0065, -0.0058, { smile: 1, mouthOpen: 0 }) >
  mouthCurveY(0, -0.0058, { smile: 1, mouthOpen: 0 }),
  "smile corners sit above the centre",
);

console.log("verify-expression: board, priority, independence, blink, pause, rewind and mouth clamp passed");
