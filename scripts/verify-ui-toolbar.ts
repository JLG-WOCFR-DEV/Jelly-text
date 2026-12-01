import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();
import { createMockApp } from "../src/app/index.ts";
import { mountToolbar } from "../src/ui/toolbar.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
async function flush() {
  for (let i = 0; i < 30; i++) await Promise.resolve();
}
const { app } = createMockApp();
const modes: string[] = [];
const toolbar = mountToolbar(app, {
  run: (command) => app.dispatch(command),
  onModeChange: (mode) => modes.push(mode),
});
document.body.append(toolbar.element);
const unsubscribe = app.subscribe((state) => toolbar.render(state));
const button = (id: string) => toolbar.element.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
const panel = toolbar.element.querySelector('[data-testid="add-panel"]') as HTMLElement;
const initialCount = app.getState().document.objects.length;
assert(panel.hidden && panel.inert, "adding is hidden until requested");
assert(toolbar.capture.closest("[hidden]"), "there is no permanent typing field in the toolbar");
assert(button("undo").disabled && button("redo").disabled, "history actions start disabled");
assert(button("tool-move").getAttribute("aria-pressed") === "true", "move is the explicit default tool");
assert(button("tool-explore") && button("tool-bounce"), "explore and bounce are present in the toolbar");
assert(button("tool-hour").dataset.icon === "clock", "the hour has its own clock icon in the toolbar");
button("tool-hour").click();
await flush();
assert(
  toolbar.decorPanel.getAttribute("aria-label") === "Heure de la journée" &&
    button("tool-hour").getAttribute("aria-expanded") === "true",
  "the clock opens the hour controls directly",
);
button("decor-hour-noon").click();
await flush();
assert(
  app.getState().document.light.hour === 13 && app.getState().document.floor === "salon",
  "the clock changes the hour without replacing the decor",
);
assert(
  document.activeElement === button("tool-hour") && button("tool-hour").getAttribute("aria-label")?.includes("13 h"),
  "choosing an hour restores focus and updates the clock's accessible name",
);
await app.dispatch({ type: "undo" });
await flush();
button("open-add").click();
await flush();
button("add-basin").click();
await flush();
assert(
  app.getState().document.floor === "salon-pool" && panel.hidden,
  "Add basin installs the water in the living room and closes creation",
);
button("open-add").click();
await flush();
assert(button("add-basin").disabled, "an installed basin cannot be added twice");
button("open-add").click();
await flush();
assert(app.getState().document.objects.length === initialCount, "adding the water keeps the existing composition");
await app.dispatch({ type: "undo" });
await flush();
assert(app.getState().document.floor === "salon", "one undo restores the original decor");
button("open-add").click();
await flush();
button("open-export").click();
await flush();
assert(
  panel.hidden && app.getState().presentation.panel === "export",
  "direct export closes creation and opens the real export section",
);
assert(button("open-export").getAttribute("aria-expanded") === "true", "direct export exposes its panel state");
await app.dispatch({ type: "openPanel", panel: null });
assert(
  !button("tool-deform") && button("tool-move").getAttribute("aria-label")?.startsWith("Toucher"),
  "one touch tool replaces Déplacer and Malaxer",
);
button("tool-explore").click();
await flush();
assert(
  modes.at(-1) === "explore" && button("tool-explore").getAttribute("aria-pressed") === "true",
  "explore mode is selectable",
);
button("tool-move").click();
await flush();
assert(modes.at(-1) === "move", "move mode can be restored");
button("open-add").click();
await flush();
assert(
  !panel.hidden && !panel.inert && document.activeElement === toolbar.capture,
  "Add opens and focuses a native text field",
);
assert(button("add-text").disabled, "blank text cannot be inserted");
toolbar.capture.value = "SOS";
toolbar.capture.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(app.getState().document.objects.length === initialCount, "editing a draft does not insert characters yet");
const form = toolbar.capture.closest("form")!;
form.dispatchEvent(new MiniEvent("submit", { bubbles: true }) as unknown as Event);
await flush();
assert(app.getState().document.text === "SOS", "submitting inserts the whole word");
assert(panel.hidden && toolbar.capture.value === "", "successful insertion closes and clears the draft");
button("undo").click();
await flush();
assert(
  app.getState().document.objects.length === initialCount && !button("redo").disabled,
  "Undo removes the word as one action",
);
button("redo").click();
await flush();
assert(app.getState().document.text === "SOS", "Redo restores the word");
button("open-add").click();
await flush();
button("add-mascot").click();
await flush();
assert(
  app.getState().document.objects.at(-1)?.mascot === true &&
    app.getState().document.objects.at(-1)?.mascotShape === "ghost",
  "Add mascot creates the default ghost",
);
button("open-add").click();
await flush();
const shape = toolbar.element.querySelector('[data-testid="add-mascot-shape"]') as HTMLSelectElement;
assert(
  shape.querySelectorAll("option").length === 6 && !shape.textContent?.includes("Haricot"),
  "the creator offers exactly the original drop and the five selected silhouettes",
);
shape.value = "bunny";
button("add-mascot").click();
await flush();
assert(
  app.getState().document.objects.at(-1)?.mascotShape === "bunny",
  "the creator sends the actual chosen profile, rather than just changing a label",
);
button("open-add").click();
await flush();
button("add-blob").click();
await flush();
assert(
  app.getState().document.objects.at(-1)?.char === "blob" && !app.getState().document.objects.at(-1)?.mascot,
  "Add drop remains a plain drop",
);
button("open-add").click();
await flush();
button("add-block").click();
await flush();
assert(app.getState().document.objects.at(-1)?.prop === "block", "Add block creates a solid obstacle");
button("open-add").click();
await flush();
button("add-ramp").click();
await flush();
assert(app.getState().document.objects.at(-1)?.prop === "ramp", "Add ramp creates a ramp obstacle");
button("open-add").click();
await flush();
button("add-post").click();
await flush();
assert(app.getState().document.objects.at(-1)?.prop === "post", "Add post creates the selectable round obstacle");
button("pause").click();
await flush();
assert(app.getState().simulation.paused && !button("tool-move").disabled, "objects can be positioned while paused");
assert(button("pause").getAttribute("aria-label") === "Reprendre", "paused simulation is labeled Reprendre");
app.reportSimulation({ status: "error", error: "Échec simulé.", paused: true });
toolbar.render(app.getState());
assert(button("pause").getAttribute("aria-label") === "Réessayer", "a recoverable simulation error offers Réessayer");
app.reportSimulation({ status: "running", error: null, paused: false });
toolbar.render(app.getState());
app.reportSimulation({ status: "busy" });
assert(
  button("open-add").disabled && button("undo").disabled && button("redo").disabled && button("tool-move").disabled,
  "editing disables during an operation",
);
assert(!toolbar.settings.disabled, "settings remain reachable while busy");
app.reportSimulation({ status: "ready" });
button("open-add").click();
await flush();
toolbar.capture.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
assert(panel.hidden && document.activeElement === button("open-add"), "Escape closes Add and restores focus");
// Phone menu: each entry clicks the original control, so both paths share one action.
await app.dispatch({ type: "openPanel", panel: null });
await flush();
button("tool-more").click();
await flush();
const items = () =>
  [...document.querySelectorAll('[role="menuitem"]')].map((node) => (node as HTMLElement).dataset.item);
assert(
  items().join() === "bounce,decor,hour,frame,help,settings",
  `the Plus menu holds the secondary actions, including the hour: ${items().join()}`,
);
(document.querySelector('[data-item="hour"]') as HTMLButtonElement).click();
await flush();
assert(
  toolbar.decorPanel.getAttribute("aria-label") === "Heure de la journée" && toolbar.isDecorOpen(),
  "Plus → Changer l’heure opens the same hour controls",
);
toolbar.closeDecor();
button("tool-more").click();
await flush();
(document.querySelector('[data-item="settings"]') as HTMLButtonElement).click();
await flush();
assert(app.getState().presentation.panel !== null, "Plus → Réglages opens the settings like the toolbar button");
await app.dispatch({ type: "openPanel", panel: null });
await flush();
toolbar.setMode("explore");
button("tool-more").click();
await flush();
assert(
  items().includes("home") && (document.querySelector('[data-item="bounce"]') as HTMLButtonElement).disabled,
  "embodied: Revenir au départ appears and Rebondir follows the toolbar's availability",
);
button("tool-more").click();
await flush();
toolbar.setMode("move");
unsubscribe();
toolbar.dispose();
console.log(`UI toolbar: ${assertions} assertions passed.`);
