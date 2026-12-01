// Plan 019, phase 2, lot 4: a standard gamepad plays like the keyboard and the touch stick.
import { PAD, padIntent } from "../src/services/gamepad.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const buttons = (...down: number[]) => Array.from({ length: 16 }, (_, i) => down.includes(i));
const idle = { axes: [0, 0, 0, 0], buttons: buttons() };

let i = padIntent(idle, [], false, false);
assert(
  i.stick === null && !i.held && !i.run && !i.jump && !i.keys.length,
  "an idle pad leaves touch and keyboard alone",
);
i = padIntent({ axes: [0.1, -0.1], buttons: buttons() }, [], false, false);
assert(i.stick === null, "a stick inside the dead zone is ignored");
i = padIntent({ axes: [0.6, -0.7], buttons: buttons() }, [], false, false);
assert(
  i.stick?.x === 0.6 && i.stick.y === -0.7 && i.held,
  "the left stick walks, up being forward like the touch stick",
);
i = padIntent(idle, [], true, false);
assert(i.stick?.x === 0 && i.stick.y === 0 && !i.held, "letting go of the stick stops the walk it held");

i = padIntent({ axes: [0, 0], buttons: buttons(PAD.a) }, [], false, false);
assert(i.keys.join() === "e", "A acts, once per press");
assert(
  padIntent({ axes: [0, 0], buttons: buttons(PAD.a) }, buttons(PAD.a), false, false).keys.length === 0,
  "holding A does not repeat the action",
);
assert(
  padIntent({ axes: [0, 0], buttons: buttons(PAD.x) }, [], false, false).keys.join() === "i",
  "X opens the pockets",
);
i = padIntent({ axes: [0, 0], buttons: buttons(PAD.y) }, [], false, false);
assert(
  i.jump && !padIntent({ axes: [0, 0], buttons: buttons(PAD.y) }, buttons(PAD.y), false, false).jump,
  "Y jumps on the press, not while held",
);
assert(padIntent({ axes: [0, 0], buttons: buttons(PAD.b) }, [], false, false).run, "B held runs");

i = padIntent({ axes: [0.8, 0], buttons: buttons(PAD.b, PAD.y) }, [], true, true);
assert(
  i.keys.join() === "Escape" && !i.run && !i.jump && i.stick?.x === 0,
  "with a panel open, B closes it and the stick stops walking",
);
assert(
  padIntent({ axes: [0, 0], buttons: buttons(PAD.a) }, [], false, true).keys.join() === "e",
  "A still acts in a panel",
);
console.log(`verify-gamepad: ${assertions} assertions passed`);
