export type QualityMode = "auto" | "eco" | "balanced" | "high";
export interface RenderQuality {
  pixelBudget: number;
  causticSize: 256 | 512 | 1024;
}

export const QUALITY_PROFILES: Readonly<Record<Exclude<QualityMode, "auto">, Readonly<RenderQuality>>> = Object.freeze({
  eco: Object.freeze({ pixelBudget: 1_000_000, causticSize: 256 }),
  balanced: Object.freeze({ pixelBudget: 2_000_000, causticSize: 512 }),
  high: Object.freeze({ pixelBudget: 4_000_000, causticSize: 1024 }),
});

const AUTO_LEVELS: readonly RenderQuality[] = [
  QUALITY_PROFILES.balanced,
  { pixelBudget: 2_000_000, causticSize: 256 },
  QUALITY_PROFILES.eco,
];

/** Only render cost is adapted. There is deliberately no physics setting in this API. */
export class AdaptiveQualityController {
  private mode: QualityMode;
  private level = 0;
  private windowStart: number | null = null;
  private samples: number[] = [];
  private slowWindows = 0;
  private fastWindows = 0;
  private lastChange = -Infinity;

  constructor(mode: QualityMode = "auto") {
    this.mode = mode;
  }

  getSettings(): RenderQuality {
    return { ...(this.mode === "auto" ? AUTO_LEVELS[this.level] : QUALITY_PROFILES[this.mode]) };
  }

  setMode(mode: QualityMode): RenderQuality {
    if (!["auto", "eco", "balanced", "high"].includes(mode)) throw new Error("Invalid quality mode");
    this.mode = mode;
    this.level = 0;
    this.resetMeasurements();
    this.lastChange = -Infinity;
    return this.getSettings();
  }

  resetMeasurements(): void {
    this.windowStart = null;
    this.samples = [];
    this.slowWindows = 0;
    this.fastWindows = 0;
  }

  observe(
    frameMs: number,
    nowMs: number,
    options: { benchmark?: boolean; preparation?: boolean; hidden?: boolean } = {},
  ): RenderQuality | null {
    if (this.mode !== "auto" || options.benchmark || options.preparation || options.hidden) {
      this.resetMeasurements();
      return null;
    }
    if (!Number.isFinite(frameMs) || frameMs <= 0 || !Number.isFinite(nowMs)) return null;
    // A hidden tab or discontinuous clock must not be mistaken for sustained GPU load.
    if (this.windowStart === null || nowMs < this.windowStart || nowMs - this.windowStart > 10_000) {
      this.resetMeasurements();
      this.windowStart = nowMs;
    }
    this.samples.push(frameMs);
    if (nowMs - this.windowStart < 3_000) return null;
    const sorted = this.samples.sort((a, b) => a - b);
    const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)];
    const median = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
    this.samples = [];
    this.windowStart = nowMs;
    this.slowWindows = p95 > 22 ? this.slowWindows + 1 : 0;
    // A 60 Hz callback clock has scheduling jitter even with ample render
    // headroom. Require both a healthy typical cadence and a bounded tail;
    // simply relaxing p95 would also promote a consistently slower 55 Hz scene.
    this.fastWindows = median < 17.5 && p95 < 18.5 ? this.fastWindows + 1 : 0;
    if (nowMs - this.lastChange < 6_000) return null;
    let next = this.level;
    if (this.slowWindows >= 2) next = Math.min(AUTO_LEVELS.length - 1, this.level + 1);
    else if (this.fastWindows >= 5) next = Math.max(0, this.level - 1);
    if (next === this.level) return null;
    this.level = next;
    this.lastChange = nowMs;
    this.slowWindows = this.fastWindows = 0;
    return this.getSettings();
  }
}

export function renderPixelRatio(width: number, height: number, deviceRatio: number, pixelBudget: number): number {
  if (![width, height, deviceRatio, pixelBudget].every((value) => Number.isFinite(value) && value > 0)) return 1;
  return Math.min(deviceRatio, Math.sqrt(pixelBudget / (width * height)));
}

/** Auto follows the adapted budgets; a missing sample stays at balanced, never invented as high. */
export function resolvedQuality(
  quality: QualityMode,
  settings?: Pick<RenderQuality, "pixelBudget" | "causticSize">,
): Exclude<QualityMode, "auto"> {
  if (quality === "eco" || quality === "balanced" || quality === "high") return quality;
  if (!settings) return "balanced";
  if (settings.pixelBudget <= QUALITY_PROFILES.eco.pixelBudget) return "eco";
  if (settings.causticSize <= 256) return "eco";
  if (settings.pixelBudget >= QUALITY_PROFILES.high.pixelBudget) return "high";
  return "balanced";
}
