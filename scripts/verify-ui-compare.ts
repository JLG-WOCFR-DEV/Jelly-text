import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createDefaultDocument,
  createJellyApp,
  createMockApp,
  MockJellyRuntime,
  type CommandResult,
  type EngineCapabilities,
  type EngineMode,
} from "../src/app/index.ts";
import { mountComparisonPanel } from "../src/ui/comparison-panel.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

function spoken(root: HTMLElement): string {
  return [...root.querySelectorAll("h3, p, th, td, li, figcaption, button, summary, span")]
    .map((node) => node.textContent ?? "")
    .join(" ");
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==";
const metrics = {
  frame: { medianMs: 16.7, p95Ms: 20 },
  gpuFrame: { medianMs: null },
  peakAllocatedBufferBytes: 2_097_152,
  peakParticles: 32000,
};
const run = (mode: string, extra: Record<string, unknown> = {}) => ({
  mode,
  repetition: 1,
  status: "complete",
  metrics,
  capture: { mimeType: "image/png", dataURL: png, atMs: 30005, targetMs: 30000 },
  ...extra,
});
const completeReport = {
  version: 1,
  status: "complete",
  scene: { name: "OO · contact" },
  protocol: {
    viewport: { width: 1280, height: 720, dpr: 1 },
    quality: { pixelBudget: 2_000_000, causticSize: 512 },
    warmupMs: 5000,
    measurementMs: 30000,
    repetitions: 1,
    adaptiveQuality: false,
    order: ["hybrid", "volumetric"],
  },
  runs: [run("hybrid"), run("volumetric")],
};

class CompareRuntime extends MockJellyRuntime {
  pending: ((result: CommandResult) => void) | null = null;
  lastScenario: string | null = null;
  constructor(document = createDefaultDocument(), engines: readonly EngineMode[] = ["hybrid", "volumetric"]) {
    super(document, engines);
  }
  override getCapabilities(engine: EngineMode): EngineCapabilities {
    const capabilities = super.getCapabilities(engine);
    return { ...capabilities, commands: [...capabilities.commands, "compare", "cancelOperation"] };
  }
  override perform(command: Parameters<MockJellyRuntime["perform"]>[0]): CommandResult | Promise<CommandResult> {
    if (command.type === "compare") {
      this.lastScenario = command.scenario;
      return new Promise((resolve) => {
        this.pending = resolve;
      });
    }
    if (command.type === "cancelOperation") {
      this.pending?.({ ok: true, data: { cancelled: true } });
      this.pending = null;
      return { ok: true };
    }
    return super.perform(command);
  }
  finish(data: unknown): void {
    this.pending?.({ ok: true, data });
    this.pending = null;
  }
}

const unavailable = createMockApp();
const blocked = mountComparisonPanel(unavailable.app, {
  run: (command) => unavailable.app.dispatch(command),
  exportResult() {},
});
document.body.append(blocked.element);
blocked.render(unavailable.app.getState());
assert(
  blocked.element.querySelector('[data-testid="comparison-status"]')?.textContent === "Prêt",
  "idle comparison is ready",
);
assert(
  (blocked.element.querySelector('[data-testid="start-compare"]') as HTMLButtonElement).disabled,
  "compare stays off when the runtime does not advertise it",
);
blocked.dispose();

const documentScene = createDefaultDocument();
const adapter = new CompareRuntime(documentScene);
const app = createJellyApp(adapter, documentScene);
const exported: string[] = [];
const panel = mountComparisonPanel(app, {
  run: (command) => app.dispatch(command),
  exportResult(_result, filename) {
    exported.push(filename);
  },
});
document.body.append(panel.element);
panel.render(app.getState());

const status = panel.element.querySelector('[data-testid="comparison-status"]') as HTMLElement;
const start = panel.element.querySelector('[data-testid="start-compare"]') as HTMLButtonElement;
const cancel = panel.element.querySelector('[data-testid="cancel-compare"]') as HTMLButtonElement;
const scenario = panel.element.querySelector('[data-testid="comparison-scenario"]') as HTMLSelectElement;
const lock = panel.element.querySelector('[data-testid="comparison-lock"]') as HTMLElement;
const count = panel.element.querySelector('[data-testid="comparison-count"]') as HTMLElement;
assert(!start.disabled, "compare is offered when the runtime advertises it");
assert(cancel.disabled, "cancel stays quiet until a comparison starts");
assert(scenario.value === "stretch", "stretch is the default scenario");
assert(spoken(panel.element).includes("Aucun gagnant"), "no automatic winner is claimed");
assert(!spoken(panel.element).includes("FPS"), "the panel does not invent a frame rate");

scenario.value = "fall";
scenario.dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
assert(
  panel.element.querySelector('[data-testid="comparison-scenario-hint"]')?.textContent?.includes("chute"),
  "the chosen scenario keeps its description",
);

start.click();
await flush();
panel.render(app.getState());
assert(app.getState().presentation.operation === "compare", "compare is the active operation");
assert(start.disabled && scenario.disabled, "scene controls lock while measuring");
assert(!cancel.disabled, "cancel remains usable during the measurement");
assert(lock.hidden === false, "the freeze is explained");
panel.noteProgress("Hybride · preparing · 1/2 · 0 %");
assert(status.textContent === "Préparation A", "first engine preparation is named A");
panel.noteProgress("Hybride · measuring · 1/2 · 40 %");
assert(status.textContent === "Mesure A", "first engine measurement is named A");
panel.noteProgress("Volumétrique · preparing · 2/2 · 0 %");
assert(status.textContent === "Préparation B", "second engine preparation is named B");
panel.noteProgress("Volumétrique · measuring · 2/2 · 55 %");
assert(status.textContent === "Mesure B", "second engine measurement is named B");
assert(adapter.lastScenario === "fall", "compare receives the chosen scenario");

cancel.click();
await flush();
panel.render(app.getState());
assert(status.textContent === "Annulé", "cancellation is explicit");
assert(
  spoken(panel.element.querySelector('[data-testid="comparison-result"]') as HTMLElement).includes("n’a pas attendu"),
  "cancel does not wait for the measurement to finish",
);

start.click();
await flush();
adapter.finish(completeReport);
await flush();
assert(status.textContent === "Résultats", "a complete report reaches results without waiting for another render");
const result = panel.element.querySelector('[data-testid="comparison-result"]') as HTMLElement;
assert(spoken(result).includes("16,7") || spoken(result).includes("16.7"), "median stays per run");
assert(spoken(result).includes("Indisponible"), "missing GPU time stays unavailable");
assert(result.querySelectorAll("img").length === 2, "side by side captures come from the report");
assert(spoken(result).includes("sans classement"), "averages are not ranked");

const missingCapture = { ...completeReport, runs: [{ ...run("hybrid"), capture: null }, run("volumetric")] };
start.click();
await flush();
adapter.finish(missingCapture);
await flush();
assert(
  spoken(panel.element.querySelector('[data-testid="comparison-result"]') as HTMLElement).includes(
    "Capture indisponible",
  ),
  "a missing capture stays incomplete",
);

start.click();
await flush();
adapter.finish({ hello: true });
await flush();
assert(
  spoken(panel.element.querySelector('[data-testid="comparison-result"]') as HTMLElement).includes(
    "Rapport incompatible",
  ),
  "an unknown payload is not invented",
);

await app.dispatch({ type: "addText", text: "ABC" });
panel.render(app.getState());
assert(app.getState().document.objects.length === 4, "four objects remain in the scene");
assert(count.textContent?.includes("4 objets"), "the panel names the limit without truncating");
assert(start.disabled, "a scene above the limit cannot start a comparison");

panel.dispose();
console.log(`verify-ui-compare: ${assertions} assertions passed`);
