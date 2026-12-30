import { DiagnosticsCollector, distribution, diagnosticsEnabled } from "../src/diagnostics/metrics.ts";
import { getSceneFixture, SCENE_FIXTURES } from "../src/diagnostics/fixtures.ts";
import { createDiagnosticClip } from "../src/diagnostics/scenarios.ts";
import {
  AdaptiveQualityController,
  isConstrainedHardware,
  QUALITY_PROFILES,
  renderPixelRatio,
  resolvedQuality,
} from "../src/services/quality.ts";
import { runComparison } from "../src/services/comparison.ts";
import type { BenchmarkEngine, BenchmarkGpuSampleListener } from "../src/services/comparison.ts";
import { GestureRecorder, ReplayClock, parseClip, serializeClip } from "../src/services/recording.ts";
import type { RecordedIntent } from "../src/services/recording.ts";
import { FrameSequenceExporter } from "../src/services/export.ts";
import type { FrameSequenceSink } from "../src/services/export.ts";
import { GpuStageTimer } from "../src/graphics/gpu-timing.ts";
import { COMPARISON_SCENARIOS, createComparisonClip } from "../src/services/app-scenarios.ts";
import { createDefaultDocument, validateScene } from "../src/app/scene.ts";
import { createMockApp } from "../src/app/mock.ts";
import type { AppCommand } from "../src/app/types.ts";
import { LAB_DOMAIN } from "../src/lab/seed.ts";

function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
function equal(actual: unknown, expected: unknown, message: string): void {
  assert(
    JSON.stringify(actual) === JSON.stringify(expected),
    `${message}: ${JSON.stringify(actual)} !== ${JSON.stringify(expected)}`,
  );
}
async function rejects(work: () => unknown | Promise<unknown>, message: string): Promise<void> {
  let failed = false;
  try {
    await work();
  } catch {
    failed = true;
  }
  assert(failed, message);
}
const environment = {
  userAgent: "test-adapter",
  viewport: { width: 1280, height: 720, dpr: 1 },
  adapter: null,
  settings: {},
};

equal(
  distribution([10, 20, null, NaN, -1]),
  { samples: 2, unavailable: 3, medianMs: 15, p95Ms: 20, maxMs: 20 },
  "null metric coverage",
);
assert(diagnosticsEnabled("?diagnostics=1") && !diagnosticsEnabled("?diagnostics=0"), "diagnostics is explicit opt-in");
const pausedMetrics = new DiagnosticsCollector(environment);
pausedMetrics.recordFrame({ timestampMs: 0, frameMs: 60, phase: "steady", cpuMs: { physics: 12 } });
for (let i = 1; i <= 120; i++) pausedMetrics.recordFrame({ timestampMs: i, frameMs: 16.7, phase: "paused" });
assert(
  pausedMetrics.snapshot().frame.medianMs === 60 &&
    pausedMetrics.snapshot().pausedFrames === 120 &&
    pausedMetrics.snapshot().preparationFrames === 0,
  "paused rendering cannot dilute simulation performance or masquerade as shader preparation",
);
const metrics = new DiagnosticsCollector(environment, 3);
metrics.recordFrame({ timestampMs: 0, frameMs: 300, phase: "preparation" });
metrics.recordFrame({ timestampMs: 10, frameMs: 10, cpuMs: { physics: 2 }, allocatedBufferBytes: 20 });
metrics.recordFrame({ timestampMs: 20, frameMs: 20, cpuMs: { physics: 4 }, allocatedBufferBytes: 30 });
const measured = metrics.snapshot();
assert(
  measured.frame.medianMs === 15 && measured.preparationFrames === 1,
  "preparation excluded from steady statistics",
);
assert(
  measured.cpu.physics.medianMs === 3 && measured.gpu.physics.medianMs === null && measured.gpuFrame.samples === 0,
  "GPU never invented from CPU",
);
assert(measured.peakAllocatedBufferBytes === 30, "reports app buffer peak");
assert(
  metrics.attachGpuSample(10, { physics: 0.3 }) && !metrics.attachGpuSample(99, { physics: 1 }),
  "hardware samples attach only to recorded timestamps",
);
assert(
  metrics.snapshot().retainedFrames === 3 && metrics.snapshot().gpu.physics.medianMs === 0.3,
  "delayed GPU measurement does not duplicate frames",
);
metrics.recordFrame({ timestampMs: 30, frameMs: 30 });
equal(
  metrics.snapshot().frames.map((f) => f.timestampMs),
  [10, 20, 30],
  "bounded chronological ring buffer",
);
assert(metrics.snapshot().discardedFrames === 1, "discarded samples disclosed");
(measured.environment.settings as Record<string, unknown>).fake = true;
assert(!metrics.snapshot().environment.settings.fake, "snapshots cannot mutate collector");
assert(JSON.parse(metrics.exportJSON()).version === 1, "portable metric report");

