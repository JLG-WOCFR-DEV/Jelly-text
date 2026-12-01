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
assert(
  hybridPanel.element.querySelector('[data-testid="engine-hybrid"]')?.getAttribute("aria-checked") === "true",
  "hybrid is the default engine",
);
assert(hybridLab.disabled, "Laboratoire is disabled when missing from availableEngines");
assert(hybridApply.disabled, "restart stays quiet until the engine actually changes");
assert(
  resolution.textContent === "Résolution observée : indisponible",
  "resolution stays unavailable without a diagnostic",
);
assert(
  [...hybridPanel.element.querySelectorAll(".control-hint")].some((node) => node.textContent?.includes("bulles")),
  "quality hint mentions eco dropping bubbles",
);

await hybridOnly.app.dispatch({ type: "setQuality", quality: "high" });
hybridPanel.render(hybridOnly.app.getState());
assert(
  resolution.textContent === "Résolution observée : indisponible",
  "a quality profile is not presented as the live resolution",
);
assert(
  !resolution.textContent.includes(String(QUALITY_PROFILES.high.maxPixels)),
  "profile pixel budgets are not invented as resolution",
);
hybridPanel.setObservedResolution("1280×720 · DPR 1");
assert(resolution.textContent === "Résolution observée : 1280×720 · DPR 1", "a provided diagnostic viewport is shown");
hybridPanel.setObservedResolution(null);
assert(
  resolution.textContent === "Résolution observée : indisponible",
  "clearing the diagnostic returns to unavailable",
);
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
applyEngine.focus();
applyEngine.click();
await flush();
panel.render(lab.getState());
assert(lab.getState().document.engine === "hybrid", "four objects are refused by the laboratory");
assert(scene(lab) === beforeLimit, "a refused laboratory switch leaves the scene intact");
assert(hybrid.getAttribute("aria-checked") === "true", "a refused draft returns to the engine still in use");
assert(laboratory.getAttribute("aria-checked") === "false", "Laboratoire is not left selected after a refusal");
assert(
  panel.element.querySelector('[data-testid="engine-error"]')?.textContent?.includes("3"),
  "the laboratory limit is explained",
);
assert(document.activeElement === hybrid, "focus returns to the engine still in use");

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
assert(
  hybrid.disabled &&
    laboratory.disabled &&
    applyEngine.disabled &&
    quality.disabled &&
    profile.disabled &&
    applyProfile.disabled,
  "busy disables engine controls",
);
lab.reportSimulation({ status: "ready" });
panel.render(lab.getState());
assert(!pause.disabled, "pause remains after the overload clears");

assert(panel.cancelDraft() === false, "cancelDraft is quiet when idle");

const advanced = panel.element.querySelector('[data-testid="engine-advanced"]') as HTMLDetailsElement;
const summary = panel.element.querySelector('[data-testid="engine-advanced-summary"]') as HTMLElement;
const advancedBody = panel.element.querySelector('[data-testid="engine-advanced-body"]') as HTMLElement;
const heading = panel.element.querySelector("h3");
assert(heading?.textContent === "Qualité du rendu", "quality is the visible heading");
assert(qualityHintPrecedesAdvanced(panel.element), "quality controls come before the advanced disclosure");
if (advanced.open)
  summary.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Enter" }) as unknown as KeyboardEvent);
assert(advancedBody.hidden && advancedBody.inert, "a folded advanced section leaves its controls out of tab order");
assert(
  (panel.element.querySelector('[data-testid="engine-restart-warning"]') as HTMLElement).textContent?.includes(
    "composition initiale",
  ),
  "the restart effect is stated before it can be applied",
);
assert(
  (panel.element.querySelector('[data-testid="lab-profile-warning"]') as HTMLElement).textContent?.includes("30 fps"),
  "unqualified profiles stay described as such",
);
const acceptedEngine = lab.getState().document.engine;
summary.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Enter" }) as unknown as KeyboardEvent);
assert(advanced.open === true && !advancedBody.hidden && !advancedBody.inert, "Enter opens the advanced section");
assert(lab.getState().document.engine === acceptedEngine, "opening the section does not apply a command");
summary.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Enter" }) as unknown as KeyboardEvent);
assert(advanced.open !== true && advancedBody.hidden && advancedBody.inert, "Enter folds the section again");
assert(laboratory.getAttribute("aria-checked") === "true", "the accepted engine survives folding");
assert(lab.getState().document.engine === acceptedEngine, "folding does not change the accepted engine");

const refused = mountEnginePanel(lab, {
  run: async (command) =>
    command.type === "setQuality"
      ? { ok: false, code: "unavailable", message: "Qualité refusée." }
      : lab.dispatch(command),
});
document.body.append(refused.element);
const refusedQuality = refused.element.querySelector('[data-testid="quality"]') as HTMLSelectElement;
const refusedStatus = refused.element.querySelector('[data-testid="quality-status"]') as HTMLElement;
refusedQuality.value = "high";
refusedQuality.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
await flush();
assert(refusedQuality.value === lab.getState().document.quality, "a refused quality returns to the accepted value");
assert(
  !refusedStatus.hidden && refusedStatus.textContent === "Qualité refusée.",
  "the refusal stays next to the quality control",
);
refused.dispose();

panel.dispose();
console.log(`verify-ui-engine: ${assertions} assertions passed`);

function qualityHintPrecedesAdvanced(root: HTMLElement): boolean {
  const nodes = [...root.querySelectorAll("[data-testid]")];
  const qualityAt = nodes.findIndex((node) => (node as HTMLElement).dataset.testid === "quality");
  const advancedAt = nodes.findIndex((node) => (node as HTMLElement).dataset.testid === "engine-advanced");
  return qualityAt >= 0 && advancedAt > qualityAt;
}
