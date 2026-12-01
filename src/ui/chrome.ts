import {
  type SceneLibrary,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type JellyApp,
} from "../app/index.ts";
import { mountAnnouncer } from "./announcer.ts";
import { dismissIncomingShare, encodeShareLink, incomingShare } from "../services/share-link.ts";
import { mountScenePicker } from "./scene-picker.ts";
import { updateControlAvailability } from "./control-state.ts";
import { bindSceneIsolation, createButton, createIconButton, el, labeled, section } from "./controls.ts";
import { mountShell, type ReportOcclusion } from "./shell.ts";
import { mountToolbar } from "./toolbar.ts";
import type { SceneTextSignal } from "../services/scene-reading.ts";
import { mountMaterialPanel } from "./material-panel.ts";
import { mountRecipePicker } from "./recipe-picker.ts";
import { mountLightPanel } from "./light-panel.ts";
import { deferredPanel } from "./deferred-panel.ts";
import { HELP_STORAGE_KEY, mountHelp, type HelpHandle } from "./help.ts";
import { mountColorPicker } from "./color-picker.ts";
import { mountMascotPanel } from "./mascot-panel.ts";
import type { FaceSituation } from "../graphics/expression.ts";
import { mountTextEditor } from "./text-editor.ts";
import { mountSelectionActions } from "./selection-actions.ts";
import { createStudioStorageLock, mountSaveDialog } from "./save-dialog.ts";
import { mountImportDialog } from "./import-dialog.ts";
import type { InteractionMode } from "../app/types.ts";
import { browserDraftStorage, readDraft, watchDraft } from "../services/draft.ts";
import { mountObjectList } from "./object-list.ts";
import { mountPositionEditor } from "./position-editor.ts";
import { mountEditorShortcuts } from "./editor-shortcuts.ts";
import { mountExplorePad } from "./explore-pad.ts";
import type { ExploreControl } from "../explore.ts";
import { mountMascotSelection } from "./mascot-selection.ts";
import { mountColorMenu, objectLabel } from "./color-menu.ts";
import { browserDevStorage, readDevMode, writeDevMode } from "../services/dev-mode.ts";
import { Coach, CUE_TEXT, cueAllowedInTransaction, type CueId, type CoachSignal } from "../services/coach.ts";
import { mountCoachBubble } from "./coach-bubble.ts";
import { CHALLENGES, ChallengeLog, type ChallengeId } from "../services/challenges.ts";
import { mountChallengesCard } from "./challenges-card.ts";
import { mountShareSheet } from "./share-sheet.ts";
import { companionEnabled, onCompanionPreferenceChange } from "../services/companion-memory.ts";
import { mountMobileMeasurements, type MobileMeasurementsOptions } from "./mobile-measurements.ts";

export type ChromeOptions = {
  /** Shows engine, laboratory and measurement tools. Defaults to this browser's choice or `?dev=1`. */
  developer?: boolean;
  /** The rendered scene, for Export → Vidéo. */
  videoCanvas?: () => HTMLCanvasElement | null;
  onVideoReady?: () => void;
  onVideoRecordingChange?: (active: boolean) => void;
  /** Reload after the developer switch; injected by tests. */
  reload?: () => void;
  onSceneTextInput?: (signal: SceneTextSignal) => void;
  onModeChange?: (mode: InteractionMode) => void;
  onBounce?: () => void;
  onExploreReturn?: () => void;
  onStick?: (x: number, y: number) => void;
  onExploreControl?: (action: ExploreControl, pressed: boolean) => void;
  onVillageAction?: () => void;
  onGpuCheck?: () => Promise<unknown>;
  onDiagnosticExport?: () => unknown;
  onMobileMeasure?: MobileMeasurementsOptions["run"];
  reportOcclusion?: ReportOcclusion;
  /** The page's profile, as the runtime knows it. The Studio's chrome is the same for both; the game mounts `game-chrome.ts` instead. */
  profile?: "studio" | "game";
};
type Gate = {
  control: HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  command?: AppCommand["type"];
  available?: (state: Readonly<AppState>, capabilities: Readonly<EngineCapabilities>) => boolean;
  allowBusy?: boolean | ((state: Readonly<AppState>) => boolean);
};

function observedResolutionFromReport(report: string): string | null {
  try {
    const data = JSON.parse(report) as {
      environment?: { viewport?: { width?: unknown; height?: unknown; dpr?: unknown } };
    };
    const viewport = data.environment?.viewport;
    const width = viewport?.width;
    const height = viewport?.height;
    const dpr = viewport?.dpr;
    if (![width, height, dpr].every((value) => typeof value === "number" && Number.isFinite(value) && value > 0))
      return null;
    return `${Math.round(width as number)}×${Math.round(height as number)} · DPR ${dpr}`;
  } catch {
    return null;
  }
}