const previousUsage = Object.getOwnPropertyDescriptor(globalThis, "GPUBufferUsage");
const previousMap = Object.getOwnPropertyDescriptor(globalThis, "GPUMapMode");
Object.defineProperty(globalThis, "GPUBufferUsage", {
  configurable: true,
  value: { QUERY_RESOLVE: 1, COPY_SRC: 2, COPY_DST: 4, MAP_READ: 8 },
});
Object.defineProperty(globalThis, "GPUMapMode", { configurable: true, value: { READ: 1 } });
try {
  let buffersCreated = 0,
    buffersDestroyed = 0,
    queriesDestroyed = 0;
  const bytes = new Map<GPUBuffer, ArrayBuffer>();
  const fakeDevice = {
    features: { has: () => true },
    createQuerySet: () => ({
      destroy() {
        queriesDestroyed++;
      },
    }),
    createBuffer() {
      buffersCreated++;
      const storage = new ArrayBuffer(256);
      const buffer = {
        destroy() {
          buffersDestroyed++;
        },
        async mapAsync() {},
        getMappedRange() {
          return storage;
        },
        unmap() {},
      } as unknown as GPUBuffer;
      bytes.set(buffer, storage);
      return buffer;
    },
  } as unknown as GPUDevice;
  const passOptions: unknown[] = [];
  const encoder = {
    beginComputePass(options: unknown) {
      passOptions.push(options);
      return { end() {} };
    },
    resolveQuerySet(_querySet: unknown, _first: number, _count: number, buffer: GPUBuffer) {
      new BigUint64Array(bytes.get(buffer)!).set([
        9007199254740993n,
        9007199254990993n,
        9007199255990993n,
        9007199256490993n,
      ]);
    },
    copyBufferToBuffer(source: GPUBuffer, _offset: number, target: GPUBuffer) {
      new Uint8Array(bytes.get(target)!).set(new Uint8Array(bytes.get(source)!));
    },
  } as unknown as ReturnType<GPUDevice["createCommandEncoder"]>;
  const timer = new GpuStageTimer(fakeDevice);
  assert(timer.beginFrame(1000), "hardware timer starts an explicit sample");
  timer.beginPass(encoder, "physics").end();
  timer.beginPass(encoder, "physics").end();
  assert(timer.resolve(encoder) && !timer.beginFrame(2000), "live query slots cannot be reused while mapping");
  const gpuSample = await timer.read();
  assert(
    gpuSample?.timestampMs === 1000 && gpuSample.gpuMs.physics === 0.75,
    "hardware nanoseconds subtract before number conversion, multiple passes sum",
  );
  assert(
    passOptions.length === 2 && !timer.beginFrame(1100),
    "hardware measurement is sampled at most once per second",
  );
  timer.dispose();
  timer.dispose();
  assert(
    buffersCreated === 2 && buffersDestroyed === 2 && queriesDestroyed === 1,
    "timer disposal owns exactly its query and two buffers",
  );
  const unavailable = new GpuStageTimer({
    features: { has: () => false },
    createBuffer() {
      throw new Error("must not allocate");
    },
  } as unknown as GPUDevice);
  assert(!unavailable.enabled && !unavailable.beginFrame(0), "unsupported GPU queries allocate nothing");
  unavailable.beginPass(encoder, "physics").end();
  assert(
    passOptions.at(-1) === undefined && (await unavailable.read()) === null,
    "unsupported timing leaves normal compute pass intact and metric absent",
  );
} finally {
  if (previousUsage) Object.defineProperty(globalThis, "GPUBufferUsage", previousUsage);
  else Reflect.deleteProperty(globalThis, "GPUBufferUsage");
  if (previousMap) Object.defineProperty(globalThis, "GPUMapMode", previousMap);
  else Reflect.deleteProperty(globalThis, "GPUMapMode");
}

