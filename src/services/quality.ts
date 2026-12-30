export type QualityMode = "auto" | "eco" | "balanced" | "high";
export interface RenderQuality {
  pixelBudget: number;
  causticSize: 256 | 512 | 1024;
}

export interface HardwareAdapterHints {
  vendor?: string;
  architecture?: string;
  device?: string;
  description?: string;
  isFallbackAdapter?: boolean;
}

export interface HardwareQualityHints {
  adapter?: HardwareAdapterHints | null;
  deviceMemoryGb?: number;
  hardwareConcurrency?: number;
  coarsePointer?: boolean;
  screenWidth?: number;
  screenHeight?: number;
}

const SOFTWARE_ADAPTER_RE = /swiftshader|llvmpipe|softpipe|lavapipe|microsoft basic render|\bwarp\b|software|\bcpu\b/i;
const INTEGRATED_LOW_POWER_ADAPTER_RE =
  /\bintel\b.*(?:uhd|hd graphics|iris|gma|celeron|pentium|gen-?(?:7|8|9|11|12lp))|\b(?:uhd|hd)\s+graphics\b|\bmali\b|\bpowervr\b|\bvideocore\b|\badreno\b|radeon.*vega\s*[368]\b|radeon\s+graphics\b/i;

export function isConstrainedHardware(hints?: HardwareQualityHints | null): boolean {
  if (!hints) return false;
  if (hints.adapter) {
    if (hints.adapter.isFallbackAdapter) return true;
    const text = [hints.adapter.vendor, hints.adapter.architecture, hints.adapter.device, hints.adapter.description]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ");
    if (text && (SOFTWARE_ADAPTER_RE.test(text) || INTEGRATED_LOW_POWER_ADAPTER_RE.test(text))) return true;
  }
  if (typeof hints.deviceMemoryGb === "number" && Number.isFinite(hints.deviceMemoryGb) && hints.deviceMemoryGb > 0) {
    if (hints.deviceMemoryGb <= 4) return true;
  }
  if (
    typeof hints.hardwareConcurrency === "number" &&
    Number.isFinite(hints.hardwareConcurrency) &&
    hints.hardwareConcurrency > 0
  ) {
    if (hints.hardwareConcurrency <= 4) return true;
  }
  if (hints.coarsePointer) return true;
  if (
    typeof hints.screenWidth === "number" &&
    typeof hints.screenHeight === "number" &&
    Number.isFinite(hints.screenWidth) &&
    Number.isFinite(hints.screenHeight) &&
    hints.screenWidth > 0 &&
    hints.screenHeight > 0
  ) {
    const shortEdge = Math.min(hints.screenWidth, hints.screenHeight);
    const longEdge = Math.max(hints.screenWidth, hints.screenHeight);
    if (shortEdge <= 500 || longEdge <= 900) return true;
  }
  return false;
}

export function detectHardwareQualityHints(adapter?: HardwareAdapterHints | null): HardwareQualityHints {
  const hints: HardwareQualityHints = {};
  if (adapter) hints.adapter = adapter;
  if (typeof window === "undefined") return hints;
  const nav = globalThis.navigator as (Navigator & { deviceMemory?: number }) | undefined;
  if (nav) {
    if (typeof nav.deviceMemory === "number" && Number.isFinite(nav.deviceMemory))
      hints.deviceMemoryGb = nav.deviceMemory;
    if (typeof nav.hardwareConcurrency === "number" && Number.isFinite(nav.hardwareConcurrency))
      hints.hardwareConcurrency = nav.hardwareConcurrency;
  }
  if (typeof window.matchMedia === "function") {
    hints.coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  }
  const screenWidth = window.screen?.width || window.innerWidth;
  const screenHeight = window.screen?.height || window.innerHeight;
  if (Number.isFinite(screenWidth) && screenWidth > 0 && Number.isFinite(screenHeight) && screenHeight > 0) {
    hints.screenWidth = screenWidth;
    hints.screenHeight = screenHeight;
  }
  return hints;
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
  private initialAutoLevel: number;
  private level: number;
  private windowStart: number | null = null;
  private samples: number[] = [];
  private slowWindows = 0;
  private fastWindows = 0;
  private lastChange = -Infinity;

  constructor(mode: QualityMode = "auto", hardware?: HardwareQualityHints | null) {
    this.mode = mode;
    this.initialAutoLevel = isConstrainedHardware(hardware) ? AUTO_LEVELS.length - 1 : 0;
    this.level = this.mode === "auto" ? this.initialAutoLevel : 0;
  }

  applyHardwareHints(hardware: HardwareQualityHints | null): RenderQuality | null {
    this.initialAutoLevel = isConstrainedHardware(hardware) ? AUTO_LEVELS.length - 1 : 0;
    if (this.mode !== "auto" || this.level >= this.initialAutoLevel) return null;
    this.level = this.initialAutoLevel;
    this.resetMeasurements();
    this.lastChange = -Infinity;
    return this.getSettings();
  }

  getSettings(): RenderQuality {
    return { ...(this.mode === "auto" ? AUTO_LEVELS[this.level] : QUALITY_PROFILES[this.mode]) };
  }

  setMode(mode: QualityMode): RenderQuality {
    if (!["auto", "eco", "balanced", "high"].includes(mode)) throw new Error("Invalid quality mode");
    this.mode = mode;
    this.level = mode === "auto" ? this.initialAutoLevel : 0;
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
    // Below 20 fps (> 50 ms median frame time), step down faster instead of waiting ~12 s.
    const severe = median > 50;
    this.slowWindows = p95 > 22 ? this.slowWindows + 1 : 0;
    // A 60 Hz callback clock has scheduling jitter even with ample render
    // headroom. Require both a healthy typical cadence and a bounded tail;
    // simply relaxing p95 would also promote a consistently slower 55 Hz scene.
    this.fastWindows = median < 17.5 && p95 < 18.5 ? this.fastWindows + 1 : 0;
    const cooldownMs = severe ? 3_000 : 6_000;
    if (nowMs - this.lastChange < cooldownMs) return null;
    let next = this.level;
    if (severe || this.slowWindows >= 2) next = Math.min(AUTO_LEVELS.length - 1, this.level + 1);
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
