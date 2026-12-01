import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();
import { ExploreInput } from "../src/explore.ts";
import { mountExplorePad, vibrateExplore } from "../src/ui/explore-pad.ts";

let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const input = new ExploreInput();
input.enabled = true;
let exits = 0;
const pad = mountExplorePad({
  onControl: (action, pressed) => input.control(action, pressed),
  onLeave: () => {
    exits++;
  },
});
document.body.append(pad.element);
const node = (action: string) => pad.element.querySelector(`[data-testid="explore-${action}"]`) as HTMLButtonElement;
const pointer = (type: string, id: number, button = 0) => {
  const event = new MiniEvent(type, { button, bubbles: true });
  Object.assign(event, { pointerId: id });
  return event as unknown as PointerEvent;
};
const key = (type: string, value: string, repeat = false) => {
  const event = new MiniEvent(type, { key: value, bubbles: true });
  Object.assign(event, { repeat });
  return event as unknown as KeyboardEvent;
};
assert(pad.element.hidden && pad.element.inert, "pad leaves normal editing and its tab order clear");
pad.render(true, true);
assert(!pad.element.hidden && !node("forward").disabled, "exploring exposes real controls");
node("forward").dispatchEvent(pointer("pointerdown", 1));
node("right").dispatchEvent(pointer("pointerdown", 2));
assert(input.buttons().forward && input.buttons().right, "two pointers can walk diagonally");
assert(node("forward").getAttribute("aria-pressed") === "true", "held control reports its pressed state");
node("forward").dispatchEvent(pointer("pointerup", 9));
assert(input.buttons().forward, "an unrelated pointer cannot release a held direction");
node("forward").dispatchEvent(pointer("pointerup", 1));
assert(!input.buttons().forward && input.buttons().right, "release ends only its own direction before scene isolation");
window.dispatchEvent(pointer("pointercancel", 2));
assert(!input.buttons().right, "window cancellation is a release fallback");
node("left").dispatchEvent(pointer("pointerdown", 3));
node("left").dispatchEvent(pointer("lostpointercapture", 3));
assert(!input.buttons().left, "losing pointer capture cannot leave walking stuck");
node("jump").dispatchEvent(pointer("pointerdown", 4));
assert(input.consumeJump() && !input.consumeJump(), "held jump sends one actual impulse");
node("jump").dispatchEvent(pointer("pointerup", 4));
node("run").dispatchEvent(pointer("pointerdown", 11));
node("forward").dispatchEvent(pointer("pointerdown", 12));
assert(input.buttons().run && input.buttons().forward, "running can be held alongside a direction on touch screens");
node("run").dispatchEvent(pointer("pointercancel", 11));
assert(!input.buttons().run && input.buttons().forward, "cancelling run preserves the held direction");
node("forward").dispatchEvent(pointer("pointerup", 12));
node("forward").dispatchEvent(pointer("pointerdown", 5, 2));
assert(!input.buttons().forward, "secondary mouse buttons do not drive the mascot");
const down = key("keydown", "Enter");
node("back").dispatchEvent(down);
assert(
  down.defaultPrevented && input.buttons().back,
  "keyboard activation holds the actual movement and blocks a duplicate click",
);
node("back").dispatchEvent(key("keyup", "Enter"));
assert(!input.buttons().back, "keyboard release ends the movement");
node("left").dispatchEvent(key("keydown", " "));
node("left").dispatchEvent(new MiniEvent("blur") as unknown as Event);
assert(!input.buttons().left, "focus loss cancels held keyboard activation");
node("right").dispatchEvent(pointer("pointerdown", 6));
pad.render(true, false);
assert(!input.buttons().right && node("right").disabled, "pause releases every control and disables new admission");
node("forward").dispatchEvent(pointer("pointerdown", 7));
assert(!input.buttons().forward, "disabled controls also reject programmatic pointer events");
pad.render(true, true);
node("forward").dispatchEvent(pointer("pointerdown", 8));
window.dispatchEvent(new MiniEvent("blur") as unknown as Event);
assert(!input.buttons().forward, "window blur cancels walking");
node("back").dispatchEvent(pointer("pointerdown", 9));
Object.assign(document, { hidden: true });
document.dispatchEvent(new MiniEvent("visibilitychange") as unknown as Event);
assert(!input.buttons().back, "hiding the document cancels walking");
Object.assign(document, { hidden: false });
const activation = new MiniEvent("click");
Object.assign(activation, { detail: 0 });
node("forward").dispatchEvent(activation as unknown as Event);
assert(input.buttons().forward, "assistive click activates a short walking step");
pad.render(false, true);
assert(
  !input.buttons().forward && pad.element.hidden && pad.element.inert,
  "exiting cancels an assistive activation timer",
);
await new Promise((resolve) => setTimeout(resolve, 260));
assert(!input.buttons().forward, "cancelled activation cannot restart movement later");
pad.render(true, true);
node("leave").click();
await Promise.resolve();
await Promise.resolve();
assert(exits === 1, "Terminer invokes the actual mode exit");
node("right").dispatchEvent(pointer("pointerdown", 10));
pad.dispose();
assert(
  !input.buttons().right && !document.body.contains(pad.element),
  "disposal releases controls and removes the overlay",
);
console.log(`verify-ui-explore-pad: ${assertions} assertions passed`);