assert(SCENE_FIXTURES.find((f) => f.id === "ten")?.bodies.length === 10, "ten letter fixture");
assert(SCENE_FIXTURES.find((f) => f.id === "mascot")?.bodies[0]?.mascot === true, "single mascot fixture");
assert(SCENE_FIXTURES.find((f) => f.id === "mascots")?.bodies.length === 8, "eight mascot fixture");
assert(
  SCENE_FIXTURES.find((f) => f.id === "mascots")?.bodies.every((body) => body.mascot === true),
  "eight mascot identities",
);
assert(
  SCENE_FIXTURES.find((f) => f.id === "walk")?.bodies.some((body) => body.mascot === true),
  "walk fixture includes a mascot",
);
const walkClip = createDiagnosticClip("walk", "walk");
parseClip(serializeClip(walkClip));
assert(
  walkClip.events.some((event) => event.intent.type === "walk") &&
    walkClip.events.some((event) => event.intent.type === "jump"),
  "walk clip records locomotion and a hop",
);
assert(walkClip.durationMs === 4_000, "walk clip is a short export");
const firstFixture = getSceneFixture("oo")!;
firstFixture.bodies[0].color = "changed";
assert(getSceneFixture("oo")!.bodies[0].color !== "changed", "fixtures cloned per run");
for (const scenario of ["drop", "compress", "stretch", "contact", "separate", "light"] as const) {
  parseClip(serializeClip(createDiagnosticClip("oo", scenario)));
}

const scenarioScene = createDefaultDocument();
scenarioScene.objects[0].id = "source-A";
scenarioScene.objects[0].position = [-0.07, 0.15, -0.01];
scenarioScene.objects.push({
  ...structuredClone(scenarioScene.objects[0]),
  id: "source-B",
  position: [0.07, 0.15, 0.01],
});
const scenarioSource = JSON.stringify(scenarioScene);
equal(
  COMPARISON_SCENARIOS.map((item) => item.id),
  ["fall", "compress", "stretch", "approach", "contact", "separate", "light"],
  "seven explicit application scenarios",
);
const scenarioEncodings = new Set<string>();
for (const definition of COMPARISON_SCENARIOS) {
  const clip = createComparisonClip(scenarioScene, definition.id);
  equal(clip, createComparisonClip(scenarioScene, definition.id), "scenario construction is deterministic");
  const decoded = parseClip(serializeClip(clip), validateScene);
  assert(decoded.durationMs === 30_000 && !decoded.loop, "every scenario has exact duration without a loop claim");
  scenarioEncodings.add(JSON.stringify(clip.events));
  for (const event of decoded.events) {
    assert(event.atMs >= 0 && event.atMs <= 30_000, "scenario timestamps lie in the measurement phase");
    if (event.intent.type !== "command") {
      const objectId = event.intent.objectId;
      assert(
        scenarioScene.objects.some((object) => object.id === objectId),
        "gesture targets a real stable document ID",
      );
    }
    if (event.intent.type === "grab-start" || event.intent.type === "grab-move") {
      assert(
        event.intent.target.every((value, axis) => value >= LAB_DOMAIN.min[axis] && value <= LAB_DOMAIN.max[axis]),
        "requested world targets stay inside the laboratory domain",
      );
    }
    if (event.intent.type === "grab-start")
      assert(
        event.intent.localPoint[1] > 0 && event.intent.localPoint[1] < 0.05,
        "attachment is a local geometry anchor, not an absolute scene coordinate",
      );
  }
  if (definition.minObjects === 2)
    await rejects(
      () => createComparisonClip(createDefaultDocument(), definition.id),
      "pair scenario rejected before engine preparation when the second object is missing",
    );
}
assert(
  scenarioEncodings.size === 7 && JSON.stringify(scenarioScene) === scenarioSource,
  "scenarios are distinct and do not modify the initial document",
);
await rejects(
  () => createComparisonClip(scenarioScene, "invented"),
  "unknown scenario never falls back to generic stretching",
);
await rejects(() => createComparisonClip({ ...scenarioScene, objects: [] }, "fall"), "fall requires a real object");
const fallenClip = createComparisonClip(scenarioScene, "fall");
assert(
  fallenClip.events.some((event) => event.intent.type === "grab-move" && event.intent.target[1] > 0.2) &&
    fallenClip.events.some((event) => event.intent.type === "grab-end" && event.atMs === 5500),
  "drop is actively prepared and released after measurement starts, not consumed during warmup",
);
const shiftedScene = structuredClone(scenarioScene);
shiftedScene.objects.forEach((object) => {
  object.position[0] += 0.01;
});
const shiftedFall = createComparisonClip(shiftedScene, "fall");
const sourceGrab = fallenClip.events[0].intent,
  shiftedGrab = shiftedFall.events[0].intent;
