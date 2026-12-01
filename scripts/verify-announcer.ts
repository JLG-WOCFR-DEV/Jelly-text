import { installMiniDom } from "./verify-ui-shell-dom.ts";
import { mountAnnouncer } from "../src/ui/announcer.ts";
installMiniDom();
let now = 0,
  seq = 0,
  assertions = 0;
const tasks = new Map<number, { at: number; fn: () => void }>();
const later = (fn: () => void, ms: number) => {
  const id = ++seq;
  tasks.set(id, { at: now + ms, fn });
  return id;
};
const advance = (ms: number) => {
  const end = now + ms;
  while (true) {
    const task = [...tasks].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!task) break;
    now = task[1].at;
    tasks.delete(task[0]);
    task[1].fn();
  }
  now = end;
};
const assert = (ok: unknown, message: string) => {
  assertions++;
  if (!ok) throw new Error(message);
};
const ui = mountAnnouncer({
  now: () => now,
  later,
  cancel: (id) => {
    tasks.delete(id);
  },
  frame: (fn) => later(fn, 16),
  cancelFrame: (id) => {
    tasks.delete(id);
  },
});
document.body.append(ui.element);
assert(ui.element.getAttribute("aria-live") === "polite", "polite hidden region");
ui.say("Bravo");
ui.say("Bravo");
assert(ui.element.textContent === "", "delivery waits a frame");
advance(16);
assert(ui.element.textContent === "Bravo", "first delivery");
ui.say("Bravo");
advance(1000);
assert(tasks.size === 0, "same message suppressed during three seconds");
ui.say("Autre");
advance(499);
assert(ui.element.textContent === "Bravo", "different message waits 1.5 seconds");
advance(17);
assert(ui.element.textContent === "Autre", "different message delivered after interval");
advance(1500);
ui.say("Bravo");
advance(16);
assert(ui.element.textContent === "Bravo", "same message can return after three seconds");
ui.say("En attente");
ui.dispose();
advance(5000);
assert(!ui.element.isConnected && !tasks.size, "dispose removes region and pending delivery");
console.log(`verify-announcer: ${assertions} assertions passed`);
