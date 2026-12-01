import { startVideoRecording, videoExtension, videoType, VIDEO_MAX_SECONDS } from "../src/services/video.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
let tracksStopped = 0,
  timers: (() => void)[] = [],
  clock = 0;
const stream = {
  getTracks: () => [
    {
      stop: () => {
        tracksStopped++;
      },
    },
  ],
} as unknown as MediaStream;
const canvas = {
  captureStream: (fps?: number) => {
    assert(fps === 30, "the scene is filmed at 30 images per second");
    return stream;
  },
};
class FakeRecorder {
  static supported = ["video/webm;codecs=vp8", "video/webm"];
  static isTypeSupported(type: string) {
    return FakeRecorder.supported.includes(type);
  }
  state: "inactive" | "recording" = "inactive";
  mimeType: string;
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  static last: FakeRecorder;
  static bits: number | undefined;
  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    FakeRecorder.bits = options?.videoBitsPerSecond;
    this.mimeType = options!.mimeType!;
    FakeRecorder.last = this;
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array(4096)]) } as BlobEvent);
    this.onstop?.();
  }
}
const ports = {
  MediaRecorder: FakeRecorder as never,
  now: () => clock,
  setTimeout: (callback: () => void) => {
    timers.push(callback);
    return timers.length;
  },
  clearTimeout: () => {
    timers = [];
  },
};

assert(
  videoType((type) => type === "video/webm") === "video/webm" && videoType(() => false) === null,
  "the first encodable container is chosen",
);
assert(
  videoExtension("video/mp4;codecs=avc1") === "mp4" && videoExtension("video/webm;codecs=vp9") === "webm",
  "the file extension follows the container",
);
const recording = startVideoRecording(canvas, {}, ports);
assert(FakeRecorder.bits === 6_000_000, "absent bitrate retains the 6 Mbit/s default");
assert(recording.type === "video/webm;codecs=vp8", "VP9 missing, VP8 WebM is used");
clock = 3200;
assert(Math.abs(recording.elapsed() - 3.2) < 1e-9, "elapsed time is reported in seconds");
const blob = await recording.stop();
assert(
  blob.size === 4096 && blob.type === "video/webm" && tracksStopped === 1,
  "stopping returns the video and releases the camera stream",
);

let auto: Blob | null = null;
timers = [];
startVideoRecording(
  canvas,
  {
    onAutoStop: (value) => {
      auto = value;
    },
  },
  ports,
);
assert(timers.length === 1, `a ${VIDEO_MAX_SECONDS} s limit is armed`);
timers[0]!();
await flush();
assert(auto && (auto as Blob).size === 4096, "the limit stops and delivers the video by itself");

const cancelled = startVideoRecording(canvas, {}, ports);
cancelled.cancel();
await flush();
assert(FakeRecorder.last.state === "inactive", "cancel stops the recorder without delivering");
const eco = startVideoRecording(canvas, { videoBitsPerSecond: 3_000_000 }, ports);
assert(Number(FakeRecorder.bits) === 3_000_000, "Eco bitrate reaches MediaRecorder");
await eco.stop();
const custom = startVideoRecording(canvas, { videoBitsPerSecond: 4_000_000 }, ports);
assert(Number(FakeRecorder.bits) === 4_000_000, "explicit custom bitrate passes through unchanged");
await custom.stop();
let refused = "";
try {
  startVideoRecording({ captureStream: undefined as never }, {}, ports);
} catch (error) {
  refused = String(error);
}
assert(refused.includes("navigateur"), "a canvas that cannot be filmed says so");
FakeRecorder.supported = [];
try {
  startVideoRecording(canvas, {}, ports);
  refused = "";
} catch (error) {
  refused = String(error);
}
assert(refused.includes("format"), "no encodable format says so");
console.log(`verify-video: ${assertions} assertions passed`);