assert(
  sourceGrab.type === "grab-start" &&
    shiftedGrab.type === "grab-start" &&
    Math.abs(shiftedGrab.target[0] - sourceGrab.target[0] - 0.01) < 1e-12,
  "gesture world targets follow document placement",
);
const { app: scenarioApp } = createMockApp(scenarioScene);
for (const event of createComparisonClip(scenarioScene, "light").events) {
  assert(event.intent.type === "command", "lighting scenario does not manipulate letters");
  if (event.intent.type === "command")
    assert(
      (await scenarioApp.dispatch(event.intent.command as AppCommand)).ok,
      "lighting and pause commands pass the official JellyApp contract",
    );
}
assert(
  scenarioApp.getState().document.light.preset === "custom" && !scenarioApp.getState().simulation.paused,
  "lighting scenario updates the shared document light and restores playback pause at completion",
);

const adaptive = new AdaptiveQualityController();
let now = 0;
function feed(frameMs: number, durationMs: number, benchmark = false): void {
  const end = now + durationMs;
  for (; now < end; now += 100) adaptive.observe(frameMs, now, { benchmark });
}
feed(30, 6500);
equal(adaptive.getSettings(), { pixelBudget: 2_000_000, causticSize: 256 }, "lower caustics before render pixels");
feed(30, 6500);
equal(
  adaptive.getSettings(),
  { pixelBudget: 1_000_000, causticSize: 256 },
  "lower render pixels after further sustained pressure",
);
feed(15, 9000);
assert(adaptive.getSettings().pixelBudget === 1_000_000, "recovery is slower than downgrade");
feed(15, 9000);
assert(adaptive.getSettings().pixelBudget === 2_000_000, "sustained headroom recovers one level");
const beforeBenchmark = adaptive.getSettings();
feed(100, 30_000, true);
equal(adaptive.getSettings(), beforeBenchmark, "benchmark freezes adaptive quality");
adaptive.setMode("high");
feed(100, 15_000);
equal(adaptive.getSettings(), { pixelBudget: 4_000_000, causticSize: 1024 }, "manual quality is not adapted");
// A 60 Hz presentation clock can have symmetric callback jitter without
// sustained load. Recovery must tolerate it, while rejecting a slower cadence.
const jitterRecovery = new AdaptiveQualityController();
let jitterNow = 0;
function feedCadence(cadence: readonly number[], durationMs: number): void {
  const end = jitterNow + durationMs;
  for (let i = 0; jitterNow < end; i++) {
    const ms = cadence[i % cadence.length]!;
    jitterNow += ms;
    jitterRecovery.observe(ms, jitterNow);
  }
}
feedCadence([30], 6500);
assert(jitterRecovery.getSettings().causticSize === 256, "recovery fixture first experiences real pressure");
feedCadence([18], 20_000);
assert(jitterRecovery.getSettings().causticSize === 256, "a sustained 55 Hz cadence does not justify raising quality");
feedCadence([16.7, 16.7, 16.7, 16.7, 16.7, 16.7, 16.7, 16.7, 16.7, 21], 20_000);
assert(
  jitterRecovery.getSettings().causticSize === 256,
  "a healthy median with recurring late frames does not justify raising quality",
);
feedCadence([15.7, 16.7, 16.7, 16.7, 16.7, 16.7, 16.7, 16.7, 16.7, 17.7], 20_000);
assert(
  jitterRecovery.getSettings().causticSize === 512,
  "stable 60 Hz with callback jitter restores the balanced detail budget",
);
assert(renderPixelRatio(2000, 1000, 2, 2_000_000) === 1, "pixel budget caps device ratio");
assert(
  resolvedQuality("eco") === "eco" && resolvedQuality("auto") === "balanced",
  "auto without a sample stays balanced",
);
assert(resolvedQuality("auto", { pixelBudget: 1_000_000, causticSize: 256 }) === "eco", "auto follows the eco budget");
assert(
  resolvedQuality("auto", { pixelBudget: 2_000_000, causticSize: 256 }) === "eco",
  "the first auto step is already eco for details",
);
assert(
  resolvedQuality("high", { pixelBudget: 1_000_000, causticSize: 256 }) === "high",
  "a manual profile is not overridden",
);
assert(
  isConstrainedHardware({ adapter: { isFallbackAdapter: true } }) &&
    isConstrainedHardware({ adapter: { description: "Google SwiftShader" } }) &&
    isConstrainedHardware({ adapter: { vendor: "intel", description: "Intel(R) UHD Graphics 620" } }) &&
    isConstrainedHardware({ deviceMemoryGb: 4, hardwareConcurrency: 8, screenWidth: 1920, screenHeight: 1080 }) &&
    isConstrainedHardware({ deviceMemoryGb: 8, hardwareConcurrency: 4, screenWidth: 1920, screenHeight: 1080 }) &&
    isConstrainedHardware({ coarsePointer: true, screenWidth: 1280, screenHeight: 800 }) &&
    isConstrainedHardware({ screenWidth: 390, screenHeight: 844 }),
  "constrained hardware profiles start directly in eco",
);
assert(
  !isConstrainedHardware({
    adapter: { vendor: "apple", architecture: "metal-3", description: "Apple M4" },
    deviceMemoryGb: 16,
    hardwareConcurrency: 10,
    coarsePointer: false,
    screenWidth: 1920,
    screenHeight: 1080,
  }) &&
    !isConstrainedHardware({
      adapter: { vendor: "nvidia", description: "NVIDIA GeForce RTX 4080" },
      deviceMemoryGb: 16,
      hardwareConcurrency: 16,
      coarsePointer: false,
      screenWidth: 1280,
      screenHeight: 720,
    }),
  "capable desktop GPUs remain in balanced auto start",
);
const lowEnd = new AdaptiveQualityController("auto", { coarsePointer: true, deviceMemoryGb: 4 });
equal(lowEnd.getSettings(), QUALITY_PROFILES.eco, "constrained auto controller starts directly in eco");
const lateAdapter = new AdaptiveQualityController("auto", {
  hardwareConcurrency: 8,
  screenWidth: 1920,
  screenHeight: 1080,
});
equal(
  lateAdapter.getSettings(),
  QUALITY_PROFILES.balanced,
  "capable browser hints start balanced before adapter probe",
);
equal(
  lateAdapter.applyHardwareHints({ adapter: { description: "llvmpipe (LLVM 17)" } }),
  QUALITY_PROFILES.eco,
  "software adapter hint switches auto directly to eco",
);
lateAdapter.setMode("high");
assert(
  lateAdapter.applyHardwareHints({ adapter: { isFallbackAdapter: true } }) === null &&
    lateAdapter.getSettings().pixelBudget === QUALITY_PROFILES.high.pixelBudget,
  "hardware hints never override a manual quality mode",
);
const severeDrop = new AdaptiveQualityController("auto");
let severeNow = 0;
function feedSevere(frameMs: number, durationMs: number): void {
  const end = severeNow + durationMs;
  for (; severeNow < end; severeNow += frameMs) severeDrop.observe(frameMs, severeNow);
}
feedSevere(60, 3500);
equal(
  severeDrop.getSettings(),
  { pixelBudget: 2_000_000, causticSize: 256 },
  "very low FPS (< 20 fps) steps down on the first slow window",
);
feedSevere(60, 3500);
equal(severeDrop.getSettings(), QUALITY_PROFILES.eco, "sustained very low FPS reaches full eco within two windows");