let reduced = false,
  vibration = 0;
Object.assign(globalThis, {
  matchMedia: (query: string) => ({
    matches: query.includes("coarse") || (reduced && query.includes("reduced-motion")),
  }),
});
Object.defineProperty(navigator, "vibrate", {
  configurable: true,
  value: (duration: number) => {
    vibration += duration;
    return true;
  },
});
vibrateExplore(false);
assert(vibration === 0, "replay has no haptic");
vibrateExplore(true);
assert(vibration === 12, "live coarse pointer gets 12ms");
reduced = true;
vibrateExplore(true);
assert(vibration === 12, "reduced motion suppresses vibration");
reduced = false;
const touch = mountExplorePad({
  onControl: (a, p) => input.control(a, p),
  onStick: (x, y) => input.setStick(x, y),
  onLeave() {},
});
document.body.append(touch.element);
touch.render(true, true);
const stick = touch.element.querySelector('[data-testid="explore-stick"]') as HTMLElement;
Object.assign(stick, { getBoundingClientRect: () => ({ left: 10, top: 10, width: 120, height: 120 }) });
const drag = (type: string, id: number, x = 70, y = 10) => {
  const event = pointer(type, id);
  Object.assign(event, { clientX: x, clientY: y });
  stick.dispatchEvent(event);
};
drag("pointerdown", 30);
assert(input.buttons().stick?.y === -1, "real pad drag emits a bounded analog vector");
const thumb = stick.querySelector("span") as HTMLElement;
assert(thumb.style.transform.includes("-34px"), "thumb moves to bounded edge");
drag("pointermove", 31, 130, 70);
assert(input.buttons().stick?.y === -1, "second pointer cannot steal stick");
input.down(key("keydown", "z"));
drag("pointerup", 30);
assert(!input.buttons().stick && input.buttons().forward, "release centres stick and keeps keyboard");
input.clear();
drag("pointerdown", 32);
drag("lostpointercapture", 32);
assert(!input.buttons().stick && thumb.style.transform === "translate(0px, 0px)", "capture loss centres and releases");
for (const event of ["pointercancel", "blur", "visibilitychange", "pause", "dispose"]) {
  drag("pointerdown", 40);
  if (event === "blur") window.dispatchEvent(new MiniEvent(event) as unknown as Event);
  else if (event === "visibilitychange") {
    Object.assign(document, { hidden: true });
    document.dispatchEvent(new MiniEvent(event) as unknown as Event);
    Object.assign(document, { hidden: false });
  } else if (event === "pause") touch.render(true, false);
  else if (event === "dispose") touch.dispose();
  else drag(event, 40);
  assert(!input.buttons().stick, `${event} releases analog input`);
  touch.render(true, true);
}
console.log(`verify-ui-explore-pad: ${assertions} assertions passed with touch/haptic coverage`);
