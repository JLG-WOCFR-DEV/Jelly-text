export function exportDimensions(size: 1080 | 2160, ratio: number): { width: number; height: number } {
  if (![1080, 2160].includes(size) || !Number.isFinite(ratio) || ratio < 0.25 || ratio > 4)
    throw new Error("Dimensions d’export invalides.");
  return ratio >= 1
    ? { width: size, height: Math.round(size / ratio) }
    : { width: Math.round(size * ratio), height: size };
}
