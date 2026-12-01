import {
  COMPARISON_SCENARIOS,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type JellyApp,
} from "../app/index.ts";
import { allocatedMemory, comparisonView, milliseconds } from "./comparison-view.ts";
import { createButton, el, labeled, select } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type ComparisonPanelOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  exportResult: (result: CommandResult, filename: string) => void;
};

export type ComparisonPanelHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  noteProgress(text: string): void;
};

const OBJECT_LIMIT = 3;
const PROGRESS_LINE =
  /^(Hybride|Volumétrique) · (preparing|warming|measuring|capturing|disposing) · (\d+)\/(\d+) · (\d+) %$/;
const PHASE_LABEL: Record<string, string> = {
  preparing: "Préparation",
  warming: "Préparation",
  measuring: "Mesure",
  capturing: "Capture",
  disposing: "Libération",
};

type PhaseKind = "ready" | "prepare-a" | "measure-a" | "prepare-b" | "measure-b" | "results" | "cancelled" | "error";

function isCancelledData(data: unknown): boolean {
  return !!data && typeof data === "object" && (data as { cancelled?: unknown }).cancelled === true;
}

function parseProgress(
  text: string,
): { engine: string; phase: string; run: number; total: number; percent: number } | null {
  const match = PROGRESS_LINE.exec(text.trim());
  if (!match) return null;
  return {
    engine: match[1]!,
    phase: match[2]!,
    run: Number(match[3]),
    total: Number(match[4]),
    percent: Number(match[5]),
  };
}

function phaseKind(progress: ReturnType<typeof parseProgress>, comparing: boolean): PhaseKind | null {
  if (!progress || !comparing) return null;
  const prep = progress.phase === "preparing" || progress.phase === "warming";
  const measure = progress.phase === "measuring" || progress.phase === "capturing" || progress.phase === "disposing";
  if (progress.run <= 1 && prep) return "prepare-a";
  if (progress.run <= 1 && measure) return "measure-a";
  if (prep) return "prepare-b";
  if (measure) return "measure-b";
  return null;
}

function phaseTitle(kind: PhaseKind): string {
  switch (kind) {
    case "ready":
      return "Prêt";
    case "prepare-a":
      return "Préparation A";
    case "measure-a":
      return "Mesure A";
    case "prepare-b":
      return "Préparation B";
    case "measure-b":
      return "Mesure B";
    case "results":
      return "Résultats";
    case "cancelled":
      return "Annulé";
    case "error":
      return "Erreur";
  }
}

