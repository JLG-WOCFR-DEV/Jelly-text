import type { AppCommand, AppState, CommandResult, JellyApp } from "../app/index.ts";
import { animationExportResult } from "./animation-result.ts";
import { createButton, el, section } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type AnimationPanelOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  onDownload?: (blob: Blob, filename: string) => void;
  onClip?: (result: CommandResult) => void;
};

export type AnimationPanelHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  noteProgress(text: string): void;
};

const IDLE_HINT =
  "La lecture repart du début ; Arrêter revient à la scène interactive. Pendant la lecture, Pause et Reprendre restent disponibles.";
const FORMAT_HINT = "Format disponible : archive ZIP de PNG à 30 i/s.";
const RECORDING_PROGRESS = /^Enregistrement · (.+)$/;
const PLAYBACK_PROGRESS = /^Lecture · (.+)$/;
const CAPTURE_PROGRESS = /^Capture (\d+) \/ (\d+) images$/;

function isCancelled(data: unknown): boolean {
  return !!data && typeof data === "object" && (data as { cancelled?: unknown }).cancelled === true;
}

function hasClipData(data: unknown): boolean {
  return !!data && typeof data === "object" && "clip" in data && (data as { clip?: unknown }).clip != null;
}

export function mountAnimationPanel(app: JellyApp, options: AnimationPanelOptions): AnimationPanelHandle {
  const { run, onError, extraBusy, onDownload, onClip } = options;

  const element = section("Animation", IDLE_HINT);
  element.classList.add("animation-panel");
  element.dataset.testid = "animation-panel";
  element.dataset.mode = "free";

  const mode = el("p", "animation-mode", "Simulation libre");
  mode.dataset.testid = "animation-mode";
  mode.setAttribute("role", "status");

  const status = el("p", "control-hint", FORMAT_HINT);
  status.dataset.testid = "animation-status";
  status.setAttribute("role", "status");

  const exportStatus = el("p", "control-hint");
  exportStatus.dataset.testid = "animation-export-result";
  exportStatus.setAttribute("role", "status");
  exportStatus.hidden = true;

  let disposed = false;
  let recording = false;
  let hasClip = false;
  let exporting = false;
  let lastZip: Blob | null = null;
  let lastZipName = "jelly-animation.zip";
  let timelineCopy = "";
  let captureCopy = "";
  let notice = "";

  const command = (type: AppCommand["type"]): boolean => app.getCapabilities().commands.includes(type);

  const paint = (state = app.getState()): void => {
    if (disposed) return;
    const busy = state.simulation.status === "busy" || !!extraBusy?.();
    const operation = state.presentation.operation;
    const playing = operation === "playRecording";
    const capturing = exporting || operation === "exportAnimation";
    const otherBusy = busy && !playing && !capturing;

    const shown = recording ? "recording" : playing ? "playing" : capturing ? "exporting" : "free";
    element.dataset.mode = shown;
    mode.textContent = recording ? "Enregistrement" : playing ? "Lecture" : "Simulation libre";

    if (recording && RECORDING_PROGRESS.test(timelineCopy)) status.textContent = timelineCopy;
    else if (playing && PLAYBACK_PROGRESS.test(timelineCopy)) status.textContent = timelineCopy;
    else if (capturing && captureCopy) status.textContent = captureCopy;
    else if (notice) status.textContent = notice;
    else if (recording) status.textContent = "Durée fournie par la timeline d’enregistrement.";
    else if (playing) status.textContent = "Lecture depuis le début.";
    else if (hasClip) status.textContent = `${FORMAT_HINT} Un enregistrement est prêt.`;
    else status.textContent = `${FORMAT_HINT} Enregistre une séquence pour lire ou exporter.`;

    play.textContent = playing ? "Lecture en cours" : "Lire depuis le début";
    rewind.title = playing
      ? "Arrêter la lecture avant de revenir au début."
      : hasClip
        ? "Revenir au début de l’enregistrement."
        : "Aucun enregistrement à relire.";
    record.title = recording
      ? "Un enregistrement est déjà en cours."
      : playing
        ? "Arrêter la lecture avant d’enregistrer."
        : "Enregistrer les gestes de la scène.";
    stopRecord.title = recording ? "Arrêter et conserver le clip." : "Aucun enregistrement à arrêter.";
    stopPlay.title = playing ? "Revenir à la scène interactive." : "Aucune lecture à arrêter.";
    exportButton.title = capturing
      ? "Un export est déjà en cours."
      : hasClip
        ? "Exporter la séquence PNG à 30 i/s."
        : "Enregistre une séquence avant de l’exporter.";
    cancel.title = capturing ? "Annuler l’export en cours." : "Aucun export à annuler.";

    updateControlAvailability(record, command("startRecording") && !recording && !playing && !capturing && !otherBusy);
    updateControlAvailability(stopRecord, command("stopRecording") && recording);
    updateControlAvailability(
      play,
      command("playRecording") && hasClip && !recording && !playing && !capturing && !otherBusy,
    );
    updateControlAvailability(stopPlay, command("stopPlayback") && playing);
    updateControlAvailability(rewind, command("rewindRecording") && hasClip && !playing && !capturing && !otherBusy);
    updateControlAvailability(
      exportButton,
      command("exportAnimation") && hasClip && !recording && !playing && !capturing && !otherBusy,
    );
    const canCancel = command("cancelOperation") && capturing;
    const returnFocus = !canCancel && document.activeElement === cancel;
    cancel.hidden = !canCancel;
    cancel.inert = !canCancel;
    updateControlAvailability(cancel, canCancel);
    if (returnFocus) exportButton.focus({ focusVisible: true } as FocusOptions);
    updateControlAvailability(downloadButton, !!lastZip && !capturing);
    downloadButton.hidden = !lastZip;
  };

  const record = createButton(
    "Enregistrer les gestes",
    () => {
      void run({ type: "startRecording" }).then((result) => {
        if (disposed) return;
        if (!result.ok) {
          notice = result.message;
          paint();
          return;
        }
        recording = true;
        notice = "";
        paint();
      });
    },
    onError,
  );
  record.dataset.testid = "animation-record";

  const stopRecord = createButton(
    "Arrêter et exporter les gestes",
    () => {
      void run({ type: "stopRecording" }).then((result) => {
        if (disposed) return;
        recording = false;
        if (!result.ok) {
          notice = result.message;
          paint();
          return;
        }
        if (hasClipData(result.data)) hasClip = true;
        notice = "";
        paint();
        onClip?.(result);
      });
    },
    onError,
  );
  stopRecord.dataset.testid = "animation-stop-record";

  const play = createButton(
    "Lire depuis le début",
    () => {
      void run({ type: "playRecording" }).then((result) => {
        if (disposed) return;
        if (!result.ok) notice = result.message;
        else if (isCancelled(result.data)) notice = "Lecture arrêtée.";
        else notice = "";
        paint();
      });
    },
    onError,
  );
  play.dataset.testid = "animation-play";

  const stopPlay = createButton(
    "Arrêter la lecture",
    () => {
      void run({ type: "stopPlayback" });
    },
    onError,
  );
  stopPlay.dataset.testid = "animation-stop-play";

  const rewind = createButton(
    "Retour au début",
    () => {
      void run({ type: "rewindRecording" }).then((result) => {
        if (disposed) return;
        notice = result.ok ? "" : result.message;
        paint();
      });
    },
    onError,
  );
  rewind.dataset.testid = "animation-rewind";

  const exportButton = createButton(
    "Exporter les images · 30 fps",
    () => {
      if (exporting) return;
      exporting = true;
      notice = "";
      captureCopy = "Capture en cours…";
      exportStatus.hidden = true;
      paint();
      void run({ type: "exportAnimation", size: 1080, fps: 30 })
        .then((result) => {
          if (disposed) return;
          exporting = false;
          captureCopy = "";
          exportStatus.hidden = false;
          if (!result.ok) {
            exportStatus.textContent = `Export non terminé : ${result.message}`;
            paint();
            return;
          }
          if (isCancelled(result.data)) {
            exportStatus.textContent = "Export annulé. Aucune nouvelle archive complète.";
            paint();
            return;
          }
          const completed = animationExportResult(result.data);
          if (!completed) {
            exportStatus.textContent =
              "Le résultat ne contient pas d’archive ZIP et de manifeste v1 valides. La réussite de cet export n’est pas confirmée.";
            paint();
            return;
          }
          lastZip = completed.blob;
          lastZipName = completed.filename;
          exportStatus.textContent = `Export terminé · ${completed.frameCount.toLocaleString("fr-FR")} images · ${completed.durationMs.toLocaleString("fr-FR")} ms de simulation · ${completed.width} × ${completed.height} px · ${completed.fps} images/s. Archive ZIP : ${completed.blob.size.toLocaleString("fr-FR")} octets.`;
          paint();
          onDownload?.(completed.blob, completed.filename);
        })
        .catch((error) => {
          if (disposed) return;
          exporting = false;
          captureCopy = "";
          exportStatus.hidden = false;
          exportStatus.textContent = error instanceof Error ? error.message : String(error);
          paint();
          onError?.(error);
        });
    },
    onError,
  );
  exportButton.dataset.testid = "animation-export";

  const cancel = createButton("Annuler l’export", () => run({ type: "cancelOperation" }), onError);
  cancel.dataset.testid = "animation-cancel";

  const downloadButton = createButton(
    "Télécharger la dernière archive ZIP",
    () => {
      if (lastZip) onDownload?.(lastZip, lastZipName);
    },
    onError,
  );
  downloadButton.dataset.testid = "animation-download";
  downloadButton.hidden = true;

  const actions = el("div", "animation-actions");
  actions.append(record, stopRecord, play, stopPlay, rewind, exportButton, cancel, downloadButton);
  element.append(mode, status, actions, exportStatus);
  paint();

  return {
    element,
    dispose() {
      if (disposed) return;
      disposed = true;
      lastZip = null;
      element.replaceChildren();
    },
    render(state) {
      paint(state);
    },
    noteProgress(text) {
      if (disposed) return;
      const recordingLine = RECORDING_PROGRESS.exec(text);
      const playbackLine = PLAYBACK_PROGRESS.exec(text);
      const captureLine = CAPTURE_PROGRESS.exec(text);
      if (recordingLine) {
        recording = true;
        timelineCopy = text;
      } else if (playbackLine) {
        timelineCopy = text;
      } else if (captureLine) {
        captureCopy = text;
      } else if (/^Enregistrement arrêté/.test(text) || /^Enregistrement conservé/.test(text)) {
        recording = false;
        hasClip = true;
        timelineCopy = text;
      }
      paint();
    },
  };
}
