import {
  measureMobile,
  mobileMeasurementScene,
  MOBILE_PROTOCOL,
  serializeMobileMeasurements,
  type MobileMeasurementPorts,
  type MobileMeasurementProgress,
} from "../src/services/mobile-measurements.ts";
import { validateScene } from "../src/app/scene.ts";
import { QUALITY_PROFILES } from "../src/services/quality.ts";
import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
import { mountMobileMeasurements } from "../src/ui/mobile-measurements.ts";
import { createMockApp } from "../src/app/index.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
assert(
  MOBILE_PROTOCOL.counts.join(",") === "1,4,8" &&
    MOBILE_PROTOCOL.measurementMs === 60000 &&
    MOBILE_PROTOCOL.warmupMs === 2000,
  "fixed order and measurement/warmup durations",
);
for (const count of MOBILE_PROTOCOL.counts) {
  const a = mobileMeasurementScene(count, "balanced"),
    b = mobileMeasurementScene(count, "balanced");
  assert(JSON.stringify(a) === JSON.stringify(b), "scene construction has no live time or random state");
  assert(
    validateScene(a).objects.length === count &&
      a.floor === "pool" &&
      a.waveMachine?.mode === "swell" &&
      a.objects.every((o) => o.mascot && o.companionId?.startsWith("measurement-character-")),
    "fixed character count, basin and waves, synthetic companion identities",
  );
}
for (const hour of [13, 23])
  for (const count of MOBILE_PROTOCOL.counts) {
    const town = mobileMeasurementScene(count, "eco", { floor: "town", hour });
    assert(
      town.floor === "town" && town.light.hour === hour && !town.waveMachine && town.objects.length === count,
      "town scenes preserve the requested hour, count and dry protocol",
    );
    assert(
      town.objects.every(
        (o) =>
          !sceneWaters(town).some((w) =>
            w.kind === "reach"
              ? o.position[0] >= w.x0 && o.position[0] <= w.x1 && o.position[2] >= w.z0 && o.position[2] <= w.z1
              : Math.hypot(o.position[0] - w.x, o.position[2] - w.z) < w.radius,
          ),
      ),
      "town measurements start on dry supports",
    );
  }
let stamp = 0,
  ticks = 0;
const prepared: number[] = [],
  progress: MobileMeasurementProgress[] = [];
const environment = {
  userAgent: "CPU protocol fixture",
  viewport: { width: 390, height: 844, dpr: 2 },
  adapter: { vendor: "double" },
  settings: {},
};
const ports: MobileMeasurementPorts = {
  prepare: async (scene) => {
    prepared.push(scene.objects.length);
  },
  nextFrame: async () => (stamp += 500),
  tick: () => {
    ticks++;
  },
  environment: () => environment,
  quality: () => ({
    mode: "auto",
    effective: ticks < 40 ? "balanced" : "eco",
    render: ticks < 40 ? QUALITY_PROFILES.balanced : QUALITY_PROFILES.eco,
  }),
  hidden: () => false,
  createdAt: () => "2026-10-16T00:00:00Z",
  reducedMotion: () => false,
};
const report = await measureMobile(ports, "auto", (state) => progress.push(state), new AbortController().signal);
assert(
  prepared.join(",") === "1,4,8" && report.runs.every((r) => r.measurementMs === 60000 && r.frame.samples === 120),
  "each scene receives a full 60 s after its warmup",
);
assert(
  report.runs.every((r) => r.frame.medianMs === 500 && r.frame.p95Ms === 500 && r.frameMs.length === 120),
  "slow callback gaps remain in measurements",
);
assert(
  report.runs[0]!.qualityChanges.length === 2 && report.runs[0]!.qualityChanges[1]!.quality.effective === "eco",
  "effective quality transitions are exported",
);
assert(progress.filter((p) => p.phase === "complete").length === 3, "each completed stage publishes its result");
const json = JSON.parse(serializeMobileMeasurements(report));
assert(
  json.format === "jelly-mobile-measurements" &&
    json.version === 1 &&
    json.protocol.measurementMs === 60000 &&
    json.runs[2].environment.viewport.dpr === 2,
  "versioned local JSON includes protocol and observed environment",
);
const townReport = await measureMobile(
  {
    ...ports,
    prepare: async (scene) => {
      assert(scene.floor === "town" && scene.light.hour === 23, "every night measurement really prepares the town");
    },
  },
  "eco",
  () => {},
  new AbortController().signal,
  { floor: "town", hour: 23 },
);
assert(
  townReport.protocol.floor === "town" &&
    townReport.protocol.hour === 23 &&
    townReport.protocol.waveMode === "off" &&
    townReport.runs.every((r) => r.measurementMs === 60000),
  "exported town protocol retains full sixty-second intervals",
);
const abort = new AbortController();
abort.abort();
const before = prepared.length;
let cancelled = false;
try {
  await measureMobile(ports, "eco", () => {}, abort.signal);
} catch {
  cancelled = true;
}
assert(cancelled && prepared.length === before, "aborted run cannot change the scene");
let hidden = false;
try {
  await measureMobile({ ...ports, hidden: () => true }, "eco", () => {}, new AbortController().signal);
} catch {
  hidden = true;
}
assert(hidden, "hidden measurements are rejected");

installMiniDom();
const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
const click = () => new MiniEvent("click") as unknown as Event;
let downloaded = 0,
  activeSignal: AbortSignal | undefined;
const panel = mountMobileMeasurements({
  run: async (_, note) => {
    for (const state of progress.filter((p) => p.result)) note(state);
    return report;
  },
  download: (blob) => {
    assert(blob.type === "application/json", "download is local JSON");
    downloaded++;
  },
});
const find = (id: string) => panel.element.querySelector(`[data-testid="measurement-${id}"]`) as HTMLButtonElement;
assert(
  !find("start").disabled && find("export").disabled && find("cancel").disabled,
  "initial controls expose only starting",
);
find("start").dispatchEvent(click());
await flush();
assert(
  !find("export").disabled && find("status").textContent?.includes("terminées"),
  "completed run makes its report available",
);
find("export").dispatchEvent(click());
await flush();
assert(downloaded === 1, "download follows the explicit export action");
const pending = mountMobileMeasurements({
  run: async (_, __, signal) => {
    activeSignal = signal;
    return new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(new DOMException("Annulé", "AbortError"))),
    );
  },
  download: () => {},
});
const control = (id: string) => pending.element.querySelector(`[data-testid="measurement-${id}"]`) as HTMLButtonElement;
control("start").dispatchEvent(click());
await flush();
assert(
  control("start").disabled && !control("cancel").disabled,
  "measurement blocks duplicate launches and keeps cancellation available",
);
control("cancel").dispatchEvent(click());
await flush();
assert(
  activeSignal?.aborted && !control("start").disabled && control("export").disabled,
  "cancellation releases controls without exporting a partial report",
);
const state = createMockApp().app.getState();
pending.render({ ...state, simulation: { ...state.simulation, status: "busy" } });
assert(control("start").disabled, "another operation blocks starting a measurement");
panel.dispose();
pending.dispose();
console.log(
  `verify-mobile-measurements: ${assertions} assertions passed (CPU protocol and DOM double, no phone claim)`,
);
