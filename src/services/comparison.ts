import { DiagnosticsCollector } from "../diagnostics/metrics.ts";
import type { DiagnosticEnvironment, DiagnosticReport, FrameMeasurement, StageDurations } from "../diagnostics/metrics.ts";
import type { RenderQuality } from "./quality.ts";

export type ComparisonEngineMode = "hybrid" | "volumetric";
export interface BenchmarkGpuSample { timestampMs: number; gpuMs: StageDurations; gpuFrameMs?: number | null }
export type BenchmarkGpuSampleListener = ((sample: BenchmarkGpuSample) => void) | null;
export interface BenchmarkContext<Scene> {
  scene: Scene;
  mode: ComparisonEngineMode;
  run: number;
  viewport: { width: number; height: number; dpr: number };
  quality: Readonly<RenderQuality>;
  adaptiveQuality: false;
  signal: AbortSignal;
}

/** Return an unprepared adapter. Allocate resources in prepare so failure can be disposed. */
export interface BenchmarkEngine<Scene> {
  prepare(context: BenchmarkContext<Scene>): Promise<void>;
  /** Resolve on a real frame callback. A haltError frame records its gap before the run stops, without claiming a new render. */
  nextFrame(context: { phase: "preparation" | "steady"; elapsedMs: number; signal: AbortSignal }): Promise<FrameMeasurement>;
  /** Optional real screenshot taken after the timed run, never inside the frame measurement. */
  capture?(signal: AbortSignal): Promise<{ mimeType: "image/png"; dataURL: string }>;
  /** Route asynchronous hardware timestamps to this run's collector, using the same frame timestamp. */
  setGpuSampleListener?(listener: BenchmarkGpuSampleListener): void;
  /** Drain submitted timestamp queries after measurement. This wait is never a measured frame. */
  flushGpuSamples?(): Promise<void>;
  dispose(): void | Promise<void>;
}

export interface ComparisonRun {
  mode: ComparisonEngineMode;
  repetition: number;
  status: "complete" | "cancelled" | "error";
  elapsedMs: number;
  metrics: DiagnosticReport;
  capture: { mimeType: "image/png"; dataURL: string; atMs: number; targetMs: number } | null;
  error?: string;
}

export interface ComparisonReport<Scene> {
  version: 1;
  status: "complete" | "cancelled" | "error";
  scene: Scene;
  protocol: {
    viewport: { width: number; height: number; dpr: number };
    quality: RenderQuality;
    warmupMs: number;
    measurementMs: number;
    repetitions: number;
    adaptiveQuality: false;
    order: ComparisonEngineMode[];
  };
  runs: ComparisonRun[];
  error?: string;
}

export type ComparisonProgress = {
  state: "preparing" | "warming" | "measuring" | "capturing" | "disposing";
  mode: ComparisonEngineMode;
  run: number;
  totalRuns: number;
  progress: number;
};

export interface ComparisonOptions<Scene> {
  scene: Scene;
  environment: DiagnosticEnvironment;
  createEngine(mode: ComparisonEngineMode): BenchmarkEngine<Scene>;
  signal?: AbortSignal;
  quality?: RenderQuality;
  /** Override only for deliberately named custom protocols/tests; exact values appear in the report. */
  protocol?: { warmupMs?: number; measurementMs?: number; repetitions?: number; viewport?: { width: number; height: number; dpr: number } };
  onProgress?(progress: ComparisonProgress): void;
}

