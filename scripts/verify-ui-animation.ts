import { installMiniDom } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createJellyApp,
  createMockApp,
  MockJellyRuntime,
  type CommandResult,
  type EngineCapabilities,
  type EngineMode,
} from "../src/app/index.ts";
import { mountAnimationPanel } from "../src/ui/animation-panel.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const ANIMATION_COMMANDS = [
  "startRecording",
  "stopRecording",
  "playRecording",
  "stopPlayback",
  "rewindRecording",
  "exportAnimation",
  "cancelOperation",
] as const;

function zipPayload(durationMs = 1000, fps = 30): { blob: Blob; filename: string; manifest: Record<string, unknown> } {
  const frameCount = Math.ceil((durationMs * fps) / 1000) + 1;
  return {
    blob: new Blob(["zip-bytes"], { type: "application/zip" }),
    filename: "jelly-animation.zip",
    manifest: {
      format: "jelly-png-sequence",
      version: 1,
      filenamePattern: "frame-000000.png",
      loop: false,
      width: 1080,
      height: 1080,
      fps,
      durationMs,
      frameCount,
    },
  };
}

class RecordingRuntime extends MockJellyRuntime {
  recording = false;
  playing = false;
  clip: { durationMs: number } | null = null;
  sceneChanged = false;
  hangPlay = false;
  hangExport = false;
  invalidExport = false;
  pendingPlay: ((result: CommandResult) => void) | null = null;
  pendingExport: ((result: CommandResult) => void) | null = null;
  lastExport: { size: number; fps: number } | null = null;
  override getCapabilities(engine: EngineMode): EngineCapabilities {
    const capabilities = super.getCapabilities(engine);
    return { ...capabilities, commands: [...capabilities.commands, ...ANIMATION_COMMANDS] };
  }
  override perform(command: Parameters<MockJellyRuntime["perform"]>[0]): CommandResult | Promise<CommandResult> {
    if (command.type === "startRecording") {
      if (this.recording || this.playing)
        return { ok: false, code: "busy", message: "Arrête la lecture ou l’enregistrement en cours." };
      this.recording = true;
      return { ok: true };
    }
    if (command.type === "stopRecording") {
      if (!this.recording) return { ok: false, code: "invalid-value", message: "Aucun enregistrement en cours." };
      this.recording = false;
      this.clip = { durationMs: 1200 };
      return { ok: true, data: { clip: this.clip } };
    }
    if (command.type === "playRecording") {
      if (!this.clip) return { ok: false, code: "invalid-value", message: "Enregistre une séquence avant de la lire." };
      if (this.hangPlay) {
        this.playing = true;
        return new Promise((resolve) => {
          this.pendingPlay = resolve;
        });
      }
      return { ok: true, data: { completed: true } };
    }
    if (command.type === "stopPlayback") {
      this.playing = false;
      this.pendingPlay?.({ ok: true, data: { cancelled: true } });
      this.pendingPlay = null;
      return { ok: true };
    }
    if (command.type === "rewindRecording") {
      if (!this.clip) return { ok: false, code: "invalid-value", message: "Aucun enregistrement disponible." };
      if (this.sceneChanged) {
        return {
          ok: false,
          code: "invalid-value",
          message:
            "La composition a changé depuis l’enregistrement. Utilise Lire pour revoir le clip sans remplacer cette composition.",
        };
      }
      return { ok: true };
    }
    if (command.type === "exportAnimation") {
      this.lastExport = { size: command.size, fps: command.fps };
      if (!this.clip)
        return { ok: false, code: "invalid-value", message: "Enregistre une séquence avant de l’exporter." };
      if (this.hangExport) {
        return new Promise((resolve) => {
          this.pendingExport = resolve;
        });
      }
      if (this.invalidExport) return { ok: true, data: { blob: new Blob(["nope"], { type: "text/plain" }) } };
      return { ok: true, data: zipPayload() };
    }
    if (command.type === "cancelOperation") {
      this.pendingExport?.({ ok: true, data: { cancelled: true } });
      this.pendingExport = null;
      return { ok: true };
    }
    return super.perform(command);
  }
}

const unavailable = createMockApp();
const blocked = mountAnimationPanel(unavailable.app, { run: (command) => unavailable.app.dispatch(command) });
document.body.append(blocked.element);
blocked.render(unavailable.app.getState());
assert(
  (blocked.element.querySelector('[data-testid="animation-record"]') as HTMLButtonElement).disabled,
  "record stays off without the runtime command",
);
assert(
  (blocked.element.querySelector('[data-testid="animation-play"]') as HTMLButtonElement).disabled,
  "play stays off without a clip or command",
);
assert(
  (blocked.element.querySelector('[data-testid="animation-export"]') as HTMLButtonElement).disabled,
  "export stays off when absent from capabilities",
);
assert(
  !blocked.element.textContent?.toLowerCase().includes("boucle"),
  "idle copy does not call free simulation a loop",
);
blocked.dispose();

const runtime = new RecordingRuntime();
const app = createJellyApp(runtime);
const clips: CommandResult[] = [];
const downloads: { name: string; type: string }[] = [];
const ui = mountAnimationPanel(app, {
  run: (command) => app.dispatch(command),
  onClip: (result) => {
    clips.push(result);
  },
  onDownload: (blob, name) => {
    downloads.push({ name, type: blob.type });
  },
});
const unsubscribe = app.subscribe((state) => ui.render(state));
document.body.append(ui.element);
ui.render(app.getState());

