import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createDefaultDocument,
  createJellyApp,
  createMockApp,
  MockJellyRuntime,
  QUALITY_PROFILES,
} from "../src/app/index.ts";
import { mountEnginePanel } from "../src/ui/engine-panel.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

function scene(app: ReturnType<typeof createJellyApp>): string {
  return JSON.stringify({
    engine: app.getState().document.engine,
    objects: app.getState().document.objects,
    quality: app.getState().document.quality,
    parameters: app.getState().document.defaults.parameters,
  });
}

const hybridOnly = createMockApp();
const hybridPanel = mountEnginePanel(hybridOnly.app, { run: (command) => hybridOnly.app.dispatch(command) });
document.body.append(hybridPanel.element);
hybridPanel.render(hybridOnly.app.getState());

const hybridLab = hybridPanel.element.querySelector('[data-testid="engine-volumetric"]') as HTMLButtonElement;
const hybridApply = hybridPanel.element.querySelector('[data-testid="apply-engine"]') as HTMLButtonElement;
const resolution = hybridPanel.element.querySelector('[data-testid="engine-resolution"]') as HTMLElement;
assert(hybridPanel.element.querySelector('[data-testid="engine-hybrid"]')?.getAttribute("aria-checked") === "true", "hybrid is the default engine");
assert(hybridLab.disabled, "Laboratoire is disabled when missing from availableEngines");
assert(hybridApply.disabled, "restart stays quiet until the engine actually changes");
assert(resolution.textContent === "Résolution observée : indisponible", "resolution stays unavailable without a diagnostic");
assert([...hybridPanel.element.querySelectorAll(".control-hint")].some((node) => node.textContent?.includes("bulles")), "quality hint mentions eco dropping bubbles");

await hybridOnly.app.dispatch({ type: "setQuality", quality: "high" });
hybridPanel.render(hybridOnly.app.getState());
assert(resolution.textContent === "Résolution observée : indisponible", "a quality profile is not presented as the live resolution");
assert(!resolution.textContent.includes(String(QUALITY_PROFILES.high.maxPixels)), "profile pixel budgets are not invented as resolution");
hybridPanel.setObservedResolution("1280×720 · DPR 1");
assert(resolution.textContent === "Résolution observée : 1280×720 · DPR 1", "a provided diagnostic viewport is shown");
hybridPanel.setObservedResolution(null);
assert(resolution.textContent === "Résolution observée : indisponible", "clearing the diagnostic returns to unavailable");
hybridPanel.dispose();

const labDocument = createDefaultDocument();
const labRuntime = new MockJellyRuntime(labDocument, ["hybrid", "volumetric"]);
const lab = createJellyApp(labRuntime, labDocument);
const panel = mountEnginePanel(lab, { run: (command) => lab.dispatch(command) });
document.body.append(panel.element);
await lab.dispatch({ type: "addText", text: "ABC" });
panel.render(lab.getState());

const hybrid = panel.element.querySelector('[data-testid="engine-hybrid"]') as HTMLButtonElement;
const laboratory = panel.element.querySelector('[data-testid="engine-volumetric"]') as HTMLButtonElement;
const applyEngine = panel.element.querySelector('[data-testid="apply-engine"]') as HTMLButtonElement;
const quality = panel.element.querySelector('[data-testid="quality"]') as HTMLSelectElement;
const profile = panel.element.querySelector('[data-testid="lab-profile"]') as HTMLSelectElement;
const applyProfile = panel.element.querySelector('[data-testid="apply-lab-profile"]') as HTMLButtonElement;
const pause = panel.element.querySelector('[data-testid="engine-pause"]') as HTMLButtonElement;
const count = panel.element.querySelector('[data-testid="engine-count"]') as HTMLElement;
assert(laboratory.textContent === "Laboratoire", "volumetric is named Laboratoire");
assert(!laboratory.disabled, "Laboratoire is offered when the runtime advertises it");
assert(count.textContent?.includes("4 objets"), "four objects are counted, not truncated");
assert(lab.getState().document.objects.length === 4, "the default blob plus three letters remain");

const beforeLimit = scene(lab);
laboratory.click();
await flush();
panel.render(lab.getState());
assert(laboratory.getAttribute("aria-checked") === "true", "Laboratoire can be drafted");
assert(!applyEngine.disabled, "an explicit restart is required to leave hybrid");
applyEngine.click();
await flush();
panel.render(lab.getState());
assert(lab.getState().document.engine === "hybrid", "four objects are refused by the laboratory");
assert(scene(lab) === beforeLimit, "a refused laboratory switch leaves the scene intact");

await lab.dispatch({ type: "deleteSelection" });
panel.render(lab.getState());
assert(lab.getState().document.objects.length === 3, "three objects remain after an explicit deletion");
laboratory.click();
await flush();
applyEngine.click();
await flush();
panel.render(lab.getState());
assert(lab.getState().document.engine === "volumetric", "three objects can restart into the laboratory");
assert(lab.getState().document.objects.length === 3, "the laboratory never truncates the scene");

const softness = lab.getState().document.defaults.parameters.softness;
quality.value = "eco";
quality.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
panel.render(lab.getState());
assert(lab.getState().document.quality === "eco", "quality follows setQuality");
quality.value = "auto";
quality.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
panel.render(lab.getState());
assert(lab.getState().document.quality === "auto", "Auto is a render quality");
assert(lab.getState().document.defaults.parameters.softness === softness, "Auto does not move material sliders");

profile.value = "extended";
profile.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
panel.render(lab.getState());
assert(lab.getState().document.labProfile === "light", "a profile draft waits for the explicit restart");
assert(!applyProfile.disabled, "Relancer applies the laboratory profile");
applyProfile.click();
await flush();
panel.render(lab.getState());
assert(lab.getState().document.labProfile === "extended", "the laboratory profile restarts when asked");

assert(pause.textContent === "Pause", "pause is named while running");
pause.click();
await flush();
panel.render(lab.getState());
assert(lab.getState().simulation.paused === true, "engine pause uses setPaused");
assert(pause.textContent === "Reprendre", "paused state is labeled Reprendre");

hybrid.click();
await flush();
panel.render(lab.getState());
assert(panel.cancelDraft() === true, "escape can drop an engine draft");
panel.render(lab.getState());
assert(laboratory.getAttribute("aria-checked") === "true", "cancelDraft restores the accepted engine");

lab.reportSimulation({ status: "busy" });
panel.render(lab.getState());
assert(hybrid.disabled && laboratory.disabled && applyEngine.disabled && quality.disabled && profile.disabled && applyProfile.disabled, "busy disables engine controls");
lab.reportSimulation({ status: "ready" });
panel.render(lab.getState());
assert(!pause.disabled, "pause remains after the overload clears");

assert(panel.cancelDraft() === false, "cancelDraft is quiet when idle");
panel.dispose();
console.log(`verify-ui-engine: ${assertions} assertions passed`);
