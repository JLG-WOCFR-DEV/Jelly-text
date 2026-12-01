/** Durations are elapsed milliseconds. Missing measurements stay null, never zero. */
export const DIAGNOSTIC_STAGES = [
  "commands",
  "physics",
  "field",
  "meshing",
  "transfers",
  "transmission",
  "caustics",
  "composition",
] as const;
export type DiagnosticStage = (typeof DIAGNOSTIC_STAGES)[number];
export type StageDurations = Partial<Record<DiagnosticStage, number | null>>;

export interface FrameMeasurement {
  timestampMs: number;
  /** Time between presented animation callbacks, not CPU submission time. */
  frameMs: number;
  phase?: "preparation" | "steady" | "paused";
  cpuMs?: StageDurations;
  /** Only hardware timestamp queries belong here. */
  gpuMs?: StageDurations;
  gpuFrameMs?: number | null;
  allocatedBufferBytes?: number;
  vertices?: number;
  bricks?: number;
  particles?: number;
  /** Interactive clock admission; frameMs always retains the real callback gap. */
  simulation?: {
    requestedSeconds: number;
    acceptedSeconds: number;
    discardedSeconds: number;
    substeps: number;
    simulatedSeconds: number;
    remainderSeconds: number;
  };
  /** Retain this real callback gap before terminating a benchmark; no simulation/render work is implied. */
  haltError?: string;
}

export interface Distribution {
  samples: number;
  unavailable: number;
  medianMs: number | null;
  p95Ms: number | null;
  maxMs: number | null;
}

export interface DiagnosticEnvironment {
  userAgent: string;
  viewport: { width: number; height: number; dpr: number };
  adapter: Readonly<Record<string, string>> | null;
  settings: Readonly<Record<string, unknown>>;
}

export interface DiagnosticReport {
  version: 1;
  createdAt: string;
  environment: DiagnosticEnvironment;
  retainedFrames: number;
  discardedFrames: number;
  preparationFrames: number;
  pausedFrames: number;
  frame: Distribution;
  gpuFrame: Distribution;
  cpu: Record<DiagnosticStage, Distribution>;
  gpu: Record<DiagnosticStage, Distribution>;
  /** Application-owned buffers only; this is not total GPU memory. */
  peakAllocatedBufferBytes: number | null;
  peakVertices: number | null;
  peakBricks: number | null;
  peakParticles: number | null;
  frames: readonly FrameMeasurement[];
}

export function distribution(values: readonly (number | null | undefined)[]): Distribution {
  const finite = values
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0)
    .sort((a, b) => a - b);
  const n = finite.length;
  return {
    samples: n,
    unavailable: values.length - n,
    medianMs: n ? (finite[Math.floor((n - 1) / 2)] + finite[Math.ceil((n - 1) / 2)]) / 2 : null,
    p95Ms: n ? finite[Math.max(0, Math.ceil(n * 0.95) - 1)] : null,
    maxMs: n ? finite[n - 1] : null,
  };
}

const cleanTime = (value: number | null | undefined): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

function cleanStages(stages: StageDurations = {}): StageDurations {
  return Object.fromEntries(DIAGNOSTIC_STAGES.map((stage) => [stage, cleanTime(stages[stage])]));
}

export class DiagnosticsCollector {
  private frames: FrameMeasurement[] = [];
  private cursor = 0;
  private discarded = 0;
  private readonly environment: DiagnosticEnvironment;
  private readonly capacity: number;

