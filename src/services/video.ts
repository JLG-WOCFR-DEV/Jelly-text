/** Live video of the scene: what the player sees on the canvas, encoded by the browser. */
export const VIDEO_MAX_SECONDS = 15;
export const VIDEO_FPS = 30;
const TYPES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"] as const;

type Recorder = Pick<MediaRecorder, "start" | "stop" | "state" | "mimeType"> & {
  ondataavailable: ((event: BlobEvent) => void) | null;
  onstop: (() => void) | null;
  onerror: ((event: Event) => void) | null;
};
export type VideoPorts = {
  MediaRecorder?: {
    new (stream: MediaStream, options?: MediaRecorderOptions): Recorder;
    isTypeSupported(type: string): boolean;
  };
  now?: () => number;
  setTimeout?: (callback: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
};

/** First container this browser can encode, or null. */
export function videoType(isTypeSupported: (type: string) => boolean): string | null {
  return (
    TYPES.find((type) => {
      try {
        return isTypeSupported(type);
      } catch {
        return false;
      }
    }) ?? null
  );
}

export function videoExtension(type: string): "webm" | "mp4" {
  return type.startsWith("video/mp4") ? "mp4" : "webm";
}

export type VideoRecording = { readonly type: string; elapsed(): number; stop(): Promise<Blob>; cancel(): void };

/** Starts recording; stops by itself after `maxSeconds`. Throws a readable error when the browser cannot. */
export function startVideoRecording(
  canvas: Pick<HTMLCanvasElement, "captureStream">,
  options: { maxSeconds?: number; fps?: number; videoBitsPerSecond?: number; onAutoStop?: (blob: Blob) => void } = {},
  ports: VideoPorts = {},
): VideoRecording {
  const Recorder = ports.MediaRecorder ?? (globalThis as { MediaRecorder?: VideoPorts["MediaRecorder"] }).MediaRecorder;
  if (!Recorder || typeof canvas.captureStream !== "function")
    throw new Error("Ce navigateur ne sait pas filmer la scène. Essaie Chrome ou Edge récents.");
  const type = videoType((value) => Recorder.isTypeSupported(value));
  if (!type) throw new Error("Aucun format vidéo n’est disponible dans ce navigateur.");
  const now = ports.now ?? (() => performance.now()),
    later = ports.setTimeout ?? ((callback, ms) => setTimeout(callback, ms)),
    cancelTimer = ports.clearTimeout ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const stream = canvas.captureStream(options.fps ?? VIDEO_FPS);
  const recorder = new Recorder(stream, {
    mimeType: type,
    videoBitsPerSecond: options.videoBitsPerSecond ?? 6_000_000,
  });
  const chunks: Blob[] = [],
    started = now();
  let settle: ((blob: Blob) => void) | null = null,
    fail: ((error: Error) => void) | null = null,
    cancelled = false;
  const finished = new Promise<Blob>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  void finished.catch(() => undefined);
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  recorder.onerror = () => fail?.(new Error("L’enregistrement vidéo s’est interrompu."));
  recorder.onstop = () => {
    stream.getTracks().forEach((track) => track.stop());
    if (cancelled) {
      fail?.(new Error("Enregistrement annulé."));
      return;
    }
    const blob = new Blob(chunks, { type: type.split(";")[0] });
    if (!blob.size) fail?.(new Error("La vidéo est vide : la scène n’a pas été dessinée pendant l’enregistrement."));
    else settle?.(blob);
  };
  recorder.start(250);
  const stopNow = () => {
    if (recorder.state !== "inactive") recorder.stop();
    return finished;
  };
  const timer = later(
    () => {
      void stopNow().then(
        (blob) => options.onAutoStop?.(blob),
        () => undefined,
      );
    },
    (options.maxSeconds ?? VIDEO_MAX_SECONDS) * 1000,
  );
  return {
    type,
    elapsed: () => Math.max(0, (now() - started) / 1000),
    stop: () => {
      cancelTimer(timer);
      return stopNow();
    },
    cancel: () => {
      cancelTimer(timer);
      cancelled = true;
      void stopNow().catch(() => undefined);
    },
  };
}
