import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createMockApp,
  createJellyApp,
  createDefaultDocument,
  MockJellyRuntime,
  LIGHT_PRESETS,
  TRANSACTION_BUSY_MESSAGE,
} from "../src/app/index.ts";
import { mountLightPanel } from "../src/ui/light-panel.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

function letters(app: ReturnType<typeof createMockApp>["app"]): string {
  return JSON.stringify(app.getState().document.objects);
}

function camera(app: ReturnType<typeof createMockApp>["app"]): string {
  return JSON.stringify(app.getState().document.camera);
}

function spoken(root: HTMLElement): string {
  return [...root.querySelectorAll("button, p, span, label, output")].map((node) => node.textContent ?? "").join(" ");
}

const { app, adapter } = createMockApp();
await app.dispatch({ type: "addText", text: "AB" });
const panel = mountLightPanel(app, { run: (command) => app.dispatch(command) });
document.body.append(panel.element);
panel.render(app.getState());

const status = panel.element.querySelector('[data-testid="light-status"]') as HTMLElement;
const soft = panel.element.querySelector('[data-testid="light-preset-soft"]') as HTMLButtonElement;
const side = panel.element.querySelector('[data-testid="light-preset-side"]') as HTMLButtonElement;
const back = panel.element.querySelector('[data-testid="light-preset-back"]') as HTMLButtonElement;
const restore = panel.element.querySelector('[data-testid="restore-light"]') as HTMLButtonElement;
const azimuth = panel.element.querySelector('[data-testid="slider-azimuth"]') as HTMLInputElement;
const elevation = panel.element.querySelector('[data-testid="slider-elevation"]') as HTMLInputElement;
const intensity = panel.element.querySelector('[data-testid="slider-intensity"]') as HTMLInputElement;
const floor = panel.element.querySelector('[data-testid="floor"]') as HTMLSelectElement;
assert(
  [...floor.querySelectorAll("option")].some(
    (option) => (option as HTMLOptionElement).value === "salon" && option.textContent?.includes("Salon"),
  ),
  "the room is a named selectable decor",
);
assert(
  [...floor.querySelectorAll("option")].some(
    (option) => (option as HTMLOptionElement).value === "pool" && option.textContent === "Bassin d’eau",
  ),
  "the basin is a named selectable decor",
);
const beforeLetters = letters(app);
const beforeCamera = camera(app);

assert(status.textContent === "Studio bleu", "the default preset is named");
assert(soft.getAttribute("aria-checked") === "true", "Studio bleu starts selected");
assert(
  side.getAttribute("aria-checked") === "false" && back.getAttribute("aria-checked") === "false",
  "other presets start idle",
);
assert(
  soft.textContent === "Studio bleu" && side.textContent === "Lumière latérale" && back.textContent === "Contre-jour",
  "preset names match the contract",
);
assert(
  azimuth.min === "-180" &&
    azimuth.max === "180" &&
    elevation.min === "5" &&
    elevation.max === "89" &&
    intensity.min === "0" &&
    intensity.max === "5",
  "slider bounds match the contract",
);
assert(!spoken(panel.element).includes("Lampe dans la scène"), "v1 does not advertise a scene lamp");
assert(restore.disabled, "restore stays quiet on a named preset");

side.click();
await flush();
panel.render(app.getState());
assert(
  JSON.stringify(app.getState().document.light) === JSON.stringify(LIGHT_PRESETS.side),
  "side applies the registry preset",
);
assert(status.textContent === "Lumière latérale", "the status follows the named preset");
assert(letters(app) === beforeLetters && camera(app) === beforeCamera, "a preset leaves letters and camera untouched");

back.click();
await flush();
panel.render(app.getState());
assert(
  JSON.stringify(app.getState().document.light) === JSON.stringify(LIGHT_PRESETS.back),
  "back applies the registry preset",
);

intensity.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
for (const value of ["1.15", "1.20", "1.25", "1.30", "1.35", "1.40", "1.45", "1.50", "1.55", "1.60"]) {
  intensity.value = value;
  intensity.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
  await flush();
}
intensity.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
panel.render(app.getState());
assert(Math.abs(app.getState().document.light.intensity - 1.6) < 0.001, "ten previews commit once");
assert(app.getState().document.light.preset === "custom", "a slider move becomes custom");
assert(status.textContent === "Personnalisé", "custom lighting is named");
assert(
  [soft, side, back].every((control) => control.getAttribute("aria-checked") !== "true"),
  "custom checks no preset",
);
assert(!restore.disabled, "restore is available once lighting is custom");
assert(
  letters(app) === beforeLetters && camera(app) === beforeCamera,
  "dragging light leaves letters and camera untouched",
);

restore.click();
await flush();
panel.render(app.getState());
assert(
  JSON.stringify(app.getState().document.light) === JSON.stringify(LIGHT_PRESETS.back),
  "restore reapplies only the last named lighting",
);
assert(letters(app) === beforeLetters, "restoring light keeps the letters");