let alive = 0;
const order: string[] = [];
const preparedScenes: { x: number }[] = [];
const benchmark = await runComparison({
  scene: { x: 1 },
  environment,
  protocol: { warmupMs: 20, measurementMs: 30 },
  createEngine(mode): BenchmarkEngine<{ x: number }> {
    let clock = 0;
    return {
      async prepare(context) {
        assert(++alive === 1, "only one benchmark engine alive");
        equal(context.viewport, { width: 1280, height: 720, dpr: 1 }, "locked viewport");
        assert(context.adaptiveQuality === false, "locked quality");
        preparedScenes.push(context.scene);
        assert(context.scene.x === 1, "each engine starts from pristine scene");
        context.scene.x = 9;
        order.push(mode);
      },
      async nextFrame() {
        clock += 10;
        return { timestampMs: clock, frameMs: 10, cpuMs: { physics: 1 } };
      },
      async capture() {
        return { mimeType: "image/png", dataURL: "data:image/png;base64,test" };
      },
      dispose() {
        alive--;
      },
    };
  },
});
assert(alive === 0 && benchmark.status === "complete", "all benchmark engines disposed");
equal(order, ["hybrid", "volumetric", "volumetric", "hybrid", "hybrid", "volumetric"], "alternating repetitions");
assert(
  preparedScenes[0] !== preparedScenes[1] && benchmark.scene.x === 1,
  "reference is immutable across adapter runs",
);
assert(
  benchmark.runs.every(
    (run) =>
      run.metrics.preparationFrames === 2 && run.metrics.frame.samples === 3 && run.metrics.gpuFrame.medianMs === null,
  ),
  "sample phase and missing hardware measurements",
);
assert(
  benchmark.runs.every((run) => run.capture?.atMs === 30),
  "screenshots happen outside measured interval at reported time",
);