const mode = () => ui.element.querySelector('[data-testid="animation-mode"]') as HTMLElement;
const status = () => ui.element.querySelector('[data-testid="animation-status"]') as HTMLElement;
const record = () => ui.element.querySelector('[data-testid="animation-record"]') as HTMLButtonElement;
const stopRecord = () => ui.element.querySelector('[data-testid="animation-stop-record"]') as HTMLButtonElement;
const play = () => ui.element.querySelector('[data-testid="animation-play"]') as HTMLButtonElement;
const stopPlay = () => ui.element.querySelector('[data-testid="animation-stop-play"]') as HTMLButtonElement;
const rewind = () => ui.element.querySelector('[data-testid="animation-rewind"]') as HTMLButtonElement;
const exportButton = () => ui.element.querySelector('[data-testid="animation-export"]') as HTMLButtonElement;
const cancel = () => ui.element.querySelector('[data-testid="animation-cancel"]') as HTMLButtonElement;
const exportResult = () => ui.element.querySelector('[data-testid="animation-export-result"]') as HTMLElement;

assert(mode().textContent === "Simulation libre", "idle mode is free simulation");
assert(
  status().textContent?.includes("30 i/s") || status().textContent?.includes("30"),
  "idle names the encoded 30 fps ZIP format",
);
assert(cancel().hidden && cancel().inert, "cancel stays out of reach until an export is running");
assert(!record().disabled, "record is enabled when advertised");
assert(stopRecord().disabled, "stop record stays off until recording starts");
assert(play().disabled && rewind().disabled && exportButton().disabled, "playback and export need a clip");
assert(!ui.element.textContent?.includes("60"), "60 fps is not offered when not shown as encoded");

record().click();
await flush();
assert(mode().textContent === "Enregistrement", "startRecording enters recording");
assert(ui.element.dataset.mode === "recording", "recording mode is exposed");
assert(record().disabled && !stopRecord().disabled, "only stop is available while recording");
assert(play().disabled && exportButton().disabled, "play and export wait until the clip exists");
ui.noteProgress("Enregistrement · 1,2 s");
assert(status().textContent === "Enregistrement · 1,2 s", "duration comes from the timeline, not a local timer");

stopRecord().click();
await flush();
assert(mode().textContent === "Simulation libre", "stop returns to free simulation");
assert(clips.length === 1 && clips[0]!.ok, "stopping the recording exports the clip");
assert(!play().disabled && !rewind().disabled && !exportButton().disabled, "a clip enables play, rewind and export");

runtime.hangPlay = true;
play().click();
await flush(8);
assert(mode().textContent === "Lecture", "playRecording is Lecture");
assert(play().textContent === "Lecture en cours", "play button reflects active playback");
assert(!stopPlay().disabled, "stop playback is available during lecture");
assert(rewind().disabled, "rewind stays off until playback stops");
assert(record().disabled && exportButton().disabled, "record and export wait during lecture");
ui.noteProgress("Lecture · 0,4 / 1,2 s");
assert(status().textContent === "Lecture · 0,4 / 1,2 s", "playback duration is the service timeline");
stopPlay().click();
await flush();
assert(
  status().textContent?.includes("arrêtée") || mode().textContent === "Simulation libre",
  "stopPlayback returns to the interactive scene",
);
runtime.hangPlay = false;

rewind().click();
await flush();
assert(mode().textContent === "Simulation libre", "rewind is available after playback stops");
runtime.sceneChanged = true;
rewind().click();
await flush();
assert(
  status().textContent?.includes("composition a changé"),
  "a modified scene keeps the service invalidation message",
);
runtime.sceneChanged = false;

exportButton().click();
await flush();
assert(runtime.lastExport?.fps === 30 && runtime.lastExport?.size === 1080, "export uses the encoded 30 fps ZIP");
assert(
  downloads.some((item) => item.name === "jelly-animation.zip" && item.type === "application/zip"),
  "a valid ZIP is offered for download",
);
assert(exportResult().textContent?.includes("31 images"), "completed export uses the manifest frame count");
assert(
  exportResult().textContent?.includes("1\u202f000 ms") || exportResult().textContent?.includes("1000"),
  "completed export uses the manifest duration",
);
assert(
  !exportResult().textContent?.toLowerCase().includes("boucle"),
  "a successful export does not call the sequence a loop",
);

runtime.invalidExport = true;
exportButton().click();
await flush();
assert(
  exportResult().textContent?.includes("n’est pas confirmée") || exportResult().textContent?.includes("ZIP"),
  "an invalid payload is not treated as a finished export",
);
runtime.invalidExport = false;

runtime.hangExport = true;
exportButton().click();
await flush(8);
assert(ui.element.dataset.mode === "exporting", "a long export is one at a time");
assert(exportButton().disabled, "a second export cannot start");
assert(!cancel().hidden && !cancel().inert && !cancel().disabled, "cancel is available during export");
ui.noteProgress("Capture 3 / 37 images");
assert(status().textContent === "Capture 3 / 37 images", "export progress is frames produced over frames expected");
cancel().focus();
cancel().click();
await flush();
assert(exportResult().textContent?.includes("annulé"), "cancelled export keeps the incomplete archive message");
assert(cancel().hidden && cancel().inert, "cancel leaves once the export ends");
assert(document.activeElement === exportButton(), "ending a cancel returns focus to export");
runtime.hangExport = false;

unsubscribe();
ui.dispose();
assert(ui.element.childNodes.length === 0, "dispose clears the panel");

console.log(`verify-ui-animation: ${assertions} assertions passed`);
