import type { AppState } from "../app/types.ts";
import type { QualityMode } from "../services/quality.ts";
import {
  MOBILE_PROTOCOL,
  serializeMobileMeasurements,
  type MobileMeasurementProgress,
  type MobileMeasurementReport,
  type MobileStageResult,
} from "../services/mobile-measurements.ts";
import { createButton, el, labeled, section, select } from "./controls.ts";

export type MobileMeasurementsOptions = {
  run?: (
    quality: QualityMode,
    progress: (state: MobileMeasurementProgress) => void,
    signal: AbortSignal,
  ) => Promise<MobileMeasurementReport>;
  download: (blob: Blob, filename: string) => void;
};
const qualityName = (quality: string) =>
  ({ auto: "Auto", eco: "Éco", balanced: "Équilibré", high: "Élevé" })[quality] ?? quality;

export function mountMobileMeasurements(options: MobileMeasurementsOptions) {
  const element = el("div", "panel-content mobile-measurements");
  const intro = section(
    "Mesurer sur cet appareil",
    "1, 4 puis 8 personnages dans le bassin en Houle. Chaque étape chauffe 2 s, puis mesure 60 s. Environ 3 min 6 s au total.",
  );
  const description = intro.querySelector("p")!;
  intro.append(
    el(
      "p",
      "control-hint",
      "Les réglages se ferment pendant la mesure pour libérer le canevas. Garde cet onglet visible, sans toucher à la scène. Le bouton Annuler l’opération reste disponible. Ta composition et les résultats reviennent à la fin. Le JSON reste local ; rien n’est envoyé.",
    ),
  );
  const mode = select(["balanced", "eco", "auto", "high"].map((value) => ({ value, label: qualityName(value) })));
  mode.value = "balanced";
  mode.dataset.testid = "measurement-quality";
  intro.append(labeled("Qualité à mesurer", mode, "Si le p95 dépasse 33,3 ms, refais le banc en Éco."));
  const status = el("p", "control-hint", "Prêt · 3 étapes de 60 s.");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.dataset.testid = "measurement-status";
  const meter = el("progress");
  meter.max = 3;
  meter.value = 0;
  meter.setAttribute("aria-label", "Étapes de mesure terminées");
  const adapter = el("p", "control-hint", "Adaptateur WebGPU : relevé au lancement.");
  adapter.dataset.testid = "measurement-adapter";
  const viewport = el("p", "control-hint");
  viewport.dataset.testid = "measurement-viewport";
  const table = el("table", "measurement-table");
  table.append(el("caption", undefined, "Temps par image en millisecondes"));
  const head = el("thead"),
    headRow = el("tr");
  for (const title of ["Pers.", "Médiane", "p95", "Qualité"]) {
    const th = el("th", undefined, title);
    th.scope = "col";
    headRow.append(th);
  }
  head.append(headRow);
  const body = el("tbody"),
    rows = new Map<number, HTMLTableRowElement>();
  for (const count of MOBILE_PROTOCOL.counts) {
    const row = el("tr");
    const th = el("th", undefined, String(count));
    th.scope = "row";
    row.append(th, el("td", undefined, "—"), el("td", undefined, "—"), el("td", undefined, "—"));
    rows.set(count, row);
    body.append(row);
  }
  table.append(head, body);
  let controller: AbortController | null = null,
    report: MobileMeasurementReport | null = null,
    disposed = false,
    blocked = false;
  const paintRow = (result: MobileStageResult) => {
    const row = rows.get(result.count)!;
    row.children[1]!.textContent = result.frame.medianMs?.toFixed(1) ?? "—";
    row.children[2]!.textContent = result.frame.p95Ms?.toFixed(1) ?? "—";
    row.children[3]!.textContent = [
      ...new Set(result.qualityChanges.map((q) => qualityName(q.quality.effective))),
    ].join(" → ");
  };
  const progress = (state: MobileMeasurementProgress) => {
    if (disposed) return;
    const index = MOBILE_PROTOCOL.counts.indexOf(state.count as 1 | 4 | 8);
    meter.value = index + (state.phase === "warmup" ? 0 : Math.min(1, state.elapsedMs / state.durationMs));
    const phase = state.phase === "warmup" ? "Préparation" : state.phase === "complete" ? "Terminé" : "Mesure";
    status.textContent = `${phase} · ${state.count} personnage${state.count > 1 ? "s" : ""} · ${Math.min(60, Math.floor(state.elapsedMs / 1000))} / ${state.durationMs / 1000} s · ${qualityName(state.quality.effective)}`;
    const info = state.environment.adapter;
    adapter.textContent = `Adaptateur WebGPU : ${info ? Object.values(info).filter(Boolean).join(" · ") || "non communiqué" : "non communiqué"}`;
    const view = state.environment.viewport;
    viewport.textContent = `Canevas ${view.width} × ${view.height} · DPR ${view.dpr}`;
    if (state.result) paintRow(state.result);
  };
  const update = () => {
    start.disabled = !!controller || blocked || !options.run;
    mode.disabled = !!controller || blocked;
    cancel.disabled = !controller;
    download.disabled = !!controller || !report;
  };
  const start = createButton("Lancer les 3 mesures", async () => {
    if (controller || blocked || !options.run) return;
    const current = new AbortController();
    controller = current;
    report = null;
    meter.value = 0;
    for (const row of rows.values()) for (let i = 1; i < 4; i++) row.children[i]!.textContent = "—";
    update();
    try {
      const result = await options.run(mode.value as QualityMode, progress, current.signal);
      if (!disposed) {
        report = result;
        status.textContent = "Mesures terminées · composition restaurée. Exporte le JSON pour conserver les résultats.";
        meter.value = 3;
      }
    } catch (error) {
      if (!disposed)
        status.textContent =
          current.signal.aborted || (error instanceof DOMException && error.name === "AbortError")
            ? "Mesure interrompue · composition restaurée. Relance le banc pour un rapport complet."
            : `Mesure impossible : ${error instanceof Error ? error.message : String(error)}`;
    } finally {
      controller = null;
      if (!disposed) update();
    }
  });
  start.dataset.testid = "measurement-start";
  const cancel = createButton("Arrêter la mesure", () => {
    controller?.abort();
  });
  cancel.dataset.testid = "measurement-cancel";
  const download = createButton("Exporter le JSON", () => {
    if (report)
      options.download(
        new Blob([serializeMobileMeasurements(report)], { type: "application/json" }),
        "jelly-mobile-mesures.json",
      );
  });
  download.dataset.testid = "measurement-export";
  const actions = el("div", "control-actions");
  actions.append(start, cancel, download);
  intro.append(actions, status, meter, adapter, viewport, table);
  element.append(intro);
  update();
  return {
    element,
    render: (state: Readonly<AppState>) => {
      description.textContent = `1, 4 puis 8 personnages ${state.document.floor === "town" ? "dans la mini-ville, à l’heure de ta composition" : "dans le bassin en Houle"}. Chaque étape chauffe 2 s, puis mesure 60 s. Environ 3 min 6 s au total.`;
      blocked = state.simulation.status === "busy" || !!state.presentation.transaction;
      update();
    },
    dispose: () => {
      disposed = true;
      controller?.abort();
    },
  };
}