export function checkAbort(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Operation cancelled", "AbortError");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** One engine exists at a time, including during cancellation, failed preparation and screenshots. */
export async function runComparison<Scene>(options: ComparisonOptions<Scene>): Promise<ComparisonReport<Scene>> {
  const signal = options.signal ?? new AbortController().signal;
  const warmupMs = options.protocol?.warmupMs ?? 5_000;
  const measurementMs = options.protocol?.measurementMs ?? 30_000;
  const repetitions = options.protocol?.repetitions ?? 3;
  const viewport = options.protocol?.viewport ?? { width: 1280, height: 720, dpr: 1 };
  const quality = { ...(options.quality ?? { pixelBudget: 2_000_000, causticSize: 512 }) };
  if (![warmupMs, measurementMs, repetitions, viewport.width, viewport.height, viewport.dpr, quality.pixelBudget]
    .every(Number.isFinite) || warmupMs < 0 || measurementMs <= 0 || !Number.isInteger(repetitions)
    || repetitions < 1 || repetitions > 10 || viewport.width <= 0 || viewport.height <= 0 || viewport.dpr <= 0
    || quality.pixelBudget <= 0 || ![256, 512, 1024].includes(quality.causticSize)) {
    throw new Error("Invalid comparison protocol");
  }
  const order: ComparisonEngineMode[] = Array.from({ length: repetitions }, (_, i) =>
    i % 2 === 0 ? ["hybrid", "volumetric"] as const : ["volumetric", "hybrid"] as const).flat();
  const report: ComparisonReport<Scene> = {
    version: 1, status: "complete", scene: structuredClone(options.scene),
    protocol: { viewport: { ...viewport }, quality, warmupMs, measurementMs, repetitions, adaptiveQuality: false, order },
    runs: [],
  };

  for (const [runIndex, mode] of order.entries()) {
    if (signal.aborted) { report.status = "cancelled"; break; }
    const collector = new DiagnosticsCollector({
      ...options.environment, viewport: { ...viewport },
      settings: { ...options.environment.settings, mode, quality, adaptiveQuality: false, warmupMs, measurementMs },
    }, 100_000);
    let engine: BenchmarkEngine<Scene> | null = null;
    let elapsedMs = 0;
    let capture: ComparisonRun["capture"] = null;
    let failure: unknown;
    let acceptGpuSamples = true;
    const pendingGpuSamples = new Map<number, BenchmarkGpuSample>();
    const receiveGpuSample = (sample: BenchmarkGpuSample): void => {
      if (!acceptGpuSamples || !Number.isFinite(sample.timestampMs)) return;
      if (collector.attachGpuSample(sample.timestampMs, sample.gpuMs, sample.gpuFrameMs)) return;
      // A query can resolve before nextFrame's promise. Keep bounded orphan samples without creating frames.
      const previous = pendingGpuSamples.get(sample.timestampMs);
      pendingGpuSamples.set(sample.timestampMs, { ...previous, ...sample, gpuMs: { ...previous?.gpuMs, ...sample.gpuMs },
        gpuFrameMs: sample.gpuFrameMs === undefined ? previous?.gpuFrameMs : sample.gpuFrameMs });
      if (pendingGpuSamples.size > 256) pendingGpuSamples.delete(pendingGpuSamples.keys().next().value!);
    };
    const emit = (state: ComparisonProgress["state"], progress = 0): void => options.onProgress?.({
      state, mode, run: runIndex + 1, totalRuns: order.length, progress: Math.min(1, Math.max(0, progress)),
    });
    try {
      engine = options.createEngine(mode);
      engine.setGpuSampleListener?.(receiveGpuSample);
      emit("preparing");
      await engine.prepare({ scene: structuredClone(report.scene), mode, run: runIndex + 1,
        viewport: { ...viewport }, quality: { ...quality }, adaptiveQuality: false, signal });
      checkAbort(signal);
      let previous: number | null = null;
      const consume = async (phase: "preparation" | "steady", durationMs: number): Promise<number> => {
        let elapsed = 0;
        let lastProgress = -Infinity;
        while (elapsed < durationMs) {
          checkAbort(signal);
          const frame = await engine!.nextFrame({ phase, elapsedMs: elapsed, signal });
          checkAbort(signal);
          if (!Number.isFinite(frame.timestampMs) || !Number.isFinite(frame.frameMs) || frame.frameMs <= 0
            || (previous !== null && frame.timestampMs <= previous)) throw new Error("Non-monotonic benchmark frame clock");
          previous = frame.timestampMs;
          collector.recordFrame({ ...frame, phase });
          const deferred = pendingGpuSamples.get(frame.timestampMs);
          if (deferred) {
            collector.attachGpuSample(deferred.timestampMs, deferred.gpuMs, deferred.gpuFrameMs);
            pendingGpuSamples.delete(frame.timestampMs);
          }
          elapsed += frame.frameMs;
          if (phase === "steady") elapsedMs = elapsed;
          if (frame.haltError !== undefined) throw new Error(frame.haltError || "Benchmark stopped after this frame");
          if (elapsed - lastProgress >= 250 || elapsed >= durationMs) {
            emit(phase === "steady" ? "measuring" : "warming", elapsed / durationMs);
            lastProgress = elapsed;
          }
        }
        return elapsed;
      };
      if (warmupMs) await consume("preparation", warmupMs);
      await consume("steady", measurementMs);
      await engine.flushGpuSamples?.();
      checkAbort(signal);
      if (engine.capture) {
        emit("capturing", 1);
        const image = await engine.capture(signal);
        checkAbort(signal);
        if (!image.dataURL.startsWith("data:image/png")) throw new Error("Capture is not a PNG image");
        capture = { ...image, atMs: elapsedMs, targetMs: measurementMs };
      }
    } catch (error) { failure = error; }
    finally {
      // Progress observers must not prevent resource cleanup.
      try { emit("disposing", 1); } catch (error) { failure ??= error; }
      if (engine) {
        try { await engine.dispose(); }
        catch (error) { failure = new Error(`Engine disposal failed: ${errorMessage(error)}${failure ? `; ${errorMessage(failure)}` : ""}`); }
        try { engine.setGpuSampleListener?.(null); }
        catch (error) { failure ??= error; }
      }
      acceptGpuSamples = false;
      pendingGpuSamples.clear();
    }
    const status = failure ? (signal.aborted && !(failure instanceof Error && failure.message.startsWith("Engine disposal failed:"))
      ? "cancelled" : "error") : signal.aborted ? "cancelled" : "complete";
    report.runs.push({ mode, repetition: Math.floor(runIndex / 2) + 1, status, elapsedMs,
      metrics: collector.snapshot(), capture, ...(failure ? { error: errorMessage(failure) } : {}) });
    if (status !== "complete") {
      report.status = status;
      if (failure) report.error = errorMessage(failure);
      break;
    }
  }
  return report;
}
