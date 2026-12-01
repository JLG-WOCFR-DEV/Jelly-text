import { comparisonView, milliseconds, allocatedMemory } from "../src/ui/comparison-view.ts";
import { updateControlAvailability, UNAVAILABLE_HELP } from "../src/ui/control-state.ts";
import { animationExportResult } from "../src/ui/animation-result.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}

const button = { disabled: false, title: "" };
updateControlAvailability(button, false);
assert(button.disabled && button.title === UNAVAILABLE_HELP, "unavailable control explains its disabled state");
updateControlAvailability(button, true);
assert(!button.disabled && button.title === "", "reactivated control loses stale unavailable help");
updateControlAvailability(button, false);
button.title = "Lire depuis le début";
updateControlAvailability(button, true);
assert(button.title === "Lire depuis le début", "updated authored help survives reactivation");
const reset = { disabled: false, title: "Restaurer la scène initiale" };
updateControlAvailability(reset, false);
updateControlAvailability(reset, true);
assert(reset.title === "Restaurer la scène initiale", "authored reset help is preserved");

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==";
const metrics = {
  frame: { medianMs: 16.7, p95Ms: 20 },
  gpuFrame: { medianMs: null },
  peakAllocatedBufferBytes: 2_097_152,
  peakParticles: 32000,
};
const run = (mode: string) => ({
  mode,
  repetition: 1,
  status: "complete",
  metrics,
  capture: { mimeType: "image/png", dataURL: png, atMs: 30005, targetMs: 30000 },
});
const report = {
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
const complete = comparisonView(report)!;
assert(!complete.incomplete && complete.title === "Comparaison terminée", "complete report displays a complete result");
assert(
  complete.rows.length === 2 && complete.rows[0]!.engine === "Hybride" && complete.rows[1]!.engine === "Volumétrique",
  "results preserve engines and per-run identity",
);
assert(complete.rows[0]!.capture?.dataURL === png, "display uses actual supplied capture");
assert(
  complete.rows[0]!.frameMedianMs === 16.7 && complete.rows[0]!.frameP95Ms === 20,
  "median and p95 are not recomputed or mixed across engines",
);
assert(
  complete.rows[0]!.gpuMedianMs === null && milliseconds(null) === "Indisponible",
  "unavailable GPU time never becomes zero",
);
assert(
  allocatedMemory(2_097_152) === "2 Mio" && allocatedMemory(null) === "Indisponible",
  "allocated buffers retain their units and missing state",
);
assert(
  complete.protocol.includes("1280 × 720") &&
    complete.protocol.includes("DPR 1") &&
    complete.protocol.includes("30 s") &&
    complete.protocol.includes("512 px"),
  "exact protocol is shown with the result",
);
assert(
  comparisonView({ ...report, status: "cancelled", runs: [report.runs[0]] })!.incomplete,
  "cancelled partial report is explicit",
);
const noCapture = comparisonView({ ...report, runs: [{ ...run("hybrid"), capture: null }, run("volumetric")] })!;
assert(
  noCapture.incomplete && noCapture.issues.some((issue) => issue.includes("capture")),
  "missing screenshot makes visual comparison explicitly incomplete",
);
const unsafeCapture = comparisonView({
  ...report,
  runs: [{ ...run("hybrid"), capture: { dataURL: "https://example.com/pretend.png" } }, run("volumetric")],
})!;
assert(
  unsafeCapture.rows[0]!.capture === null && unsafeCapture.incomplete,
  "comparison never loads an unrelated remote image",
);
assert(
  comparisonView({ ...report, runs: [run("hybrid"), run("hybrid")] })!.incomplete,
  "two runs of one engine cannot masquerade as A/B",
);
assert(
  comparisonView({ ...report, runs: [{ ...run("hybrid"), status: "error", error: "GPU perdu" }, run("volumetric")] })!
    .rows[0]!.error === "GPU perdu",
  "per-run failure details are preserved",
);
assert(
  comparisonView({ ...report, protocol: { ...report.protocol, adaptiveQuality: true } })!.incomplete,
  "adaptive comparison is not presented as a confirmed fixed-quality protocol",
);
assert(comparisonView({ version: 3, runs: [] }) === null, "unknown result shape is not invented");
const archive = {
  blob: new Blob(["zip data from test service"], { type: "application/zip" }),
  filename: "jelly-animation.zip",
  manifest: {
    format: "jelly-png-sequence",
    version: 1,
    width: 1080,
    height: 720,
    fps: 30,
    durationMs: 1000,
    frameCount: 31,
    filenamePattern: "frame-000000.png",
    loop: false,
  },
};
const animation = animationExportResult(archive)!;
assert(
  animation.blob === archive.blob && animation.blob.size === archive.blob.size,
  "animation download and byte count use original service Blob",
);
assert(
  animation.frameCount === 31 &&
    animation.durationMs === 1000 &&
    animation.width === 1080 &&
    animation.height === 720 &&
    animation.fps === 30,
  "completion summary uses validated manifest fields",
);
assert(
  animationExportResult({ ...archive, manifest: { ...archive.manifest, version: 2 } }) === null,
  "unknown manifest version cannot claim success",
);
assert(
  animationExportResult({ ...archive, manifest: { ...archive.manifest, width: "1080" } }) === null,
  "manifest dimensions must be actual numeric values",
);
assert(
  animationExportResult({ ...archive, manifest: { ...archive.manifest, frameCount: 30 } }) === null,
  "inconsistent frame count cannot claim complete export",
);
assert(
  animationExportResult({ ...archive, manifest: { ...archive.manifest, durationMs: Number.NaN } }) === null,
  "non-finite simulated duration is rejected",
);
assert(
  animationExportResult({ ...archive, blob: new Blob([], { type: "application/zip" }) }) === null,
  "empty archive cannot claim success",
);
assert(
  animationExportResult({ ...archive, cancelled: true }) === null,
  "cancelled result cannot claim success even if it carries old data",
);
console.log(`UI state: ${assertions} assertions passed.`);