let listenersAttached = 0,
  listenersDetached = 0,
  hardwareDrains = 0;
const hardwareComparison = await runComparison({
  scene: {},
  environment,
  protocol: { warmupMs: 10, measurementMs: 20, repetitions: 1 },
  createEngine() {
    let listener: BenchmarkGpuSampleListener = null;
    let clock = 0;
    return {
      setGpuSampleListener(next) {
        listener = next;
        if (next) listenersAttached++;
        else listenersDetached++;
      },
      async prepare() {},
      async nextFrame() {
        clock += 10;
        // This query arrives before the corresponding frame promise is delivered.
        listener?.({ timestampMs: clock, gpuMs: { field: 0.5 } });
        return { timestampMs: clock, frameMs: 10 };
      },
      async flushGpuSamples() {
        hardwareDrains++;
        // Another stage for an existing frame arrives only after measurement has completed.
        listener?.({ timestampMs: 20, gpuMs: { meshing: 1.2 }, gpuFrameMs: 2.4 });
      },
      dispose() {},
    };
  },
});
assert(
  hardwareComparison.status === "complete" &&
    listenersAttached === 2 &&
    listenersDetached === 2 &&
    hardwareDrains === 2,
  "GPU listener and drain scoped to each disposed engine",
);
assert(
  hardwareComparison.runs.every(
    (run) =>
      run.metrics.frame.samples === 2 &&
      run.metrics.retainedFrames === 3 &&
      run.metrics.gpu.field.samples === 2 &&
      run.metrics.gpu.meshing.samples === 1 &&
      run.metrics.gpuFrame.medianMs === 2.4,
  ),
  "early and late hardware measurements attach without duplicate frames or warmup contamination",
);

for (const failureStage of ["prepare", "nextFrame", "capture", "flush"] as const) {
  let disposed = 0;
  let made = 0;
  let detached = 0;
  const controller = new AbortController();
  const result = await runComparison({
    scene: {},
    environment,
    signal: controller.signal,
    protocol: { warmupMs: 0, measurementMs: 1, repetitions: 1 },
    createEngine() {
      made++;
      return {
        setGpuSampleListener(listener) {
          if (!listener) detached++;
        },
        async prepare() {
          if (failureStage === "prepare") {
            controller.abort();
            throw new Error("cancelled preparing");
          }
        },
        async nextFrame() {
          if (failureStage === "nextFrame") controller.abort();
          return { timestampMs: 1, frameMs: 1 };
        },
        async flushGpuSamples() {
          if (failureStage === "flush") controller.abort();
        },
        async capture() {
          if (failureStage === "capture") controller.abort();
          return { mimeType: "image/png", dataURL: "data:image/png;base64,test" };
        },
        dispose() {
          disposed++;
        },
      };
    },
  });
  assert(
    result.status === "cancelled" && disposed === 1 && made === 1 && detached === 1,
    `cancellation during ${failureStage} cleans up engine and GPU listener before another engine`,
  );
}
let disposedAfterThrow = false;
const failed = await runComparison({
  scene: {},
  environment,
  createEngine: () => ({
    async prepare() {
      throw new Error("shader compilation failed");
    },
    async nextFrame() {
      throw new Error("must not run");
    },
    dispose() {
      disposedAfterThrow = true;
    },
  }),
});
assert(
  failed.status === "error" && disposedAfterThrow && failed.runs[0].metrics.frame.samples === 0,
  "preparation failure is incomplete and cleaned up",
);

