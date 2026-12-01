export interface AnimationExportResult {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  frameCount: number;
}

/** Read proof of completion from the export service, never from elapsed UI time. */
export function animationExportResult(value: unknown): AnimationExportResult | null {
  if (!value || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  if (
    result.cancelled ||
    !(result.blob instanceof Blob) ||
    result.blob.type !== "application/zip" ||
    result.blob.size === 0
  )
    return null;
  if (!result.manifest || typeof result.manifest !== "object") return null;
  const manifest = result.manifest as Record<string, unknown>;
  if (
    manifest.format !== "jelly-png-sequence" ||
    manifest.version !== 1 ||
    manifest.filenamePattern !== "frame-000000.png" ||
    manifest.loop !== false
  )
    return null;
  const { width, height, fps, durationMs, frameCount } = manifest;
  const dimension = (number: unknown): number is number =>
    typeof number === "number" && Number.isInteger(number) && number > 0 && number <= 8192;
  if (
    !dimension(width) ||
    !dimension(height) ||
    typeof fps !== "number" ||
    !Number.isInteger(fps) ||
    fps < 1 ||
    fps > 120
  )
    return null;
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0 || durationMs > 120_000)
    return null;
  if (
    typeof frameCount !== "number" ||
    !Number.isInteger(frameCount) ||
    frameCount !== Math.ceil((durationMs * fps) / 1000) + 1
  )
    return null;
  return {
    blob: result.blob,
    filename: typeof result.filename === "string" && result.filename.trim() ? result.filename : "jelly-animation.zip",
    width,
    height,
    fps,
    durationMs,
    frameCount,
  };
}