intensity.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
intensity.value = "1.8";
intensity.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
intensity.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
const afterDrag = app.getState().document.light.intensity;
await app.dispatch({ type: "undo" });
panel.render(app.getState());
assert(Math.abs(app.getState().document.light.intensity - afterDrag) > 0.001, "one undo restores the lighting gesture");
assert(app.getState().document.light.preset === "back", "undo returns to the last named preset");
assert(letters(app) === beforeLetters, "undo of lighting keeps the letters");

floor.value = "ceramic";
floor.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
panel.render(app.getState());
assert(app.getState().document.floor === "ceramic", "the floor follows setFloor");
assert(
  JSON.stringify(app.getState().document.light) === JSON.stringify(LIGHT_PRESETS.back),
  "changing the floor leaves the light",
);
assert(letters(app) === beforeLetters, "the floor leaves letters identical");
await app.dispatch({ type: "undo" });
panel.render(app.getState());
assert(app.getState().document.floor === "salon", "undo restores the salon after a floor change");

await app.dispatch({ type: "setLight", value: { azimuth: 12, elevation: 33, intensity: 2.25 } });
panel.render(app.getState());
assert(
  azimuth.value === "12" && elevation.value === "33" && Math.abs(Number(intensity.value) - 2.25) < 0.001,
  "the panel follows a scene lighting change",
);
assert(status.textContent === "Personnalisé", "an external edit is custom");

const beforeCancel = app.getState().document.light.azimuth;
azimuth.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
azimuth.value = "90";
azimuth.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
azimuth.dispatchEvent(new MiniEvent("pointercancel", { bubbles: true }) as unknown as PointerEvent);
await flush();
panel.render(app.getState());
assert(
  Math.abs(app.getState().document.light.azimuth - beforeCancel) < 0.001,
  "pointercancel restores the lighting checkpoint",
);

elevation.focus();
elevation.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "ArrowRight" }) as unknown as KeyboardEvent);
await flush();
elevation.value = "40";
elevation.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
elevation.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
assert(Math.abs(app.getState().document.light.elevation - 40) < 0.001, "keyboard editing commits once");

soft.click();
await flush();
panel.render(app.getState());
assert(
  JSON.stringify(app.getState().document.light) === JSON.stringify(LIGHT_PRESETS.soft),
  "Studio bleu restores the registry values",
);

adapter.rejectNextApply("refus de lumière");
intensity.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
intensity.value = "0.05";
intensity.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
panel.render(app.getState());
assert(app.getState().document.light.intensity !== 0.05, "a refusal keeps the accepted lighting");
panel.cancelActive();
await flush();

app.reportSimulation({ status: "busy" });
panel.render(app.getState());
assert(
  soft.disabled && side.disabled && restore.disabled && azimuth.disabled && floor.disabled,
  "busy disables lighting controls",
);
app.reportSimulation({ status: "ready" });
panel.render(app.getState());

assert(panel.cancelActive() === false, "cancelActive is quiet when idle");
panel.dispose();

class GatedRuntime extends MockJellyRuntime {
  hold: Promise<void> | null = null;
  private releaseHold: (() => void) | null = null;
  gate(): void {
    this.hold = new Promise((resolve) => {
      this.releaseHold = resolve;
    });
  }
  release(): void {
    this.releaseHold?.();
    this.hold = null;
    this.releaseHold = null;
  }
  override applyDocument(...args: Parameters<MockJellyRuntime["applyDocument"]>) {
    const result = super.applyDocument(...args);
    if (!this.hold) return result;
    return this.hold.then(() => result);
  }
}

let sliderError = "";
const gatedDocument = createDefaultDocument();
const gatedAdapter = new GatedRuntime(gatedDocument);
const gatedApp = createJellyApp(gatedAdapter, gatedDocument);
const gatedPanel = mountLightPanel(gatedApp, {
  run: (command) => gatedApp.dispatch(command),
  onError: (error) => {
    sliderError = error instanceof Error ? error.message : String(error);
  },
});
document.body.append(gatedPanel.element);
gatedPanel.render(gatedApp.getState());
const gatedIntensity = gatedPanel.element.querySelector('[data-testid="slider-intensity"]') as HTMLInputElement;
gatedAdapter.gate();
const cameraHold = gatedApp.dispatch({ type: "setCamera", position: [0.2, 0.2, 0.3], target: [0, 0.04, 0] });
gatedIntensity.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
assert(
  sliderError !== TRANSACTION_BUSY_MESSAGE,
  "a pending camera does not surface the transaction busy message on a light slider",
);
assert(
  gatedApp.getState().presentation.transaction === null,
  "light slider waits instead of opening while the camera is held",
);
gatedAdapter.release();
await cameraHold;
await flush(40);
assert(gatedApp.getState().presentation.transaction, "light slider opens after the camera command");
gatedIntensity.dispatchEvent(new MiniEvent("pointercancel", { bubbles: true }) as unknown as PointerEvent);
await flush();
assert(gatedApp.getState().presentation.transaction === null, "cancelled light slider leaves no orphan transaction");
gatedPanel.dispose();
console.log(`verify-ui-light: ${assertions} assertions passed`);
