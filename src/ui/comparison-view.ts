export interface ComparisonRow {
  engine: string;
  repetition: number | null;
  status: string;
  frameMedianMs: number | null;
  frameP95Ms: number | null;
  gpuMedianMs: number | null;
  allocatedBytes: number | null;
  particles: number | null;
  error: string | null;
  capture: { dataURL: string; atMs: number | null; targetMs: number | null } | null;
}
export interface ComparisonView {
  title: string;
  sceneName: string;
  protocol: string;
  incomplete: boolean;
  issues: string[];
  rows: ComparisonRow[];
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const finite = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);

/** Preserve per-run observations. Do not average medians or infer a winning engine. */
export function comparisonView(input: unknown): ComparisonView | null {
  const report = record(input);
  if (report.version !== 1 || !Array.isArray(report.runs) || !report.protocol) return null;
  const protocol = record(report.protocol);
  const viewport = record(protocol.viewport);
  const quality = record(protocol.quality);
  const repetitions = finite(protocol.repetitions);
  const expectedRuns = Array.isArray(protocol.order)
    ? protocol.order.length
    : repetitions === null
      ? null
      : repetitions * 2;
  const issues: string[] = [];
  if (report.status === "cancelled") issues.push("La comparaison a été annulée.");
  else if (report.status === "error") issues.push("La comparaison a rencontré une erreur.");
  else if (report.status !== "complete") issues.push("Le statut du rapport n’est pas reconnu.");
  if (text(report.error)) issues.push(text(report.error)!);
  if (expectedRuns === null) issues.push("Le nombre de passages attendu est indisponible.");
  else if (report.runs.length !== expectedRuns)
    issues.push(`${report.runs.length} passage(s) reçu(s) sur ${expectedRuns} attendu(s).`);
  if (
    !repetitions ||
    finite(viewport.width) === null ||
    finite(viewport.height) === null ||
    finite(viewport.dpr) === null ||
    finite(protocol.warmupMs) === null ||
    !finite(protocol.measurementMs)
  )
    issues.push("Le protocole de mesure est incomplet.");
  if (protocol.adaptiveQuality !== false) issues.push("La désactivation de la qualité adaptative n’est pas confirmée.");
  if (
    Array.isArray(protocol.order) &&
    report.runs.some((run, index) => record(run).mode !== (protocol.order as unknown[])[index])
  )
    issues.push("L’ordre des passages ne correspond pas au protocole annoncé.");
  const rows = report.runs.map((raw): ComparisonRow => {
    const run = record(raw);
    const metrics = record(run.metrics);
    const frame = record(metrics.frame);
    const gpu = record(metrics.gpuFrame);
    const capture = record(run.capture);
    const validCapture = typeof capture.dataURL === "string" && /^data:image\/png(?:;base64)?,/.test(capture.dataURL);
    return {
      engine: run.mode === "hybrid" ? "Hybride" : run.mode === "volumetric" ? "Volumétrique" : "Moteur inconnu",
      repetition: finite(run.repetition),
      status:
        run.status === "complete"
          ? "Terminé"
          : run.status === "cancelled"
            ? "Annulé"
            : run.status === "error"
              ? "Erreur"
              : "Inconnu",
      frameMedianMs: finite(frame.medianMs),
      frameP95Ms: finite(frame.p95Ms),
      gpuMedianMs: finite(gpu.medianMs),
      allocatedBytes: finite(metrics.peakAllocatedBufferBytes),
      particles: finite(metrics.peakParticles),
      error: text(run.error),
      capture: validCapture
        ? { dataURL: capture.dataURL as string, atMs: finite(capture.atMs), targetMs: finite(capture.targetMs) }
        : null,
    };
  });
  const unfinished = rows.filter((row) => row.status !== "Terminé").length;
  if (unfinished) issues.push(`${unfinished} passage(s) non terminé(s).`);
  if (!rows.some((row) => row.engine === "Hybride") || !rows.some((row) => row.engine === "Volumétrique"))
    issues.push("Les résultats des deux moteurs ne sont pas tous présents.");
  const missingCaptures = rows.filter((row) => !row.capture).length;
  if (missingCaptures)
    issues.push(`${missingCaptures} capture(s) indisponible(s) ; la comparaison visuelle est incomplète.`);
  const missingFrames = rows.filter((row) => row.frameMedianMs === null || row.frameP95Ms === null).length;
  if (missingFrames) issues.push(`${missingFrames} passage(s) sans mesure complète du temps par image.`);
  const dimensions =
    finite(viewport.width) !== null && finite(viewport.height) !== null
      ? `${viewport.width} × ${viewport.height}`
      : "viewport indisponible";
  const dpr = finite(viewport.dpr) ?? "indisponible";
  const warmup = finite(protocol.warmupMs);
  const measurement = finite(protocol.measurementMs);
  const protocolText = `${dimensions} · DPR ${dpr} · préparation ${warmup === null ? "indisponible" : `${warmup / 1000} s`} · mesure ${measurement === null ? "indisponible" : `${measurement / 1000} s`} · ${repetitions ?? "?"} répétition(s). Budget pixels : ${finite(quality.pixelBudget) ?? "indisponible"} ; caustiques : ${finite(quality.causticSize) ?? "indisponible"} px. Qualité adaptative : ${protocol.adaptiveQuality === false ? "désactivée" : "non confirmée"}.`;
  return {
    title: issues.length ? "Comparaison incomplète" : "Comparaison terminée",
    sceneName: text(record(report.scene).name) ?? "Composition de référence",
    protocol: protocolText,
    incomplete: issues.length > 0,
    issues,
    rows,
  };
}

export function milliseconds(value: number | null): string {
  return value === null
    ? "Indisponible"
    : `${value.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} ms`;
}
export function allocatedMemory(value: number | null): string {
  return value === null
    ? "Indisponible"
    : `${(value / 1_048_576).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mio`;
}
