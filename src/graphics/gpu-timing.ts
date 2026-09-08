import type { DiagnosticStage, StageDurations } from "../diagnostics/metrics.ts";

type Encoder = ReturnType<GPUDevice["createCommandEncoder"]>;
type ComputePass = ReturnType<Encoder["beginComputePass"]>;
type QuerySet = { destroy(): void };
type TimestampDevice = GPUDevice & { createQuerySet(descriptor: { type: "timestamp"; count: number; label: string }): QuerySet };
type TimestampEncoder = Encoder & { resolveQuerySet(querySet: QuerySet, first: number, count: number, destination: GPUBuffer, offset: number): void };
export interface GpuTimingSample { timestampMs: number; gpuMs: StageDurations }
const MAX_PAIRS = 16;
const QUERY_BYTES = MAX_PAIRS * 2 * 8;

/** Optional timestamp-query instrumentation. No feature support means no GPU allocations or invented values. */
export class GpuStageTimer {
  readonly enabled: boolean;
  lastError: string | null = null;
  private querySet: QuerySet | null = null;
  private resolveBuffer: GPUBuffer | null = null;
  private readback: GPUBuffer | null = null;
  private onSample: ((sample: GpuTimingSample) => void) | undefined;
  private frame: { timestampMs: number; stages: DiagnosticStage[]; incomplete: Set<DiagnosticStage> } | null = null;
  private pending: typeof this.frame = null;
  private reading: Promise<GpuTimingSample | null> | null = null;
  private lastSampleAt = -Infinity;
  private disposed = false;

  constructor(device: GPUDevice, onSample?: (sample: GpuTimingSample) => void) {
    this.onSample = onSample;
    const timestampDevice = device as TimestampDevice;
    const queryResolveUsage = typeof GPUBufferUsage === "undefined" ? undefined : (GPUBufferUsage as unknown as { QUERY_RESOLVE?: number }).QUERY_RESOLVE;
    this.enabled = device.features.has("timestamp-query") && typeof timestampDevice.createQuerySet === "function" && queryResolveUsage !== undefined;
    if (!this.enabled) return;
    try {
      this.querySet = timestampDevice.createQuerySet({ type: "timestamp", count: MAX_PAIRS * 2, label: "jelly diagnostic timestamps" });
      this.resolveBuffer = device.createBuffer({ size: QUERY_BYTES, usage: queryResolveUsage! | GPUBufferUsage.COPY_SRC, label: "jelly timestamp resolve" });
      this.readback = device.createBuffer({ size: QUERY_BYTES, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST, label: "jelly timestamp readback" });
    } catch (error) { this.dispose(); throw error; }
  }

  /** Sample at most 1 Hz. Calling again before a prior resolve/read cannot reuse live query slots. */
  beginFrame(timestampMs: number): boolean {
    if (!this.enabled || this.disposed || this.pending || this.reading || !Number.isFinite(timestampMs)) return false;
    if (this.frame) this.frame = null; // The prior frame contained no encoded resolve; discard it explicitly.
    if (timestampMs < this.lastSampleAt) this.lastSampleAt = -Infinity;
    if (timestampMs - this.lastSampleAt < 1000) return false;
    this.frame = { timestampMs, stages: [], incomplete: new Set() };
    return true;
  }

  beginPass(encoder: Encoder, stage: DiagnosticStage): ComputePass {
    if (!this.frame || !this.querySet || this.disposed) return encoder.beginComputePass();
    if (this.frame.stages.length >= MAX_PAIRS) {
      this.frame.incomplete.add(stage);
      return encoder.beginComputePass();
    }
    const index = this.frame.stages.length * 2;
    this.frame.stages.push(stage);
    const begin = encoder.beginComputePass as (descriptor: unknown) => ComputePass;
    return begin.call(encoder, { label: `timed ${stage}`, timestampWrites: {
      querySet: this.querySet, beginningOfPassWriteIndex: index, endOfPassWriteIndex: index + 1,
    } });
  }

  /** Encode after all passes and before queue.submit. `read()` must be called only after submitting. */
  resolve(encoder: Encoder): boolean {
    if (!this.frame || !this.querySet || !this.resolveBuffer || !this.readback || this.disposed) return false;
    if (!this.frame.stages.length) { this.frame = null; return false; }
    const count = this.frame.stages.length * 2;
    (encoder as TimestampEncoder).resolveQuerySet(this.querySet, 0, count, this.resolveBuffer, 0);
    encoder.copyBufferToBuffer(this.resolveBuffer, 0, this.readback, 0, count * 8);
    this.pending = this.frame;
    this.frame = null;
    this.lastSampleAt = this.pending.timestampMs;
    return true;
  }

  async read(): Promise<GpuTimingSample | null> {
    if (this.reading) return this.reading;
    const pending = this.pending, readback = this.readback;
    if (!pending || !readback || this.disposed) return null;
    this.reading = (async () => {
      try {
        await readback.mapAsync(GPUMapMode.READ);
        if (this.disposed) return null;
        const queries = new BigUint64Array(readback.getMappedRange());
        const gpuMs: StageDurations = {};
        pending.stages.forEach((stage, index) => {
          const start = queries[index * 2], end = queries[index * 2 + 1];
          if (end < start || pending.incomplete.has(stage)) { gpuMs[stage] = null; return; }
          if (gpuMs[stage] === null) return;
          // WebGPU timestamp values are nanoseconds, converted only after subtracting integer timestamps.
          const elapsed = Number(end - start) / 1_000_000;
          gpuMs[stage] = Number.isFinite(elapsed) ? (gpuMs[stage] ?? 0) + elapsed : null;
        });
        pending.incomplete.forEach((stage) => { gpuMs[stage] = null; });
        const sample = { timestampMs: pending.timestampMs, gpuMs };
        this.onSample?.(sample);
        return sample;
      } catch (error) {
        if (!this.disposed) this.lastError = error instanceof Error ? error.message : String(error);
        return null;
      } finally {
        try { readback.unmap(); } catch { /* Device loss or destruction while pending. */ }
        this.pending = null; this.reading = null;
      }
    })();
    return this.reading;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.querySet?.destroy(); this.resolveBuffer?.destroy(); this.readback?.destroy();
    this.querySet = null; this.resolveBuffer = null; this.readback = null; this.frame = null;
  }
}
