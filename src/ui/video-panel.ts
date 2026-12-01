import type { AppCommand, AppState, CommandResult } from "../app/index.ts";
import {
  startVideoRecording,
  videoExtension,
  VIDEO_MAX_SECONDS,
  type VideoPorts,
  type VideoRecording,
} from "../services/video.ts";
import { bindSceneIsolation, createButton, el } from "./controls.ts";

/**
 * Export → Vidéo starts a live recording of the canvas. The settings close so the scene is visible,
 * and a small pill keeps the time and the stop button; the interface never appears in the video.
 */
export function mountVideoPanel(options: {
  canvas: () => HTMLCanvasElement | null;
  run: (command: AppCommand) => Promise<CommandResult>;
  onShare: (blob: Blob, filename: string, trigger: HTMLElement) => void;
  onReady?: () => void;
  onRecordingChange?: (active: boolean) => void;
  onError?: (error: unknown) => void;
  ports?: VideoPorts;
}) {
  const element = el("section", "video-panel");
  element.dataset.testid = "video-panel";
  element.append(
    el("h3", undefined, "Vidéo"),
    el(
      "p",
      "control-hint",
      `Filme la scène telle que tu la vois, jusqu’à ${VIDEO_MAX_SECONDS} s. L’interface n’apparaît pas dans la vidéo.`,
    ),
  );
  const start = createButton("Filmer la scène", () => begin(), options.onError);
  start.dataset.testid = "video-record";
  const status = el("p", "control-hint");
  status.dataset.testid = "video-status";
  status.setAttribute("role", "status");
  element.append(start, status);

  const pill = el("div", "video-pill");
  pill.dataset.testid = "video-pill";
  pill.hidden = true;
  const dot = el("span", "video-dot");
  dot.setAttribute("aria-hidden", "true");
  const time = el("span", "video-time");
  time.setAttribute("role", "timer");
  const stop = createButton("Arrêter", () => finish(), options.onError);
  stop.dataset.testid = "video-stop";
  pill.append(dot, time, stop);
  const isolate = bindSceneIsolation(pill);

  let recording: VideoRecording | null = null;
  let ticker: ReturnType<typeof setInterval> | null = null;
  let busy = false;
  let disposed = false;
  const paint = () => {
    const live = !!recording;
    pill.hidden = !live;
    start.disabled = live || busy;
    if (recording) time.textContent = `${recording.elapsed().toFixed(1).replace(".", ",")} s / ${VIDEO_MAX_SECONDS} s`;
  };
  const save = (blob: Blob, type: string) => {
    if (disposed) return;
    options.onShare(blob, `jelly-video.${videoExtension(type)}`, start);
    options.onReady?.();
    status.textContent = `Vidéo prête · ${(blob.size / 1_000_000).toFixed(1).replace(".", ",")} Mo`;
  };
  const clear = () => {
    if (ticker !== null) clearInterval(ticker);
    ticker = null;
    recording = null;
    options.onRecordingChange?.(false);
    paint();
  };

  async function begin(): Promise<void> {
    if (recording || busy) return;
    const canvas = options.canvas();
    if (!canvas) {
      status.textContent = "La scène n’est pas encore prête.";
      return;
    }
    try {
      let current: VideoRecording | null = null;
      current = startVideoRecording(
        canvas,
        {
          videoBitsPerSecond: document.documentElement.dataset.glass === "lite" ? 3_000_000 : undefined,
          onAutoStop: (blob) => {
            save(blob, current!.type);
            clear();
          },
        },
        options.ports,
      );
      recording = current;
      options.onRecordingChange?.(true);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : String(error);
      return;
    }
    status.textContent = "Enregistrement en cours…";
    ticker = setInterval(paint, 200);
    paint();
    await options.run({ type: "openPanel", panel: null });
  }
  async function finish(): Promise<void> {
    const current = recording;
    if (!current) return;
    clear();
    try {
      save(await current.stop(), current.type);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : String(error);
    }
  }
  paint();
  return {
    element,
    pill,
    isRecording: () => !!recording,
    render(state: Readonly<AppState>): void {
      busy = state.simulation.status === "busy";
      paint();
    },
    dispose(): void {
      disposed = true;
      recording?.cancel();
      clear();
      isolate();
      pill.remove();
      element.remove();
    },
  };
}
