import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createMockApp,
  createJellyApp,
  createDefaultDocument,
  MockJellyRuntime,
  TRANSACTION_BUSY_MESSAGE,
} from "../src/app/index.ts";
import { mountMaterialPanel } from "../src/ui/material-panel.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const { app, adapter } = createMockApp();
const panel = mountMaterialPanel(app, {
  run: (command) => app.dispatch(command),
});
document.body.append(panel.element);
panel.render(app.getState());

const target = panel.element.querySelector('[data-testid="material-target"]') as HTMLElement;
const fusion = panel.element.querySelector('[data-testid="fusion-mode"]') as HTMLSelectElement;
const softness = panel.element.querySelector('[data-testid="slider-softness"]') as HTMLInputElement;
const adhesion = panel.element.querySelector('[data-testid="slider-adhesion"]') as HTMLInputElement;
const melt = panel.element.querySelector('[data-testid="slider-melt"]') as HTMLInputElement;
const preserve = panel.element.querySelector('[data-testid="slider-preserveLetters"]') as HTMLInputElement;
const size = panel.element.querySelector('[data-testid="slider-size"]') as HTMLInputElement;
const applySize = panel.element.querySelector('[data-testid="apply-size"]') as HTMLButtonElement;
const softnessValue = panel.element.querySelector('[data-testid="parameter-value-softness"]') as HTMLOutputElement;

assert(target.textContent === "Réglages des prochains objets", "without selection the target is the next objects");
assert(softness && adhesion && melt && preserve && size && applySize, "primary and advanced parameters are present");
assert(
  panel.element.querySelector("details.advanced-controls")?.contains(preserve),
  "preserve letters sits in the advanced group",
);

fusion.value = "off";
fusion.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
panel.render(app.getState());
assert(app.getState().document.fusionMode === "off", "fusion mode follows the public command");

await app.dispatch({ type: "addText", text: "AB" });
const ids = app
  .getState()
  .document.objects.filter((object) => object.char !== "blob")
  .map((object) => object.id);
await app.dispatch({ type: "select", ids });
panel.render(app.getState());
assert(target.textContent === "2 objets sélectionnés", "the panel names the current selection");

await app.dispatch({ type: "select", ids: [ids[0]!] });
await app.dispatch({ type: "setParameter", id: "softness", value: 0.2 });
await app.dispatch({ type: "select", ids });
panel.render(app.getState());
assert(softnessValue.value === "Plusieurs valeurs", "mixed selection stays mixed until the first edit");

softness.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
for (const value of ["0.31", "0.32", "0.33", "0.34", "0.35", "0.36", "0.37", "0.38", "0.39", "0.40"]) {
  softness.value = value;
  softness.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
  await flush();
}
softness.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
panel.render(app.getState());
assert(
  Math.abs(app.getState().document.objects.find((object) => object.id === ids[0])!.parameters.softness - 0.4) < 0.001,
  "ten previews commit once",
);
assert(app.getState().history.canUndo, "the gesture is a single history entry");
const afterDrag = app.getState().document.objects.find((object) => object.id === ids[0])!.parameters.softness;
await app.dispatch({ type: "undo" });
panel.render(app.getState());
assert(
  app.getState().document.objects.find((object) => object.id === ids[0])!.parameters.softness !== afterDrag,
  "one undo restores the gesture",
);

await app.dispatch({ type: "select", ids: [ids[0]!] });
panel.render(app.getState());
const beforeCancel = app.getState().document.objects.find((object) => object.id === ids[0]!)!.parameters.adhesion;
adhesion.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
adhesion.value = "0.11";
adhesion.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
adhesion.dispatchEvent(new MiniEvent("pointercancel", { bubbles: true }) as unknown as PointerEvent);
await flush();
panel.render(app.getState());
assert(
  Math.abs(
    app.getState().document.objects.find((object) => object.id === ids[0]!)!.parameters.adhesion - beforeCancel,
  ) < 0.001,
  "pointercancel restores the checkpoint",
);

adhesion.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
adhesion.value = "0.22";
adhesion.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
const escape = new MiniEvent("keydown", { bubbles: true, key: "Escape" });
adhesion.dispatchEvent(escape as unknown as KeyboardEvent);
await flush();
panel.render(app.getState());
assert(escape.defaultPrevented, "Escape is handled by the open slider");
assert(
  Math.abs(
    app.getState().document.objects.find((object) => object.id === ids[0]!)!.parameters.adhesion - beforeCancel,
  ) < 0.001,
  "Escape restores the checkpoint",
);
assert(Math.abs(Number(adhesion.value) - beforeCancel) < 0.001, "Escape restores the displayed slider value");

melt.focus();
melt.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "ArrowRight" }) as unknown as KeyboardEvent);
await flush();
melt.value = "0.42";
melt.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
melt.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
assert(
  Math.abs(app.getState().document.objects.find((object) => object.id === ids[0]!)!.parameters.melt - 0.42) < 0.001,
  "keyboard editing commits once",
);

size.value = "1.5";
applySize.click();
await flush();
assert(
  Math.abs(app.getState().document.objects.find((object) => object.id === ids[0]!)!.geometry.size - 1.5) < 0.001,
  "restart parameters require an explicit apply",
);

adapter.rejectNextApply("refus de souplesse");
softness.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
softness.value = "0.05";
softness.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
await flush();
panel.render(app.getState());
assert(
  app.getState().document.objects.find((object) => object.id === ids[0]!)!.parameters.softness !== 0.05,
  "a refusal keeps the accepted value",
);
panel.cancelActive();
await flush();

app.reportSimulation({ status: "busy" });
panel.render(app.getState());
assert(softness.disabled && fusion.disabled && applySize.disabled, "busy disables material controls");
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
const gatedPanel = mountMaterialPanel(gatedApp, {
  run: (command) => gatedApp.dispatch(command),
  onError: (error) => {
    sliderError = error instanceof Error ? error.message : String(error);
  },
});
document.body.append(gatedPanel.element);
gatedPanel.render(gatedApp.getState());
const gatedSoftness = gatedPanel.element.querySelector('[data-testid="slider-softness"]') as HTMLInputElement;
gatedAdapter.gate();
const cameraHold = gatedApp.dispatch({ type: "setCamera", position: [0.2, 0.2, 0.3], target: [0, 0.04, 0] });
gatedSoftness.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
await flush();
assert(
  sliderError !== TRANSACTION_BUSY_MESSAGE,
  "a pending camera does not surface the transaction busy message on a slider",
);
assert(
  gatedApp.getState().presentation.transaction === null,
  "slider waits instead of opening while the camera is held",
);
gatedAdapter.release();
await cameraHold;
await flush(40);
assert(gatedApp.getState().presentation.transaction, "slider opens after the camera command");
gatedSoftness.dispatchEvent(new MiniEvent("pointercancel", { bubbles: true }) as unknown as PointerEvent);
await flush();
assert(gatedApp.getState().presentation.transaction === null, "cancelled slider leaves no orphan transaction");
gatedPanel.dispose();
console.log(`UI material: ${assertions} assertions passed.`);