for (const haltingPhase of ["preparation", "steady"] as const) {
  let created = 0,
    disposed = 0,
    frames = 0,
    captured = 0;
  const result = await runComparison({
    scene: {},
    environment,
    protocol: { warmupMs: haltingPhase === "preparation" ? 5000 : 0, measurementMs: 30, repetitions: 1 },
    createEngine() {
      created++;
      return {
        async prepare() {},
        async nextFrame() {
          frames++;
          return frames === 1
            ? { timestampMs: 10, frameMs: 10 }
            : { timestampMs: 650, frameMs: 640, haltError: "Measured callback gap exceeded 500 ms" };
        },
        async capture() {
          captured++;
          return { mimeType: "image/png", dataURL: "data:image/png;base64,test" };
        },
        dispose() {
          disposed++;
        },
      };
    },
  });
  const run = result.runs[0];
  assert(
    result.status === "error" && run.status === "error" && created === 1 && disposed === 1 && captured === 0,
    `${haltingPhase} halt cleans up without screenshots or starting the next engine`,
  );
  assert(
    run.metrics.retainedFrames === 2 &&
      run.metrics.frames[1].frameMs === 640 &&
      run.metrics.frames[1].haltError === result.error,
    "the callback gap that caused interruption is retained with its reason",
  );
  if (haltingPhase === "steady") {
    assert(
      run.elapsedMs === 650 &&
        run.metrics.frame.medianMs === 325 &&
        run.metrics.frame.p95Ms === 640 &&
        run.metrics.frame.maxMs === 640,
      "fatal frame remains in measured duration and distributions even when it overshoots the target",
    );
    assert(
      run.metrics.cpu.physics.medianMs === null && run.metrics.gpu.physics.medianMs === null,
      "a halted callback does not invent simulation or GPU work",
    );
  } else {
    assert(
      run.elapsedMs === 0 && run.metrics.preparationFrames === 2 && run.metrics.frame.samples === 0,
      "fatal warmup callback is retained without contaminating steady measurements",
    );
  }
}

const recorder = new GestureRecorder({ id: "scene", objects: ["letter-A"] });
recorder.record({ type: "grab-start", objectId: "letter-A", localPoint: [0.01, 0.02, 0], target: [0, 0, 0] }, 0);
for (let i = 1; i <= 1000; i++)
  recorder.record({ type: "grab-move", objectId: "letter-A", target: [i / 1000, 0, 0] }, i);
recorder.record({ type: "grab-end", objectId: "letter-A" }, 1000);
const clip = recorder.finish(1000);
assert(
  clip.events.length < 65 && clip.events.at(-2)!.intent.type === "grab-move",
  "movement coalesced with final position preserved",
);
assert(
  !clip.loop && parseClip(serializeClip(clip)).events.length === clip.events.length,
  "versioned recording roundtrip without loop claims",
);
await rejects(() => parseClip(JSON.stringify({ ...clip, version: 99 })), "reject incompatible clip version");
await rejects(
  () =>
    parseClip(
      JSON.stringify({
        ...clip,
        events: [{ atMs: 0, intent: { type: "grab-move", objectId: "x", target: [0, 0, 0] } }],
      }),
    ),
  "reject unpaired imported gestures",
);
const applied: RecordedIntent[] = [];
const deltas: number[] = [];
const replay = new ReplayClock(clip, {
  apply(intent) {
    applied.push(intent);
  },
  step(dt) {
    deltas.push(dt);
  },
});
await replay.advanceTo(500);
await replay.advanceTo(1000);
assert(Math.abs(deltas.reduce((a, b) => a + b, 0) - 1) < 1e-9, "replay advances exact duration");
assert(
  deltas.every((dt) => dt <= 1 / 240 + 1e-9),
  "replay uses bounded fixed ticks",
);
assert(
  applied[0].type === "grab-start" && applied.at(-1)!.type === "grab-end" && replay.complete,
  "discrete gestures delivered in order",
);
await replay.advanceTo(1000.4);
assert(replay.complete, "a frame past the duration completes instead of throwing");
const fractionalDuration = 10658.9;
const endReplay = new ReplayClock({ ...clip, durationMs: fractionalDuration, events: [] }, { apply() {}, step() {} });
await endReplay.advanceTo(fractionalDuration - 5e-8);
await endReplay.advanceTo(fractionalDuration);
assert(
  endReplay.complete && endReplay.elapsedMs === fractionalDuration,
  "the final fractional frame closes the transport despite tick tolerance",
);
await rejects(() => replay.advanceTo(200), "backwards seek requires restored scene");
const abortedReplay = new AbortController();
abortedReplay.abort();
await rejects(
  () => new ReplayClock(clip, { apply() {}, step() {} }).advanceTo(100, abortedReplay.signal),
  "replay cancellation honored",
);