  constructor(environment: DiagnosticEnvironment, capacity = 12_000) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error("Invalid diagnostic capacity");
    this.environment = structuredClone(environment);
    this.capacity = capacity;
  }

  recordFrame(frame: FrameMeasurement): void {
    if (!Number.isFinite(frame.timestampMs) || cleanTime(frame.frameMs) === null) return;
    const sample: FrameMeasurement = {
      ...frame,
      phase: frame.phase ?? "steady",
      cpuMs: cleanStages(frame.cpuMs),
      gpuMs: cleanStages(frame.gpuMs),
      gpuFrameMs: cleanTime(frame.gpuFrameMs),
    };
    if (this.frames.length < this.capacity) this.frames.push(sample);
    else {
      this.frames[this.cursor] = sample;
      this.cursor = (this.cursor + 1) % this.capacity;
      this.discarded += 1;
    }
  }

  /** Attach a delayed hardware query to its original frame; never add a second frame sample. */
  attachGpuSample(timestampMs: number, gpuMs: StageDurations, gpuFrameMs?: number | null): boolean {
    if (!Number.isFinite(timestampMs)) return false;
    const frame = this.frames.find((item) => item.timestampMs === timestampMs);
    if (!frame) return false; // The bounded history may already have discarded it.
    frame.gpuMs = {
      ...frame.gpuMs,
      ...Object.fromEntries(
        Object.entries(gpuMs)
          .filter(([stage]) => (DIAGNOSTIC_STAGES as readonly string[]).includes(stage))
          .map(([stage, value]) => [stage, cleanTime(value)]),
      ),
    };
    if (gpuFrameMs !== undefined) frame.gpuFrameMs = cleanTime(gpuFrameMs);
    return true;
  }

  reset(): void {
    this.frames = [];
    this.cursor = 0;
    this.discarded = 0;
  }

  snapshot(): DiagnosticReport {
    const frames = this.cursor
      ? [...this.frames.slice(this.cursor), ...this.frames.slice(0, this.cursor)]
      : [...this.frames];
    const steady = frames.filter((frame) => frame.phase === "steady");
    const peak = (key: "allocatedBufferBytes" | "vertices" | "bricks" | "particles"): number | null => {
      const values = steady.map((frame) => cleanTime(frame[key])).filter((value): value is number => value !== null);
      return values.length ? Math.max(...values) : null;
    };
    return structuredClone({
      version: 1 as const,
      createdAt: new Date().toISOString(),
      environment: this.environment,
      retainedFrames: frames.length,
      discardedFrames: this.discarded,
      preparationFrames: frames.filter((frame) => frame.phase === "preparation").length,
      pausedFrames: frames.filter((frame) => frame.phase === "paused").length,
      frame: distribution(steady.map((frame) => frame.frameMs)),
      gpuFrame: distribution(steady.map((frame) => frame.gpuFrameMs)),
      cpu: Object.fromEntries(
        DIAGNOSTIC_STAGES.map((stage) => [stage, distribution(steady.map((frame) => frame.cpuMs?.[stage]))]),
      ) as Record<DiagnosticStage, Distribution>,
      gpu: Object.fromEntries(
        DIAGNOSTIC_STAGES.map((stage) => [stage, distribution(steady.map((frame) => frame.gpuMs?.[stage]))]),
      ) as Record<DiagnosticStage, Distribution>,
      peakAllocatedBufferBytes: peak("allocatedBufferBytes"),
      peakVertices: peak("vertices"),
      peakBricks: peak("bricks"),
      peakParticles: peak("particles"),
      frames,
    });
  }

  exportJSON(): string {
    return JSON.stringify(this.snapshot(), null, 2);
  }
}

/** Explicit opt-in avoids allocating measurement arrays in the normal experience. */
export function diagnosticsEnabled(search = globalThis.location?.search ?? ""): boolean {
  return new URLSearchParams(search).get("diagnostics") === "1";
}

export function browserEnvironment(
  settings: Record<string, unknown> = {},
  adapter: DiagnosticEnvironment["adapter"] = null,
): DiagnosticEnvironment {
  return {
    userAgent: globalThis.navigator?.userAgent ?? "unavailable",
    viewport: {
      width: globalThis.innerWidth ?? 0,
      height: globalThis.innerHeight ?? 0,
      dpr: globalThis.devicePixelRatio ?? 1,
    },
    adapter,
    settings: structuredClone(settings),
  };
}

/** CPU wall time only. Never reuse the result as a hardware GPU measurement. */
export function measureCPU<T>(durations: StageDurations, stage: DiagnosticStage, work: () => T): T {
  const started = performance.now();
  try {
    return work();
  } finally {
    durations[stage] = (durations[stage] ?? 0) + performance.now() - started;
  }
}
