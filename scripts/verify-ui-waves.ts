import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();
import { createMockApp, createDefaultDocument, createJellyApp, MockJellyRuntime } from "../src/app/index.ts";
import { mountLightPanel } from "../src/ui/light-panel.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
let listener: (() => void) | undefined;
const media = {
  matches: false,
  addEventListener(_type: string, callback: () => void) {
    listener = callback;
  },
  removeEventListener() {
    listener = undefined;
  },
};
window.matchMedia = (() => media) as unknown as typeof window.matchMedia;
const { app } = createMockApp();
const panel = mountLightPanel(app, { run: (command) => app.dispatch(command) });
document.body.append(panel.element);
const control = panel.element.querySelector('[data-testid="wave-controls"]') as HTMLElement;
const buttons = ["off", "gentle", "swell", "storm"].map(
  (mode) => panel.element.querySelector(`[data-testid="wave-mode-${mode}"]`) as HTMLButtonElement,
);
panel.render(app.getState());
assert(control.hidden, "no wavemaker controls outside pool");
await app.dispatch({ type: "setFloor", floor: "pool" });
panel.render(app.getState());
assert(!control.hidden && !control.inert, "pool reveals the wavemaker");
assert(buttons.map((b) => b.textContent).join("/") === "Arrêt/Douce/Houle/Tempête", "French names");
assert(
  buttons[0]!.getAttribute("aria-checked") === "true" && buttons[0]!.tabIndex === 0,
  "default off announced and focusable",
);
buttons[2]!.click();
await flush();
panel.render(app.getState());
assert(
  app.getState().document.waveMachine?.mode === "swell" && buttons[2]!.getAttribute("aria-checked") === "true",
  "swell command selected",
);
await app.dispatch({ type: "undo" });
panel.render(app.getState());
assert(
  !app.getState().document.waveMachine && buttons[0]!.getAttribute("aria-checked") === "true",
  "undo restores absent setting and off",
);
buttons[0]!.focus();
buttons[0]!.dispatchEvent(new MiniEvent("keydown", { key: "ArrowRight", bubbles: true }) as unknown as KeyboardEvent);
await flush();
panel.render(app.getState());
assert(
  document.activeElement === buttons[1] && app.getState().document.waveMachine?.mode === "gentle",
  "arrows move focus and select",
);
await app.dispatch({ type: "setWaveMachine", mode: "storm" });
panel.render(app.getState());
media.matches = true;
listener?.();
assert(
  buttons[1]!.getAttribute("aria-checked") === "true" && buttons[2]!.disabled && buttons[3]!.disabled,
  "reduced caps effective mode and disables larger waves",
);
assert(app.getState().document.waveMachine?.mode === "storm", "preference preserves requested document mode");
assert(control.querySelector("p")!.textContent!.includes("limitée à Douce"), "reduced limit explained");
buttons[1]!.focus();
buttons[1]!.dispatchEvent(new MiniEvent("keydown", { key: "ArrowRight", bubbles: true }) as unknown as KeyboardEvent);
await flush();
panel.render(app.getState());
assert(app.getState().document.waveMachine?.mode === "off", "arrows skip disabled storm and swell");
media.matches = false;
listener?.();
assert(!buttons[3]!.disabled, "OS preference change restores controls");
app.reportSimulation({ status: "busy" });
panel.render(app.getState());
assert(
  buttons.every((button) => button.disabled),
  "busy blocks edits",
);
panel.dispose();
assert(!listener, "preference listener removed");

const documentLab = createDefaultDocument();
documentLab.engine = "volumetric";
const lab = createJellyApp(new MockJellyRuntime(documentLab, ["hybrid", "volumetric"]), documentLab);
const labPanel = mountLightPanel(lab, { run: (command) => lab.dispatch(command) });
labPanel.render(lab.getState());
const labControls = labPanel.element.querySelector('[data-testid="wave-controls"]') as HTMLElement;
assert(
  !labControls.hidden &&
    [...labControls.querySelectorAll("button")].every((button) => (button as HTMLButtonElement).disabled),
  "lab explains unavailable control",
);
assert(labControls.querySelector("p")!.textContent!.includes("Hybride"), "lab explanation");
assert(!(await lab.dispatch({ type: "setWaveMachine", mode: "gentle" })).ok, "lab refuses actual command");
labPanel.dispose();
console.log(`verify-ui-waves: ${assertions} assertions passed`);
