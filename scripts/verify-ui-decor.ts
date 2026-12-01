import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();
import { createMockApp, createDefaultDocument } from "../src/app/index.ts";
import { mountDecorPopover } from "../src/ui/decor-popover.ts";

let assertions = 0;
function assert(ok: unknown, message: string) {
  assertions++;
  if (!ok) throw new Error(message);
}
async function flush() {
  for (let i = 0; i < 80; i++) await Promise.resolve();
}
const { app, adapter } = createMockApp();
const spoken: string[] = [];
const ui = mountDecorPopover(app, { run: (c) => app.dispatch(c), announce: (text) => spoken.push(text) });
document.body.append(ui.panel);
const stop = app.subscribe((state) => ui.render(state));
const button = (id: string) => ui.panel.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const key = async (node: HTMLElement, key: string) => {
  node.focus();
  node.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key }) as unknown as KeyboardEvent);
  await flush();
};
const trigger = document.createElement("button");
document.body.append(trigger);
ui.open(trigger);
assert(document.activeElement === button("decor-salon"), "opening focuses the checked place");
assert(
  button("decor-salon").tabIndex === 0 && button("decor-town").tabIndex === -1,
  "only the checked place is in the tab order",
);
assert(button("decor-hour-morning").tabIndex === 0, "a custom hour keeps a single moment entry");
await key(button("decor-salon"), "ArrowUp");
assert(
  app.getState().document.floor === "candy" && document.activeElement === button("decor-candy"),
  "arrows select and focus the previous place",
);
assert(
  ui.isOpen() && spoken.at(-1) === "Décor : Rivière de bonbons.",
  "navigation stays open and announces one accepted location",
);
await key(button("decor-candy"), "Home");
assert(app.getState().document.floor === "town", "Home reaches the first place");
await key(button("decor-town"), "End");
assert(app.getState().document.floor === "plain", "End reaches the last place");
await key(button("decor-plain"), "ArrowRight");
assert(app.getState().document.floor === "town", "arrows wrap");
await key(button("decor-hour-morning"), "End");
assert(
  app.getState().document.light.hour === 23 && button("decor-hour-night").getAttribute("aria-checked") === "true",
  "moments use the same radio navigation",
);
assert(spoken.at(-1)?.includes("23 h, la nuit"), "the accepted moment is spoken");
await key(button("decor-hour-night"), "Enter");
assert(!ui.isOpen() && document.activeElement === trigger, "Enter chooses and returns focus");
const hourTrigger = document.createElement("button");
document.body.append(hourTrigger);
ui.open(trigger);
ui.open(hourTrigger, "hour");
assert(
  ui.panel.getAttribute("aria-label") === "Heure de la journée" &&
    (ui.panel.querySelector(".decor-places") as HTMLElement).hidden,
  "the hour shortcut hides places and names its panel",
);
assert(document.activeElement === button("decor-hour-night"), "the hour shortcut focuses the chosen moment");
assert(
  ui.isOpen(hourTrigger) && !ui.isOpen(trigger) && trigger.getAttribute("aria-expanded") === "false",
  "switching triggers clears the old expanded state",
);
window.dispatchEvent(new MiniEvent("keydown", { key: "Escape" }) as unknown as KeyboardEvent);
assert(!ui.isOpen() && document.activeElement === hourTrigger, "Escape returns focus to the clock shortcut");
ui.open(trigger);
assert(
  !(ui.panel.querySelector(".decor-places") as HTMLElement).hidden && ui.panel.getAttribute("aria-label") === "Décor",
  "the decor shortcut restores the complete panel",
);
ui.open(trigger);
await key(button("decor-town"), " ");
assert(!ui.isOpen() && document.activeElement === trigger, "Space chooses and returns focus");

ui.open(trigger);
const slider = button("slider-hour") as unknown as HTMLInputElement;
const before = app.getState().document.light.hour,
  count = spoken.length;
slider.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as Event);
await flush();
const transaction = app.getState().presentation.transaction?.id;
for (const value of [19, 20, 21]) {
  slider.value = String(value);
  slider.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
  await flush();
  assert(app.getState().presentation.transaction?.id === transaction, "all previews share one transaction");
}
assert(spoken.length === count, "previews do not announce");
slider.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
assert(
  !app.getState().presentation.transaction && spoken.length === count + 1 && spoken.at(-1)?.startsWith("21 h"),
  "one commit produces one announcement",
);
await app.dispatch({ type: "undo" });
assert(app.getState().document.light.hour === before, "one undo restores all hour previews");
slider.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as Event);
await flush();
slider.value = "8";
slider.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
const beforeCancel = spoken.length;
slider.dispatchEvent(new MiniEvent("pointercancel", { bubbles: true }) as unknown as Event);
await flush();
assert(
  app.getState().document.light.hour === before && spoken.length === beforeCancel,
  "cancellation restores the hour silently",
);
slider.value = "21";
slider.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
slider.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
assert(
  app.getState().document.light.hour === 21 && !app.getState().presentation.transaction,
  "native input and change in one event turn keep the final preview",
);
adapter.rejectNextApply("refus");
const beforeReject = spoken.length;
button("decor-candy").click();
await flush();
assert(ui.isOpen() && spoken.length === beforeReject, "a rejected choice stays open and silent");
trigger.focus();
window.dispatchEvent(new MiniEvent("keydown", { key: "Escape" }) as unknown as KeyboardEvent);
assert(!ui.isOpen() && document.activeElement === trigger, "Escape closes even after Tab leaves the popover");
ui.open(trigger);
slider.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as Event);
ui.close(true);
await flush();
assert(!app.getState().presentation.transaction, "closing during admission leaves no orphan gesture");
ui.open(trigger);
slider.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as Event);
slider.dispatchEvent(new MiniEvent("pointercancel", { bubbles: true }) as unknown as Event);
await flush();
assert(!app.getState().presentation.transaction, "a cancelled touch during admission leaves no orphan transaction");
slider.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as Event);
slider.dispatchEvent(new MiniEvent("blur", { bubbles: true }) as unknown as Event);
await flush();
assert(!app.getState().presentation.transaction, "losing focus during admission completes the gesture");

const doc = createDefaultDocument();
doc.engine = "volumetric";
doc.floor = "wood";
ui.render({ ...app.getState(), document: doc });
assert(
  button("decor-pool").disabled && button("decor-salon-pool").disabled && !button("decor-candy").disabled,
  "basins require the hybrid engine",
);
ui.render({ ...app.getState(), simulation: { ...app.getState().simulation, status: "busy" } });
assert(button("decor-town").disabled && slider.disabled, "busy disables the choices");
stop();
ui.dispose();
const bar = document.createElement("div");
document.body.append(bar);
const portal = mountDecorPopover(app, { run: (c) => app.dispatch(c) });
bar.append(portal.panel);
const match = window.matchMedia;
window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia;
portal.open(trigger);
assert(portal.panel.parentElement === document.body, "the mobile sheet escapes the blurred toolbar containing block");
const touch = new MiniEvent("pointerdown", { bubbles: true });
portal.panel.dispatchEvent(touch as unknown as Event);
assert(
  touch.propagationStopped && portal.panel.dataset.jellyUi === "true",
  "the portalled sheet still owns scene gestures and keyboard context",
);
window.matchMedia = match;
window.dispatchEvent(new MiniEvent("resize") as unknown as Event);
assert(portal.panel.parentElement === bar, "resizing to desktop restores the anchored popover parent");
portal.dispose();
assert(!portal.panel.parentElement, "disposing removes a portalled sheet");
console.log(`verify-ui-decor: ${assertions} assertions passed`);