export function mountChrome(root: HTMLElement, app: JellyApp, options: ChromeOptions = {}) {
  let disposed = false;
  let gpuCheckPending = false;
  let incomingOpen = false;
  let coachElement: HTMLElement | null = null;
  const developer =
    options.developer ?? readDevMode(browserDevStorage(), typeof location === "undefined" ? "" : location.search);
  const announcer = mountAnnouncer();
  const gates: Gate[] = [];
  const cleanups: (() => void)[] = [() => announcer.dispose()];
  let helpUi: HelpHandle | null = null;
  const objectUrls = new Set<string>();
  let storedLibrary: Promise<SceneLibrary> | null = null;
  const library = new Proxy({} as SceneLibrary, {
    get(_target, key) {
      if (!["list", "load", "save", "rename", "duplicate", "remove", "undoRemove"].includes(String(key)))
        return undefined;
      return (...args: unknown[]) => {
        storedLibrary ??= import("../app/library-store.ts").then((module) => new module.SceneLibrary());
        return storedLibrary.then((value) => Reflect.apply(Reflect.get(value, key), value, args));
      };
    },
  });
  const storageLock = createStudioStorageLock();
  const exportComposition = (): void => {
    void run({ type: "exportScene" }).then((result) => {
      downloadResult(result, `${app.getState().document.name || "jelly-text"}.json`);
    });
  };

  let announce = (text: string, kind: "info" | "error" = "error"): void => {
    void text;
    void kind;
  };
  function message(text: string, kind: "info" | "error" = "error") {
    if (disposed) return;
    announce(text, kind);
  }
  const reportError = (error: unknown) => message(error instanceof Error ? error.message : String(error));
  const run = async (command: AppCommand): Promise<CommandResult> => {
    try {
      const result = await app.dispatch(command);
      if (!result.ok) message(result.message, "error");
      else message("", "info");
      return result;
    } catch (error) {
      reportError(error);
      return { ok: false, code: "recoverable-error", message: String(error) };
    }
  };
  const button = (text: string, action: () => void | Promise<unknown>, command?: AppCommand["type"]) => {
    const node = createButton(text, action, reportError);
    if (command)
      gates.push({
        control: node,
        command,
        allowBusy:
          command === "setPaused"
            ? (state) => state.presentation.operation === "playRecording"
            : command === "stopPlayback" || command === "stopRecording" || command === "cancelOperation",
      });
    return node;
  };
  const createUrl = (blob: Blob, collection = objectUrls) => {
    const url = URL.createObjectURL(blob);
    collection.add(url);
    return url;
  };
  function download(blob: Blob, filename: string) {
    const url = createUrl(blob);
    const anchor = el("a");
    anchor.href = url;
    anchor.download = filename.replace(/[\\/:*?"<>|]/g, "-");
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
      objectUrls.delete(url);
    }, 1000);
  }
  function downloadResult(result: CommandResult, fallback: string): void {
    if (!result.ok || result.data === undefined) return;
    const data = result.data;
    if (data instanceof Blob) {
      download(data, fallback);
      return;
    }
    if (typeof data === "string") {
      download(new Blob([data], { type: "application/json" }), fallback);
      return;
    }
    if (data && typeof data === "object") {
      const value = data as {
        blob?: Blob;
        filename?: string;
        name?: string;
        files?: { name: string; blob: Blob }[];
        clip?: unknown;
        manifest?: unknown;
        cancelled?: boolean;
      };
      if (value.cancelled) {
        message("Opération annulée.");
        return;
      }
      if (value.blob instanceof Blob) {
        download(value.blob, value.filename ?? value.name ?? fallback);
        return;
      }
      if (Array.isArray(value.files)) {
        for (const file of value.files) if (file.blob instanceof Blob) download(file.blob, file.name);
        return;
      }
      download(
        new Blob([JSON.stringify(value.clip ?? value.manifest ?? data, null, 2)], { type: "application/json" }),
        fallback,
      );
    }
  }

  const shareUi = mountShareSheet({ onDownload: download });
  cleanups.push(() => shareUi.dispose());
  const share = (blob: Blob, filename: string, trigger?: HTMLElement) => {
    coachBubble.hide();
    shareUi.open(blob, filename, trigger, () => run({ type: "openPanel", panel: "export" }));
  };

  const toolbarUi = mountToolbar(app, {
    run,
    onError: reportError,
    extraBusy: () => gpuCheckPending,
    announce: (text) => announcer.say(text),
    onModeChange: (mode) => {
      mascotUi.setMode(mode);
      padMode = mode;
      options.onModeChange?.(mode);
      render(app.getState());
    },
    onBounce: options.onBounce,
    onExploreReturn: options.onExploreReturn,
    onAddOpen: () => helpUi?.close(),
    onSceneTextInput: options.onSceneTextInput,
  });
  const toolbar = toolbarUi.element;
  const capture = toolbarUi.capture;
  const settings = toolbarUi.settings;
  cleanups.push(() => toolbarUi.dispose());

  const material = el("div", "panel-content");
  const colors = mountColorPicker(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  material.append(colors.element);
  cleanups.push(() => colors.dispose());
  const lightPanel = el("div", "panel-content");
  const scenePanel = el("div", "panel-content");
  const studio = el("div", "panel-content");
  const resetScene = button("Réinitialiser la composition", () => run({ type: "reset" }), "reset");
  resetScene.dataset.testid = "reset";
  const mascotUi = mountMascotPanel(app, {
    run,
    onError: reportError,
    extraBusy: () => gpuCheckPending,
    onModeChange: (mode) => {
      toolbarUi.setMode(mode);
      mascotUi.setMode(mode);
      padMode = mode;
      options.onModeChange?.(mode);
      render(app.getState());
    },
    onBounce: options.onBounce,
  });
  cleanups.push(() => mascotUi.dispose());
  const challengeLog = new ChallengeLog(browserDraftStorage());
  const challengesUi = mountChallengesCard(challengeLog, { run, onError: reportError });
  mascotUi.element.append(challengesUi.element);
  let padMode: InteractionMode = "move";
  const explorePad = mountExplorePad({
    onAction: options.onVillageAction,
    onControl: options.onExploreControl,
    onStick: options.onStick,
    onLeave: () => {
      toolbarUi.setMode("move");
      mascotUi.setMode("move");
      padMode = "move";
      options.onModeChange?.("move");
      render(app.getState());
    },
  });
  cleanups.push(() => explorePad.dispose());
  const mascotSelection = mountMascotSelection({
    extraBusy: () => gpuCheckPending,
    onExplore: () => {
      toolbarUi.setMode("explore");
      mascotUi.setMode("explore");
      padMode = "explore";
      helpUi?.close();
      options.onModeChange?.("explore");
      render(app.getState());
    },
  });
  cleanups.push(() => mascotSelection.dispose());
  const exportPanel = el("div", "panel-content");
  const diagnostics = el("div", "panel-content");
  const recipeUi = mountRecipePicker(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  material.append(recipeUi.element);
  cleanups.push(() => recipeUi.dispose());
  const materialUi = mountMaterialPanel(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  material.append(materialUi.element);
  cleanups.push(() => materialUi.dispose());

  const lightUi = mountLightPanel(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  lightPanel.append(lightUi.element);
  cleanups.push(() => lightUi.dispose());
  let observedResolution: string | null = null;
  const engineUi = deferredPanel(
    app,
    (state) => state.presentation.panel === "light" || state.document.engine === "volumetric",
    async () => {
      const { mountEnginePanel } = await import("./engine-panel.ts");
      const panel = mountEnginePanel(app, { run, onError: reportError, extraBusy: () => gpuCheckPending, developer });
      panel.setObservedResolution(observedResolution);
      return panel;
    },
    reportError,
  );
  lightPanel.append(engineUi.element);
  cleanups.push(() => engineUi.dispose());

  const sceneUi = mountScenePicker(app, { run, onError: reportError, extraBusy: () => gpuCheckPending, developer });
  scenePanel.append(sceneUi.element);
  cleanups.push(() => sceneUi.dispose());

  const textUi = mountTextEditor(app, {
    run,
    onError: reportError,
    extraBusy: () => gpuCheckPending,
    onSceneTextInput: options.onSceneTextInput,
  });
  studio.append(textUi.element);
  cleanups.push(() => textUi.dispose());
  const objectListUi = mountObjectList(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  studio.append(objectListUi.element);
  cleanups.push(() => objectListUi.dispose());
  const selectionUi = mountSelectionActions(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  studio.append(selectionUi.element);
  cleanups.push(() => selectionUi.dispose());
  const positionUi = mountPositionEditor(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  studio.append(positionUi.element);
  cleanups.push(() => positionUi.dispose());

  const storage = section(
    "Bibliothèque locale",
    "Enregistre la composition et ses réglages dans ce navigateur. Les vitesses instantanées ne sont pas sauvegardées.",
  );
  const saveUi = mountSaveDialog(app, {
    library,
    lock: storageLock,
    onError: reportError,
    extraBusy: () => gpuCheckPending,
    onSaved: () => {
      void libraryUi
        .ensure()
        .then((panel) => panel.refresh())
        .catch(reportError);
    },
    onExportJson: exportComposition,
  });
  const libraryUi = deferredPanel(
    app,
    (state) => state.presentation.panel === "studio",
    async () =>
      (await import("./library-panel.ts")).mountLibraryPanel(app, {
        library,
        lock: storageLock,
        run,
        onError: reportError,
        extraBusy: () => gpuCheckPending,
        onLoaded: () => {
          textUi.acceptDocument();
          saveUi.acceptDocument();
        },
        onSaveRequest: () => {
          const name = saveUi.name;
          name.focus({ focusVisible: true } as FocusOptions);
          name.select();
        },
      }),
    reportError,
  );
  storage.append(saveUi.element, libraryUi.element);
  studio.append(storage);
  studio.append(resetScene);
  cleanups.push(() => {
    libraryUi.dispose();
    saveUi.dispose();
  });

  const files = section("Fichier de composition", "Pour reprendre ou transférer une création avec ses réglages.");
  const importUi = mountImportDialog(app, {
    run,
    lock: storageLock,
    onError: reportError,
    extraBusy: () => gpuCheckPending,
    onLoaded: () => {
      textUi.acceptDocument();
      saveUi.acceptDocument();
    },
  });
  const linkStatus = el("p", "control-hint");
  linkStatus.id = "jelly-share-link-status";
  linkStatus.dataset.testid = "share-link-status";
  linkStatus.setAttribute("role", "status");
  const linkField = el("input");
  linkField.type = "text";
  linkField.readOnly = true;
  linkField.dataset.testid = "share-link-fallback";
  linkField.setAttribute("aria-describedby", linkStatus.id);
  const fallbackLink = labeled("Lien à copier", linkField);
  fallbackLink.classList.add("share-link-fallback");
  fallbackLink.hidden = true;
  let copyingLink = false;
  const copyLink = button("Copier le lien", async () => {
    if (copyingLink || app.getState().presentation.transaction) return;
    copyingLink = true;
    copyLink.disabled = true;
    fallbackLink.hidden = true;
    linkField.value = "";
    linkStatus.textContent = "Préparation du lien…";
    try {
      const link = await encodeShareLink(structuredClone(app.getState().document));
      if (disposed) return;
      try {
        if (typeof navigator.clipboard?.writeText !== "function") throw new Error("Presse-papiers indisponible.");
        await navigator.clipboard.writeText(link);
        if (!disposed) linkStatus.textContent = "Lien copié.";
      } catch {
        if (disposed) return;
        linkField.value = link;
        fallbackLink.hidden = false;
        linkStatus.textContent = "Copie ce lien pour envoyer ta composition.";
        linkField.scrollIntoView({ block: "nearest", behavior: "instant" });
        linkField.focus({ preventScroll: true });
        linkField.select();
      }
    } catch (error) {
      if (!disposed) linkStatus.textContent = error instanceof Error ? error.message : "Le lien n’a pas pu être créé.";
    } finally {
      copyingLink = false;
      if (!disposed) render(app.getState());
    }
  });
  copyLink.dataset.testid = "copy-share-link";
  copyLink.setAttribute("aria-describedby", linkStatus.id);
  gates.push({ control: copyLink, available: (state) => !copyingLink && !state.presentation.transaction });
  files.append(
    importUi.element,
    button("Exporter la composition", exportComposition),
    copyLink,
    linkStatus,
    fallbackLink,
  );
  cleanups.push(() => importUi.dispose());

  const exportImageUi = deferredPanel(
    app,
    (state) => state.presentation.panel === "export",
    async () =>
      (await import("./image-export-dialog.ts")).mountImageExportDialog(app, {
        run,
        onError: reportError,
        extraBusy: () => gpuCheckPending,
        onDownload: download,
        onShare: share,
      }),
    reportError,
  );
  exportPanel.append(exportImageUi.element);
  cleanups.push(() => exportImageUi.dispose());
  const videoPill = el("div");
  const videoUi = deferredPanel(
    app,
    (state) => state.presentation.panel === "export",
    async () => {
      const panel = (await import("./video-panel.ts")).mountVideoPanel({
        canvas: options.videoCanvas ?? (() => null),
        run,
        onShare: share,
        onReady: options.onVideoReady,
        onRecordingChange: options.onVideoRecordingChange,
        onError: reportError,
      });
      videoPill.append(panel.pill);
      return panel;
    },
    reportError,
  );
  exportPanel.append(videoUi.element);
  cleanups.push(() => videoUi.dispose());
  const animationUi = deferredPanel(
    app,
    (state) => state.presentation.panel === "export",
    async () =>
      (await import("./animation-panel.ts")).mountAnimationPanel(app, {
        run,
        onError: reportError,
        extraBusy: () => gpuCheckPending,
        onDownload: download,
        onClip: (result) => downloadResult(result, "jelly-gestes.json"),
      }),
    reportError,
  );
  exportPanel.append(animationUi.element);
  studio.append(files);
  cleanups.push(() => animationUi.dispose());

  diagnostics.append(
    el(
      "p",
      "control-hint",
      "Mesures observées. Un temps CPU ne représente pas un temps GPU. Les données indisponibles restent indiquées comme telles.",
    ),
  );
  const diagnosticText = el("pre", "diagnostic-report", "Mesures indisponibles.");
  diagnosticText.tabIndex = 0;
  diagnosticText.setAttribute("aria-label", "Rapport diagnostic");
  const gpuResult = el("pre", "diagnostic-report");
  gpuResult.hidden = true;
  gpuResult.tabIndex = 0;
  gpuResult.setAttribute("aria-label", "Résultat du contrôle GPU");
  diagnostics.append(
    button("Exporter les mesures", async () => {
      const data = await options.onDiagnosticExport?.();
      if (data === undefined) {
        message("Aucun rapport disponible.");
        return;
      }
      download(
        new Blob([typeof data === "string" ? data : JSON.stringify(data, null, 2)], { type: "application/json" }),
        "jelly-mesures.json",
      );
    }),
  );
  const gpuCheck = button("Vérifier le calcul GPU", async () => {
    if (!options.onGpuCheck) return;
    gpuCheckPending = true;
    gpuCheck.disabled = true;
    gpuResult.hidden = false;
    gpuResult.textContent = "Vérification du calcul GPU en cours…";
    render(app.getState());
    try {
      const result = await options.onGpuCheck();
      gpuResult.textContent = typeof result === "string" ? result : JSON.stringify(result, null, 2);
    } catch (error) {
      gpuResult.textContent = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      gpuCheckPending = false;
      gpuCheck.disabled = false;
      render(app.getState());
    }
  });
  gpuCheck.disabled = !options.onGpuCheck;
  const comparisonUi = deferredPanel(
    app,
    (state) => state.presentation.panel === "diagnostics",
    async () =>
      (await import("./comparison-panel.ts")).mountComparisonPanel(app, {
        run,
        onError: reportError,
        extraBusy: () => gpuCheckPending,
        exportResult: downloadResult,
      }),
    reportError,
  );
  diagnostics.append(gpuCheck, gpuResult, comparisonUi.element, diagnosticText);
  cleanups.push(() => comparisonUi.dispose());
  const mobileMeasurements = mountMobileMeasurements({ run: options.onMobileMeasure, download });
  cleanups.push(() => mobileMeasurements.dispose());
  const cancelOperation = button("Annuler l’opération", () => run({ type: "cancelOperation" }));
  cancelOperation.dataset.testid = "cancel-operation";
  cancelOperation.hidden = true;
  cancelOperation.inert = true;
  gates.push({
    control: cancelOperation,
    command: "cancelOperation",
    allowBusy: true,
    available: (state) => state.simulation.status === "busy" || gpuCheckPending,
  });

  function render(state: Readonly<AppState>) {
    if (disposed) return;
    const capabilities = app.getCapabilities();
    recipeUi.render(state);
    lightUi.render(state);
    engineUi.render(state);
    sceneUi.render(state);
    comparisonUi.render(state);
    textUi.render(state);
    selectionUi.render(state);
    objectListUi.render(state);
    positionUi.render(state);
    mascotUi.render(state);
    challengesUi.render(state);
    videoUi.render(state);
    mascotSelection.render(state, padMode);
    explorePad.render(
      padMode === "explore" && state.presentation.panel === null,
      !state.simulation.paused &&
        state.simulation.status !== "busy" &&
        state.simulation.status !== "error" &&
        !gpuCheckPending,
    );
    saveUi.render(state);
    libraryUi.render(state);
    importUi.render(state);
    exportImageUi.render(state);
    animationUi.render(state);
    mobileMeasurements.render(state);
    const decisions = new Map<Gate["control"], boolean>();
    for (const gate of gates) {
      const allowBusy = typeof gate.allowBusy === "function" ? gate.allowBusy(state) : gate.allowBusy;
      const available =
        (!gate.command || capabilities.commands.includes(gate.command)) &&
        (!gate.available || gate.available(state, capabilities)) &&
        (allowBusy || (state.simulation.status !== "busy" && !gpuCheckPending));
      decisions.set(gate.control, (decisions.get(gate.control) ?? true) && !!available);
    }
    for (const [control, enabled] of decisions) updateControlAvailability(control, enabled);
    toolbarUi.render(state);
    colors.render(state);
    materialUi.render(state);
    copyLink.title = state.presentation.transaction
      ? "Termine ton geste pour copier le lien."
      : "Un lien garde cette composition à cet instant.";
    const showCancel = state.simulation.status === "busy" || gpuCheckPending;
    cancelOperation.hidden = !showCancel;
    cancelOperation.inert = !showCancel;
    helpUi?.setLaboratory(capabilities.availableEngines.includes("volumetric"));
  }

  const shell = mountShell(root, {
    app,
    toolbar,
    trigger: settings,
    reportOcclusion: (rects) => {
      const published = [...rects];
      if (toolbarUi.isDecorOpen()) {
        const box = toolbarUi.decorPanel.getBoundingClientRect();
        if (box.width > 0 && box.height > 0)
          published.push({ id: "decor", x: box.x, y: box.y, width: box.width, height: box.height });
      }
      if (helpUi?.isOpen() && !helpUi.element.hidden) {
        const box = helpUi.element.getBoundingClientRect();
        if (box.width > 0 && box.height > 0)
          published.push({ id: "help", x: box.x, y: box.y, width: box.width, height: box.height });
      }
      // The shell may publish while mounting, before the bubble exists.
      if (coachElement && !coachElement.hidden) {
        const box = coachElement.getBoundingClientRect();
        if (box.width > 0 && box.height > 0)
          published.push({ id: "coach", x: box.x, y: box.y, width: box.width, height: box.height });
      }
      if (!explorePad.element.hidden) {
        const box = explorePad.element.getBoundingClientRect();
        if (box.width > 0 && box.height > 0)
          published.push({ id: "explore-pad", x: box.x, y: box.y, width: box.width, height: box.height });
      }
      options.reportOcclusion?.(published);
    },
    title: "Jelly Text",
    panels: [
      { id: "material", label: "Matière", icon: "material", content: material },
      { id: "light", label: "Décor", icon: "light", content: lightPanel },
      { id: "scenes", label: "Scènes", icon: "scenes", content: scenePanel },
      { id: "studio", label: "Studio", icon: "studio", content: studio },
      { id: "mascot", label: "Mascotte", icon: "mascot", content: mascotUi.element },
      { id: "export", label: "Export", icon: "export", content: exportPanel },
      ...(developer
        ? [
            { id: "measurements", label: "Mesures", icon: "debug", content: mobileMeasurements.element },
            { id: "diagnostics", label: "Debug", icon: "debug", content: diagnostics },
          ]
        : []),
    ],
    onEscape(event) {
      if (toolbarUi.closeAdd()) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      if (coachBubble.hide()) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      if (helpUi?.isOpen()) {
        event.preventDefault();
        event.stopPropagation();
        helpUi.close();
        return true;
      }
      if (recipeUi.cancelDraft()) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      if (materialUi.cancelActive()) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      if (lightUi.cancelActive()) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      if (engineUi.peek()?.cancelDraft()) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      return false;
    },
    onState: render,
  });
  shell.dock.append(cancelOperation);
  const colorMenu = mountColorMenu({ run, onError: reportError });
  cleanups.push(() => colorMenu.dispose());
  // Hints: the runtime reports what happens; the coach decides, the bubble shows one at a time.
  const coarse = typeof matchMedia === "function" && matchMedia("(any-pointer: coarse)").matches;
  const coach = new Coach(browserDraftStorage(), () => performance.now(), coarse);
  coach.enabled = companionEnabled("coach");
  const stopCoachPreference = onCompanionPreferenceChange(() => {
    coach.enabled = companionEnabled("coach");
    if (!coach.enabled) coachBubble.hide();
  });
  const coachBubble = mountCoachBubble();
  coachElement = coachBubble.element;
  const coachQuiet = (id: CueId) => {
    const state = app.getState();
    return (
      (!state.presentation.transaction || cueAllowedInTransaction(id, padMode === "explore")) &&
      !state.presentation.operation &&
      state.presentation.panel === null &&
      state.simulation.status !== "busy" &&
      !gpuCheckPending &&
      shareUi.element.hidden &&
      !incomingOpen &&
      !helpUi?.isOpen() &&
      !colorMenu.isOpen() &&
      toolbarUi.element.querySelector("#jelly-add")?.hasAttribute("hidden") !== false &&
      !toolbarUi.isDecorOpen()
    );
  };
  const pollCue = () => {
    const doc = app.getState().document;
    coach.observe({ type: "decor", floor: doc.floor, hour: doc.light.hour });
    if (coachBubble.isVisible() || videoUi.peek()?.isRecording()) return;
    const id = coach.due(coachQuiet);
    if (id) {
      coach.markSeen(id);
      coachBubble.show(
        id,
        CUE_TEXT[id],
        id === "town-night"
          ? {
              label: "Choisir la nuit",
              run: () => {
                coachBubble.hide();
                toolbarUi.openDecor();
              },
            }
          : undefined,
      );
    }
  };
  const cueTimer = setInterval(pollCue, 400);
  const onAnyKey = (event: KeyboardEvent) => {
    if (!event.repeat && event.key !== "Shift") {
      coach.observe({ type: "key" });
      coachBubble.hide();
    }
  };
  window.addEventListener("keydown", onAnyKey, true);
  cleanups.push(() => {
    clearInterval(cueTimer);
    stopCoachPreference();
    window.removeEventListener("keydown", onAnyKey, true);
    coachBubble.dispose();
  });
  shell.root.append(
    shareUi.element,
    announcer.element,
    explorePad.element,
    mascotSelection.element,
    colorMenu.element,
    coachBubble.element,
    videoPill,
  );

  // The gesture help belongs to the Studio; the game mounts its own interface (`game-chrome.ts`).
  {
    let helpStorage: Pick<Storage, "getItem" | "setItem"> | null = null;
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.getItem(HELP_STORAGE_KEY);
        helpStorage = localStorage;
      }
    } catch {
      helpStorage = null;
    }
    helpUi = mountHelp({
      storage: helpStorage,
      laboratory: app.getCapabilities().availableEngines.includes("volumetric"),
      developer,
      onDeveloperToggle: (on) => {
        if (!writeDevMode(browserDevStorage(), on)) return false;
        (options.reload ?? (() => location.reload()))();
        return true;
      },
    });
    shell.root.append(helpUi.element);
    helpUi.attach();
    const helpButton = createIconButton(
      "Aide",
      "help",
      () => {
        toolbarUi.closeAdd();
        helpUi?.open(helpButton);
      },
      reportError,
    );
    helpButton.dataset.testid = "open-help";
    settings.parentElement?.insertBefore(helpButton, settings);
    cleanups.push(() => {
      helpUi?.dispose();
    });
  }

  announce = (text, kind) => {
    shell.setLocalMessage(text, kind);
  };
  capture.setAttribute("aria-describedby", `jelly-add-text-hint ${shell.status.id}`);
  const draftStorage = browserDraftStorage();
  const recovered = readDraft(draftStorage);
  if (recovered) toolbarUi.setDraftStatus("saved");
  if (!draftStorage) toolbarUi.setDraftStatus("unavailable");
  const draft = watchDraft(app, { storage: draftStorage, onStatus: (status) => toolbarUi.setDraftStatus(status) });
  const flushDraft = () => draft.flush();
  window.addEventListener("pagehide", flushDraft);
  const onVisibility = () => {
    if (document.hidden) draft.flush();
  };
  document.addEventListener("visibilitychange", onVisibility);
  cleanups.push(() => {
    window.removeEventListener("pagehide", flushDraft);
    document.removeEventListener("visibilitychange", onVisibility);
    draft.dispose();
  });
  cleanups.push(
    mountEditorShortcuts(app, {
      run,
      save: () => draft.flush(true),
      color: () => {
        const state = app.getState(),
          id = state.presentation.selection[0];
        const object =
          state.presentation.selection.length === 1 && state.document.objects.find((item) => item.id === id);
        if (!object) {
          announcer.say("Sélectionne une forme pour changer sa couleur.");
          return;
        }
        toolbarUi.closeAdd();
        helpUi?.close();
        colorMenu.openAt(objectLabel(state, object.id), object.flavor, "center");
      },
      isExploring: () => toolbar.dataset.tool === "explore",
      extraBusy: () => gpuCheckPending,
      onError: reportError,
    }),
  );
  render(app.getState());

  const received = incomingShare();
  if (received)
    void received.then((request) => {
      if (disposed) return;
      incomingOpen = true;
      coachBubble.hide();
      helpUi?.close();
      toolbarUi.closeAdd();
      const dialog = el("div", "share-sheet incoming-share");
      dialog.dataset.testid = "share-link-confirm";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-labelledby", "jelly-incoming-title");
      const card = el("section", "share-card");
      const title = el(
        "h2",
        undefined,
        request.scene ? `Ouvrir la composition partagée « ${request.scene.name} » ?` : "Lien illisible",
      );
      title.id = "jelly-incoming-title";
      const description = el(
        "p",
        "control-hint",
        request.scene ? "Elle remplacera ta composition actuelle." : (request.message ?? "Demande un nouveau lien."),
      );
      const status = el("p", "control-hint");
      status.setAttribute("role", "status");
      const actions = el("div", "share-actions");
      let opening = false,
        closed = false;
      const activeBefore = document.activeElement;
      const previousFocus =
        activeBefore instanceof HTMLElement && activeBefore !== document.body ? activeBefore : settings;
      const inert = new Map<HTMLElement, boolean>();
      const isolate = bindSceneIsolation(dialog);
      const clearReceived = () => {
        dismissIncomingShare();
        history.replaceState(history.state, "", location.pathname + location.search);
      };
      function close(clearHash = true) {
        if (closed) return;
        closed = true;
        incomingOpen = false;
        document.removeEventListener("keydown", onKey, true);
        document.removeEventListener("focusin", onFocus, true);
        isolate();
        for (const [node, wasInert] of inert) node.inert = wasInert;
        dialog.remove();
        if (clearHash) clearReceived();
        if (!disposed && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
      }
      const keep = createButton(request.scene ? "Garder la mienne" : "Fermer", () => {
        if (!opening) close();
      });
      keep.dataset.testid = "share-link-keep";
      const open = createButton(
        "Ouvrir",
        async () => {
          if (opening || !request.scene) return;
          opening = true;
          clearReceived();
          card.tabIndex = -1;
          card.focus({ preventScroll: true });
          open.disabled = keep.disabled = true;
          dialog.setAttribute("aria-busy", "true");
          status.textContent = "Ouverture…";
          const result = await run({ type: "loadScene", scene: request.scene });
          if (disposed || closed) return;
          if (result.ok) {
            textUi.acceptDocument();
            saveUi.acceptDocument();
            close();
          } else {
            opening = false;
            open.disabled = keep.disabled = false;
            dialog.removeAttribute("aria-busy");
            status.textContent = "La composition n’a pas pu être ouverte ici.";
          }
        },
        reportError,
      );
      open.dataset.testid = "share-link-open";
      if (request.scene) actions.append(open);
      actions.append(keep);
      card.append(title, description, status, actions);
      dialog.append(card);
      shell.root.append(dialog);
      for (const node of shell.root.children)
        if (node instanceof HTMLElement && node !== dialog) {
          inert.set(node, node.inert);
          node.inert = true;
        }
      function onKey(event: KeyboardEvent) {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (!opening) close();
        } else if (event.key === "Tab") {
          event.preventDefault();
          event.stopPropagation();
          const nodes = (request.scene ? [open, keep] : [keep]).filter((node) => !node.disabled);
          const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
          nodes[(index + (event.shiftKey ? -1 : 1) + nodes.length) % nodes.length]?.focus({ preventScroll: true });
        }
      }
      function onFocus(event: FocusEvent) {
        if (event.target instanceof Node && !dialog.contains(event.target))
          (opening ? card : keep).focus({ preventScroll: true });
      }
      document.addEventListener("keydown", onKey, true);
      document.addEventListener("focusin", onFocus, true);
      keep.focus({ preventScroll: true });
      cleanups.push(() => close(false));
    });

  return {
    dispose() {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
      for (const url of objectUrls) URL.revokeObjectURL(url);
      shell.dispose();
    },
    announce(text: string) {
      if (!disposed) announcer.say(text);
    },
    setVillageAction(label: string | null) {
      explorePad.setAction(label);
    },
    setDiagnostics(report: string) {
      if (disposed) return;
      diagnosticText.textContent = report;
      observedResolution = observedResolutionFromReport(report);
      engineUi.peek()?.setObservedResolution(observedResolution);
    },
    setProgress(text: string) {
      message(text, "info");
      comparisonUi.peek()?.noteProgress(text);
      exportImageUi.peek()?.noteProgress(text);
      animationUi.peek()?.noteProgress(text);
    },
    focusCapture() {
      toolbarUi.focusCapture();
    },
    closeHelp() {
      if (!helpUi?.isOpen()) return false;
      helpUi.close();
      return true;
    },
    closeDecor() {
      return toolbarUi.closeDecor();
    },
    setToolMode(mode: InteractionMode) {
      toolbarUi.setMode(mode);
      mascotUi.setMode(mode);
      padMode = mode;
      render(app.getState());
    },
    setMascotFaces(faces: readonly { id: string; situation: FaceSituation }[]) {
      mascotUi.setFaces(faces);
    },
    /** Opens the colour menu for an object the runtime has already selected. */
    openColorMenu(objectId: string, clientX: number, clientY: number) {
      const state = app.getState();
      const object = state.document.objects.find((item) => item.id === objectId);
      if (!object || state.simulation.status === "busy" || gpuCheckPending || state.presentation.transaction) return;
      toolbarUi.closeAdd();
      colorMenu.open(objectLabel(state, objectId), object.flavor, clientX, clientY);
    },
    closeColorMenu() {
      colorMenu.close(false);
    },
    /** A goal met by the embodied mascot: true the first time, with a toast and the card updated. */
    completeChallenge(id: ChallengeId): boolean {
      if (!challengeLog.complete(id)) return false;
      const text = `Défi réussi · ${CHALLENGES.find((item) => item.id === id)!.label}`;
      coachBubble.show(`challenge-${id}`, text);
      announcer.say(text);
      challengesUi.render(app.getState());
      return true;
    },
    /** Live session events only; replays and exports never call this. */
    cue(signal: CoachSignal) {
      coach.observe(signal);
      if (signal.type === "gesture") coachBubble.hide();
      pollCue();
    },
  };
}
