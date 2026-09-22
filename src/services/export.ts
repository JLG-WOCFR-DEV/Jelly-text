import { checkAbort } from "./comparison.ts";
import { ReplayClock } from "./recording.ts";
import type { RecordedClip, ReplayAdapter } from "./recording.ts";

export interface FrameCaptureEngine<Scene> extends ReplayAdapter {
  /** Work on a dedicated prepared scene. Dispose must restore any borrowed interactive resources. */
  prepare(scene: Scene, signal: AbortSignal): Promise<void>;
  capture(options: { width: number; height: number; atMs: number; signal: AbortSignal }): Promise<Blob>;
  dispose(): void | Promise<void>;
}
export interface ExportedFrame { index: number; atMs: number; filename: string; png: Blob }
export interface FrameSequenceManifest {
  format: "jelly-png-sequence";
  version: 1;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  frameCount: number;
  filenamePattern: "frame-000000.png";
  loop: false;
  /** Present only on the mute wood extract. Still a PNG sequence, never a video file. */
  medium?: "png-sequence";
  note?: string;
  sceneId?: string;
}
export interface FrameSequenceSink {
  /** Await writing to avoid buffering a full high-resolution animation in memory. */
  writeFrame(frame: ExportedFrame, signal: AbortSignal): Promise<void>;
  complete(manifest: FrameSequenceManifest): Promise<void>;
  /** Mark/remove partial output. Cancellation is never reported as a completed sequence. */
  abort(reason: unknown): Promise<void>;
}
export interface FrameExportOptions<Scene> {
  clip: RecordedClip<Scene>;
  width: number;
  height: number;
  fps?: number;
  createEngine(): FrameCaptureEngine<Scene>;
  sink: FrameSequenceSink;
  signal?: AbortSignal;
  onProgress?(progress: { completedFrames: number; totalFrames: number; atMs: number }): void;
  annotation?: Pick<FrameSequenceManifest, "medium" | "note" | "sceneId">;
}

/** No wall-clock waits and no frame dropping. Encoding speed cannot change simulated duration. */
export class FrameSequenceExporter {
  private exporting = false;
  get busy(): boolean { return this.exporting; }

  async export<Scene>(options: FrameExportOptions<Scene>): Promise<FrameSequenceManifest> {
    if (this.exporting) throw new Error("An animation export is already running");
    const fps = options.fps ?? 30;
    if (![options.width, options.height].every((value) => Number.isInteger(value) && value > 0 && value <= 8192)
      || !Number.isInteger(fps) || fps < 1 || fps > 120) throw new Error("Invalid frame export dimensions or frame rate");
    if (!Number.isFinite(options.clip.durationMs) || options.clip.durationMs < 0 || options.clip.durationMs > 120_000) {
      throw new Error("Invalid animation duration");
    }
    this.exporting = true;
    const signal = options.signal ?? new AbortController().signal;
    // Include t=0 and exact final state. Consumers use per-frame timestamps for a partial final interval.
    const frameCount = Math.ceil(options.clip.durationMs * fps / 1000) + 1;
    const manifest: FrameSequenceManifest = {
      format: "jelly-png-sequence", version: 1, width: options.width, height: options.height,
      fps, durationMs: options.clip.durationMs, frameCount, filenamePattern: "frame-000000.png", loop: false,
      ...options.annotation,
    };
    let engine: FrameCaptureEngine<Scene> | null = null;
    let failure: unknown;
    try {
      checkAbort(signal);
      engine = options.createEngine();
      await engine.prepare(structuredClone(options.clip.scene), signal);
      checkAbort(signal);
      const replay = new ReplayClock(options.clip, engine);
      for (let index = 0; index < frameCount; index += 1) {
        checkAbort(signal);
        const atMs = Math.min(options.clip.durationMs, index * 1000 / fps);
        await replay.advanceTo(atMs, signal);
        const png = await engine.capture({ width: options.width, height: options.height, atMs, signal });
        checkAbort(signal);
        if (png.type !== "image/png" || png.size === 0) throw new Error("Frame capture returned an empty or non-PNG image");
        await options.sink.writeFrame({ index, atMs, filename: `frame-${String(index).padStart(6, "0")}.png`, png }, signal);
        checkAbort(signal);
        options.onProgress?.({ completedFrames: index + 1, totalFrames: frameCount, atMs });
      }
    } catch (error) { failure = error; }
    finally {
      if (engine) {
        try { await engine.dispose(); }
        catch (error) { failure = error; }
      }
    }
    try {
      checkAbort(signal);
      if (failure) throw failure;
      await options.sink.complete(manifest);
      checkAbort(signal);
      return manifest;
    } catch (error) {
      try { await options.sink.abort(error); }
      catch (abortError) { throw new AggregateError([error, abortError], "Export failed and partial output could not be cleaned up"); }
      throw error;
    } finally { this.exporting = false; }
  }
}