export function mountComparisonPanel(app: JellyApp, options: ComparisonPanelOptions): ComparisonPanelHandle {
  const { run, onError, extraBusy, exportResult } = options;
  const element = el("section", "comparison-panel");
  element.dataset.testid = "comparison-panel";
  element.append(el("h3", undefined, "Comparaison A/B"));

  const status = el("p", "control-hint");
  status.dataset.testid = "comparison-status";
  const lock = el("p", "control-hint");
  lock.dataset.testid = "comparison-lock";
  const count = el("p", "control-hint");
  count.dataset.testid = "comparison-count";
  const detail = el("p", "control-hint");
  detail.dataset.testid = "comparison-detail";

  const scenario = select(COMPARISON_SCENARIOS.map((item) => ({ value: item.id, label: item.label })));
  scenario.dataset.testid = "comparison-scenario";
  scenario.value = "stretch";
  const scenarioHint = el("p", "control-hint");
  scenarioHint.dataset.testid = "comparison-scenario-hint";
  const describeScenario = (): void => {
    const definition = COMPARISON_SCENARIOS.find((item) => item.id === scenario.value);
    scenarioHint.textContent = definition?.description ?? "";
  };
  scenario.addEventListener("change", describeScenario);
  describeScenario();

  const resultRoot = el("div", "comparison-result");
  resultRoot.dataset.testid = "comparison-result";
  resultRoot.hidden = true;

  let lastProgress: ReturnType<typeof parseProgress> = null;
  let outcome: "results" | "cancelled" | "error" | null = null;

  const paintStatus = (comparing: boolean): void => {
    const kind =
      outcome === "cancelled" || outcome === "error" || outcome === "results"
        ? outcome
        : (phaseKind(lastProgress, comparing) ?? (comparing ? "prepare-a" : "ready"));
    status.textContent = phaseTitle(kind);
    status.dataset.phase = kind;
    if (lastProgress && comparing) {
      const lane = lastProgress.run <= 1 ? "A" : "B";
      detail.textContent = `${lastProgress.engine} · ${PHASE_LABEL[lastProgress.phase] ?? lastProgress.phase} · ${lane} · ${lastProgress.run}/${lastProgress.total} · ${lastProgress.percent} %`;
    }
  };

  const showResult = (result: CommandResult): void => {
    resultRoot.hidden = false;
    resultRoot.replaceChildren();
    if (!result.ok) {
      outcome = "error";
      resultRoot.append(el("h3", undefined, "Comparaison non terminée"), el("p", "control-hint", result.message));
      paintStatus(false);
      return;
    }
    if (isCancelledData(result.data)) {
      outcome = "cancelled";
      resultRoot.append(
        el("h3", undefined, "Comparaison annulée"),
        el("p", "control-hint", "L’annulation n’a pas attendu la fin de la mesure."),
      );
      paintStatus(false);
      return;
    }
    const reportData = el("details", "comparison-raw-data");
    const reportJSON = el("pre", "diagnostic-report", JSON.stringify(result.data, null, 2) ?? "Aucune donnée reçue.");
    reportJSON.setAttribute("aria-label", "Rapport comparatif JSON");
    reportJSON.tabIndex = 0;
    reportData.append(el("summary", undefined, "Données du rapport"), reportJSON);
    const view = comparisonView(result.data);
    if (!view) {
      outcome = "error";
      resultRoot.append(
        el("h3", undefined, "Rapport incompatible"),
        el(
          "p",
          "control-hint",
          "Le résultat reçu ne contient pas de comparaison lisible. Aucune mesure ou capture n’est déduite.",
        ),
        createButton("Exporter le résultat JSON", () => exportResult(result, "jelly-comparaison.json"), onError),
        reportData,
      );
      paintStatus(false);
      return;
    }
    outcome = view.incomplete && view.issues.some((issue) => issue.includes("annul")) ? "cancelled" : "results";
    paintStatus(false);
    resultRoot.append(
      el("h3", undefined, view.title),
      el("p", "control-hint", view.sceneName),
      el("p", "control-hint", view.protocol),
    );
    if (view.issues.length) {
      const issues = el("ul", "comparison-issues");
      for (const issue of view.issues) issues.append(el("li", undefined, issue));
      resultRoot.append(issues);
    }
    resultRoot.append(
      el(
        "p",
        "control-hint",
        "Temps présentés par passage, sans classement automatique. Les buffers alloués ne représentent pas la mémoire totale du GPU.",
      ),
    );
    const scroll = el("div", "comparison-table-scroll");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", "Mesures de chaque passage de comparaison");
    const table = el("table", "comparison-table");
    const header = el("thead");
    const headerRow = el("tr");
    for (const title of ["Passage", "État", "Image médiane", "Image p95", "GPU médian", "Buffers", "Particules"]) {
      const cell = el("th", undefined, title);
      cell.scope = "col";
      headerRow.append(cell);
    }
    header.append(headerRow);
    table.append(header);
    const body = el("tbody");
    const images = el("div", "comparison-images");
    for (const row of view.rows) {
      const label = `${row.engine} · ${row.repetition ?? "?"}`;
      const tr = el("tr");
      const name = el("th", undefined, label);
      name.scope = "row";
      tr.append(name);
      for (const value of [
        row.status,
        milliseconds(row.frameMedianMs),
        milliseconds(row.frameP95Ms),
        milliseconds(row.gpuMedianMs),
        allocatedMemory(row.allocatedBytes),
        row.particles === null ? "Indisponible" : row.particles.toLocaleString("fr-FR"),
      ])
        tr.append(el("td", undefined, value));
      body.append(tr);
      const figure = el("figure", "comparison-capture");
      figure.append(el("figcaption", undefined, label));
      if (row.capture) {
        const image = el("img");
        image.src = row.capture.dataURL;
        image.alt = `Capture réelle — ${label}`;
        image.loading = "lazy";
        figure.append(
          image,
          el(
            "p",
            "control-hint",
            `Capturée à ${milliseconds(row.capture.atMs)} ; cible ${milliseconds(row.capture.targetMs)}.`,
          ),
        );
      } else figure.append(el("p", "control-hint", "Capture indisponible."));
      if (row.error) figure.append(el("p", "control-hint", row.error));
      images.append(figure);
    }
    table.append(body);
    scroll.append(table);
    resultRoot.append(
      scroll,
      images,
      createButton("Exporter le rapport JSON", () => exportResult(result, "jelly-comparaison.json"), onError),
      reportData,
    );
  };

  const start = createButton(
    "Comparer les moteurs",
    async () => {
      outcome = null;
      lastProgress = null;
      resultRoot.hidden = true;
      resultRoot.replaceChildren();
      paintStatus(true);
      const result = await run({ type: "compare", scenario: scenario.value });
      showResult(result);
    },
    onError,
  );
  start.dataset.testid = "start-compare";

  const cancel = createButton("Annuler la comparaison", () => run({ type: "cancelOperation" }), onError);
  cancel.dataset.testid = "cancel-compare";

  element.append(status, lock, count, labeled("Scénario", scenario), scenarioHint, start, cancel, detail, resultRoot);

  return {
    element,
    dispose() {},
    render(state) {
      const capabilities: Readonly<EngineCapabilities> = app.getCapabilities();
      const busy = state.simulation.status === "busy" || extraBusy?.() === true;
      const comparing = state.presentation.operation === "compare" || (busy && lastProgress !== null);
      const compareOn = capabilities.commands.includes("compare") && !busy;
      const cancelOn = capabilities.commands.includes("cancelOperation") && (busy || extraBusy?.() === true);
      const objects = state.document.objects.length;
      count.textContent =
        objects > OBJECT_LIMIT
          ? `${objects} objets · la comparaison en accepte ${OBJECT_LIMIT}`
          : `${objects} objet${objects > 1 ? "s" : ""} · ${OBJECT_LIMIT} maximum`;
      lock.textContent = comparing
        ? "Scène, caméra, qualité et paramètres restent figés. Annuler est disponible tout de suite."
        : "";
      lock.hidden = !comparing;
      paintStatus(comparing);
      if (!(lastProgress && comparing)) {
        detail.textContent = capabilities.commands.includes("compare")
          ? "Les deux moteurs rejouent la même composition. Aucun gagnant n’est déduit d’une moyenne."
          : "La comparaison n’est pas disponible dans ce moteur.";
      }
      updateControlAvailability(scenario, compareOn);
      updateControlAvailability(start, compareOn && objects <= OBJECT_LIMIT);
      updateControlAvailability(cancel, cancelOn);
    },
    noteProgress(text) {
      const parsed = parseProgress(text);
      if (!parsed) return;
      lastProgress = parsed;
      paintStatus(true);
    },
  };
}