const loco = new GestureRecorder({ id: "scene", objects: ["mascot"] });
loco.record({ type: "walk", objectId: "mascot", x: 1, z: 0 }, 0);
loco.record({ type: "walk", objectId: "mascot", x: 1, z: 0 }, 16);
loco.record({ type: "jump", objectId: "mascot" }, 32);
loco.record({ type: "bounce", objectId: "mascot" }, 40);
loco.record({ type: "walk", objectId: "mascot", x: 0, z: 0 }, 48);
const locoClip = loco.finish(48);
assert(
  locoClip.events.length === 4 &&
    locoClip.events[0]!.intent.type === "walk" &&
    locoClip.events[1]!.intent.type === "jump",
  "walk is recorded on change, jump stays discrete",
);
assert(locoClip.events[2]!.intent.type === "bounce", "bounce stays discrete");
assert(
  parseClip(serializeClip(locoClip)).events.some((event) => event.intent.type === "bounce"),
  "bounce survives clip roundtrip",
);
await rejects(
  () =>
    parseClip(
      JSON.stringify({
        format: "jelly-clip",
        version: 1,
        scene: { id: "scene" },
        durationMs: 1,
        sampleHz: 60,
        loop: false,
        events: [{ atMs: 0, intent: { type: "walk", objectId: "mascot", x: 2, z: 0 } }],
      }),
    ),
  "reject non-unit walk vectors",
);

const exporter = new FrameSequenceExporter();
const exportTimes: number[] = [];
let simulated = 0;
let exportDisposed = 0;
let completed = 0;
let aborted = 0;
const sink: FrameSequenceSink = {
  async writeFrame(frame) {
    exportTimes.push(frame.atMs);
  },
  async complete() {
    completed++;
  },
  async abort() {
    aborted++;
  },
};
const manifest = await exporter.export({
  clip,
  width: 1080,
  height: 1080,
  fps: 30,
  sink,
  createEngine: () => ({
    async prepare(scene) {
      assert(scene.id === "scene", "capture receives initial document");
    },
    apply() {},
    step(dt) {
      simulated += dt;
    },
    async capture() {
      return new Blob(["test-png-adapter"], { type: "image/png" });
    },
    dispose() {
      exportDisposed++;
    },
  }),
});
assert(
  manifest.frameCount === 31 && exportTimes[0] === 0 && exportTimes.at(-1) === 1000,
  "all offline frames including exact final state",
);
assert(
  Math.abs(simulated - 1) < 1e-9 && completed === 1 && exportDisposed === 1 && !exporter.busy,
  "offline capture preserves duration and disposes",
);
const exportAbort = new AbortController();
await rejects(
  () =>
    exporter.export({
      clip,
      width: 1080,
      height: 1080,
      sink,
      signal: exportAbort.signal,
      createEngine: () => ({
        async prepare() {},
        apply() {},
        step() {},
        async capture() {
          exportAbort.abort();
          return new Blob(["test"], { type: "image/png" });
        },
        dispose() {
          exportDisposed++;
        },
      }),
    }),
  "cancelled frame sequence fails rather than completing",
);
assert(
  aborted === 1 && completed === 1 && exportDisposed === 2 && !exporter.busy,
  "cancelled export cleans engine and partial output",
);
let prepareDisposed = 0;
await rejects(
  () =>
    exporter.export({
      clip,
      width: 1080,
      height: 1080,
      sink,
      createEngine: () => ({
        async prepare() {
          throw new Error("GPU limit");
        },
        apply() {},
        step() {},
        async capture() {
          throw new Error("unreachable");
        },
        dispose() {
          prepareDisposed++;
        },
      }),
    }),
  "failed preparation propagates",
);
assert(prepareDisposed === 1 && !exporter.busy, "failed preparation releases export lock and engine");

console.log(
  "verify-services: metrics, fixtures, render quality, comparison, recording, replay and frame export passed",
);
