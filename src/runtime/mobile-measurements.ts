import type { EngineHost } from "../engines/host.ts";
import type { SceneDocument } from "../app/types.ts";
import type { DiagnosticEnvironment } from "../diagnostics/metrics.ts";
import {
  AdaptiveQualityController,
  resolvedQuality,
  type QualityMode,
  type RenderQuality,
} from "../services/quality.ts";
import { measureMobile, type MobileMeasurementProgress, type MobileDecor } from "../services/mobile-measurements.ts";

type MobileRuntimePorts = {
  host: Pick<EngineHost, "hybrid" | "metrics">;
  prepare: (scene: SceneDocument) => Promise<void>;
  render: () => void;
  advanceTime: (seconds: number) => void;
  nextFrame: (signal: AbortSignal) => Promise<number>;
  environment: () => DiagnosticEnvironment;
  quality: AdaptiveQualityController;
  applyQuality: (quality: RenderQuality) => void;
  reduced: () => boolean;
};

export async function runMobileMeasurements(
  ports: MobileRuntimePorts,
  mode: QualityMode,
  progress: (state: MobileMeasurementProgress) => void,
  signal: AbortSignal,
  decor?: MobileDecor,
) {
  const visibility = new AbortController();
  const onVisibility = () => {
    if (document.hidden) visibility.abort(new DOMException("Onglet masqué", "AbortError"));
  };
  document.addEventListener("visibilitychange", onVisibility);
  try {
    return await measureMobile(
      {
        prepare: async (scene) => {
          await ports.prepare(scene);
          ports.applyQuality(ports.quality.getSettings());
        },
        nextFrame: ports.nextFrame,
        environment: ports.environment,
        quality: () => ({
          mode,
          effective: resolvedQuality(mode, ports.quality.getSettings()),
          render: ports.quality.getSettings(),
        }),
        hidden: () => document.hidden,
        createdAt: () => new Date().toISOString(),
        reducedMotion: ports.reduced,
        tick: (seconds, frameMs, now) => {
          if (!ports.host.hybrid) throw new Error("Le banc de mesure nécessite le moteur hybride.");
          const step = ports.host.hybrid.stepInteractive(seconds, null);
          ports.advanceTime(step.simulatedSeconds);
          const changed = ports.quality.observe(frameMs, now);
          if (changed) ports.applyQuality(changed);
          ports.render();
          const error = ports.host.metrics()?.error;
          if (error) throw new Error(error);
        },
      },
      mode,
      progress,
      AbortSignal.any([signal, visibility.signal]),
      decor,
    );
  } finally {
    document.removeEventListener("visibilitychange", onVisibility);
  }
}
