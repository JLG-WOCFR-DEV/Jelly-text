import {
  SceneLibrary, LibraryError,
  parseText, type AppCommand, type AppState, type CommandResult, type EngineCapabilities,
  type JellyApp,
} from "../app/index.ts";
import { mountScenePicker } from "./scene-picker.ts";
import { updateControlAvailability } from "./control-state.ts";
import { animationExportResult } from "./animation-result.ts";
import { createButton, createIconButton, el, labeled, section, select } from "./controls.ts";
import { mountShell, type ReportOcclusion } from "./shell.ts";
import { mountToolbar } from "./toolbar.ts";
import { mountMaterialPanel } from "./material-panel.ts";
import { mountRecipePicker } from "./recipe-picker.ts";
import { mountLightPanel } from "./light-panel.ts";
import { mountEnginePanel } from "./engine-panel.ts";
import { mountComparisonPanel } from "./comparison-panel.ts";
import { HELP_STORAGE_KEY, mountHelp, type HelpHandle } from "./help.ts";
import { mountColorPicker } from "./color-picker.ts";
import { mountExpressionBoard } from "./expression-board.ts";
import type { InteractionMode } from "../app/types.ts";

export type ChromeOptions = {
  onModeChange?: (mode: InteractionMode) => void;
  onBounce?: () => void;
  onExploreReturn?: () => void;
  onGpuCheck?: () => Promise<unknown>;
  onDiagnosticExport?: () => unknown;
  reportOcclusion?: ReportOcclusion;
};
type Gate = { control: HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement; command?: AppCommand["type"]; available?: (state: Readonly<AppState>, capabilities: Readonly<EngineCapabilities>) => boolean; allowBusy?: boolean | ((state: Readonly<AppState>) => boolean) };

function observedResolutionFromReport(report: string): string | null {
  try {
    const data = JSON.parse(report) as { environment?: { viewport?: { width?: unknown; height?: unknown; dpr?: unknown } } };
    const viewport = data.environment?.viewport;
    const width = viewport?.width;
    const height = viewport?.height;
    const dpr = viewport?.dpr;
    if (![width, height, dpr].every((value) => typeof value === "number" && Number.isFinite(value) && value > 0)) return null;
    return `${Math.round(width as number)}×${Math.round(height as number)} · DPR ${dpr}`;
  } catch {
    return null;
  }
}

export function mountChrome(root: HTMLElement, app: JellyApp, options: ChromeOptions = {}) {
  let disposed = false;
  let current = app.getState();
  let draftDirty = false;
  let libraryBusy = false;
  let gpuCheckPending = false;
  let imagePreviewUrl: string | null = null;
  let lastImageBlob: Blob | null = null;
  let lastImageFilename = "jelly-text.png";
  let lastAnimationBlob: Blob | null = null;
  let lastAnimationFilename = "jelly-animation.zip";
  const gates: Gate[] = [];
  const cleanups: (() => void)[] = [];
  let helpUi: HelpHandle | null = null;
  const objectUrls = new Set<string>();
  const thumbnailUrls = new Set<string>();
  const library = new SceneLibrary();

  let announce = (text: string, kind: "info" | "error" = "error"): void => { void text; void kind; };
  function message(text: string, kind: "info" | "error" = "error") { if (disposed) return; announce(text, kind); }
  const reportError = (error: unknown) => message(error instanceof Error ? error.message : String(error));
  const run = async (command: AppCommand): Promise<CommandResult> => {
    try {
      const result = await app.dispatch(command);
      if (!result.ok) message(result.message, "error");
      else message("", "info");
      return result;
    } catch (error) { reportError(error); return { ok: false, code: "recoverable-error", message: String(error) }; }
  };
  const button = (text: string, action: () => void | Promise<unknown>, command?: AppCommand["type"]) => {
    const node = createButton(text, action, reportError);
    if (command) gates.push({ control: node, command, allowBusy: command === "setPaused" ? (state) => state.presentation.operation === "playRecording" : command === "stopPlayback" || command === "stopRecording" || command === "cancelOperation" });
    return node;
  };
  const createUrl = (blob: Blob, collection = objectUrls) => { const url = URL.createObjectURL(blob); collection.add(url); return url; };
  function download(blob: Blob, filename: string) {
    const url = createUrl(blob);
    const anchor = el("a"); anchor.href = url; anchor.download = filename.replace(/[\\/:*?"<>|]/g, "-");
    document.body.append(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => { URL.revokeObjectURL(url); objectUrls.delete(url); }, 1000);
  }
  function downloadResult(result: CommandResult, fallback: string): void {
    if (!result.ok || result.data === undefined) return;
    const data = result.data;
    if (data instanceof Blob) { download(data, fallback); return; }
    if (typeof data === "string") { download(new Blob([data], { type: "application/json" }), fallback); return; }
    if (data && typeof data === "object") {
      const value = data as { blob?: Blob; filename?: string; name?: string; files?: { name: string; blob: Blob }[]; clip?: unknown; manifest?: unknown; cancelled?: boolean };
      if (value.cancelled) { message("Opération annulée."); return; }
      if (value.blob instanceof Blob) { download(value.blob, value.filename ?? value.name ?? fallback); return; }
      if (Array.isArray(value.files)) { for (const file of value.files) if (file.blob instanceof Blob) download(file.blob, file.name); return; }
      download(new Blob([JSON.stringify(value.clip ?? value.manifest ?? data, null, 2)], { type: "application/json" }), fallback);
    }
  }

  const toolbarUi = mountToolbar(app, {
    run, onError: reportError, extraBusy: () => gpuCheckPending,
    onModeChange: options.onModeChange, onBounce: options.onBounce, onExploreReturn: options.onExploreReturn,
    onAddOpen: () => helpUi?.close(),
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
  studio.append(resetScene);
  const expressionBoardUi = mountExpressionBoard();
  studio.append(expressionBoardUi.element);
  cleanups.push(() => expressionBoardUi.dispose());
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
  const engineUi = mountEnginePanel(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  lightPanel.append(engineUi.element);
  cleanups.push(() => engineUi.dispose());

  const sceneUi = mountScenePicker(app, { run, onError: reportError, extraBusy: () => gpuCheckPending });
  scenePanel.append(sceneUi.element);
  cleanups.push(() => sceneUi.dispose());

  const editor = el("textarea", "text-editor"); editor.rows = 6; editor.value = current.document.text; editor.spellcheck = false;
  const editorHint = el("p", "control-hint", "Les boules restent. Appliquer remplace les lettres et met la simulation en pause."); editorHint.id = "jelly-editor-hint"; editor.setAttribute("aria-describedby", editorHint.id);
  editor.addEventListener("input", () => {
    draftDirty = true;
    try { const parsed = parseText(editor.value); editor.setAttribute("aria-invalid", String(!!parsed.unsupported.length)); editorHint.textContent = parsed.unsupported.length ? `Caractères non pris en charge : ${parsed.unsupported.join(" ")}` : `Capitales : ${parsed.text || "texte vide"}. Les boules restent. Appliquer remplace les lettres.`; }
    catch (error) { editor.setAttribute("aria-invalid", "true"); editorHint.textContent = String(error); }
  });
  const applyText = button("Appliquer le texte", async () => { const result = await run({ type: "applyText", text: editor.value }); if (result.ok) { draftDirty = false; editor.value = app.getState().document.text; } }, "applyText"); applyText.dataset.testid = "apply-text";
  const discardDraft = button("Annuler le brouillon", () => { draftDirty = false; editor.value = app.getState().document.text; editor.removeAttribute("aria-invalid"); });
  studio.append(labeled("Composition", editor), editorHint, applyText, discardDraft);
  gates.push({ control: editor, command: "applyText" });
  const selectionActions = section("Sélection");
  const duplicateSelection = button("Dupliquer", () => run({ type: "duplicateSelection" }), "duplicateSelection");
  const deleteSelection = button("Supprimer", () => run({ type: "deleteSelection" }), "deleteSelection");
  const recenter = button("Recentrer", () => run({ type: "recenter" }), "recenter");
  gates.push({ control: duplicateSelection, available: (state) => state.presentation.selection.length > 0 });
  gates.push({ control: deleteSelection, available: (state) => state.presentation.selection.length > 0 || state.document.objects.some((object) => object.char !== "blob") });
  gates.push({ control: recenter, available: (state) => state.document.objects.length > 0 });
  selectionActions.append(duplicateSelection, deleteSelection, recenter);
  const align = button("Aligner en hauteur", () => run({ type: "alignSelection", axis: "y" }), "alignSelection");
  gates.push({ control: align, available: (state) => state.presentation.selection.length >= 2 });
  const redo = button("Rétablir", () => run({ type: "redo" })); gates.push({ control: redo, available: (state) => state.history.canRedo }); selectionActions.append(align, redo); studio.append(selectionActions);

  const storage = section("Bibliothèque locale", "Enregistre la composition et ses réglages dans ce navigateur. Les vitesses instantanées ne sont pas sauvegardées.");
  const name = el("input"); name.type = "text"; name.maxLength = 120; name.value = current.document.name;
  storage.append(labeled("Nom", name));
  const libraryList = el("div", "library-list"); const libraryStatus = el("p", "control-hint"); libraryStatus.setAttribute("role", "status");
  async function refreshLibrary() {
    if (libraryBusy || disposed) return;
    libraryBusy = true;
    try {
      const listing = await library.list(); if (disposed) return;
      for (const url of thumbnailUrls) URL.revokeObjectURL(url); thumbnailUrls.clear();
      for (let index = gates.length - 1; index >= 0; index--) if (libraryList.contains(gates[index]!.control)) gates.splice(index, 1);
      libraryList.replaceChildren();
      libraryStatus.textContent = listing.items.length ? `${listing.items.length} composition${listing.items.length > 1 ? "s" : ""}${listing.warnings.length ? ` · ${listing.warnings.length} fichier(s) invalide(s)` : ""}` : "Aucune composition enregistrée.";
      for (const item of listing.items) {
        const row = el("article", "library-row");
        if (item.thumbnail) { const image = el("img"); image.src = createUrl(item.thumbnail, thumbnailUrls); image.alt = ""; row.append(image); }
        const open = button(item.name, async () => { await run({ type: "loadScene", scene: await library.load(item.id) }); draftDirty = false; editor.value = app.getState().document.text; }, "loadScene");
        open.classList.add("library-open"); row.append(open, el("small", "control-hint", `${new Date(item.modifiedAt).toLocaleDateString("fr-FR")} · ${item.engine}`));
        const rename = el("input"); rename.type = "text"; rename.value = item.name; rename.maxLength = 120; rename.setAttribute("aria-label", `Nouveau nom de ${item.name}`); row.append(rename);
        row.append(button("Renommer", async () => { await library.rename(item.id, rename.value); await refreshLibrary(); }), button("Dupliquer", async () => { await library.duplicate(item.id); await refreshLibrary(); }), button("Supprimer", async () => {
          const removed = await library.remove(item.id); await refreshLibrary();
          const restore = button("Annuler la suppression", async () => { await library.undoRemove(removed.recoveryId); restore.remove(); await refreshLibrary(); });
          libraryList.prepend(restore);
        }));
        libraryList.append(row);
      }
      render(app.getState());
    } catch (error) { libraryStatus.textContent = error instanceof LibraryError ? error.message : String(error); }
    finally { libraryBusy = false; }
  }
  storage.append(button("Enregistrer une copie", async () => { await library.save({ name: name.value, document: app.getState().document }); await refreshLibrary(); message("Composition enregistrée dans ce navigateur."); }), button("Afficher mes compositions", refreshLibrary), libraryStatus, libraryList); studio.append(storage);

  const files = section("Fichier", "JSON de composition, sans les vitesses instantanées.");
  const importFile = el("input"); importFile.type = "file"; importFile.accept = ".json,application/json"; importFile.hidden = true;
  importFile.addEventListener("change", () => {
    const file = importFile.files?.[0]; importFile.value = ""; if (!file) return;
    if (file.size > 2_000_000) { message("Fichier trop volumineux (2 Mo maximum)."); return; }
    void file.text().then((scene) => run({ type: "loadScene", scene })).then((result) => { if (result.ok) { draftDirty = false; editor.value = app.getState().document.text; } }).catch(reportError);
  });
  files.append(button("Importer un fichier", () => importFile.click(), "loadScene"), button("Exporter la composition", async () => downloadResult(await run({ type: "exportScene" }), `${name.value || "jelly-text"}.json`)), importFile);
  exportPanel.append(files);

  const imageSection = section("Export image", "Fond inclus. Le cadrage est rendu à la taille choisie, sans les commandes.");
  const size = select([{ value: "1080", label: "1080 px" }, { value: "2160", label: "2160 px" }]);
  const ratio = select([{ value: "1", label: "Carré · 1:1" }, { value: String(4 / 3), label: "Paysage · 4:3" }, { value: String(16 / 9), label: "Paysage · 16:9" }, { value: String(9 / 16), label: "Portrait · 9:16" }]);
  const imagePreview = el("figure", "export-preview"); imagePreview.hidden = true; imagePreview.style.margin = "10px 0";
  const previewImage = el("img"); previewImage.alt = "Dernière image exportée";
  previewImage.style.maxWidth = "100%"; previewImage.style.height = "auto"; previewImage.style.display = "block";
  const previewCaption = el("figcaption", "control-hint"); previewCaption.setAttribute("role", "status");
  const downloadImage = button("Télécharger cette image", () => { if (lastImageBlob) download(lastImageBlob, lastImageFilename); });
  imagePreview.append(previewImage, previewCaption, downloadImage);
  const exportImage = button("Exporter l’image", async () => {
    const result = await run({ type: "exportImage", size: Number(size.value) as 1080 | 2160, ratio: Number(ratio.value) });
    if (!result.ok || disposed) return;
    const payload = result.data && typeof result.data === "object" ? result.data as { blob?: unknown; filename?: unknown; name?: unknown; cancelled?: boolean } : null;
    if (payload?.cancelled) { message("Export annulé."); return; }
    const blob = result.data instanceof Blob ? result.data : payload?.blob;
    if (!(blob instanceof Blob) || blob.type !== "image/png") { message("Le service n’a pas retourné d’image PNG à afficher."); return; }
    if (imagePreviewUrl) { URL.revokeObjectURL(imagePreviewUrl); objectUrls.delete(imagePreviewUrl); }
    lastImageBlob = blob;
    lastImageFilename = typeof payload?.filename === "string" ? payload.filename : typeof payload?.name === "string" ? payload.name : "jelly-text.png";
    const url = createUrl(blob); imagePreviewUrl = url;
    previewCaption.textContent = "PNG exporté · lecture des dimensions…";
    previewImage.onload = () => {
      if (!disposed && imagePreviewUrl === url) previewCaption.textContent = `${previewImage.naturalWidth} × ${previewImage.naturalHeight} px · PNG`;
    };
    previewImage.onerror = () => {
      if (!disposed && imagePreviewUrl === url) previewCaption.textContent = "L’image exportée ne peut pas être affichée. Le fichier reste téléchargeable.";
    };
    previewImage.src = url; imagePreview.hidden = false;
    download(blob, lastImageFilename);
  }, "exportImage");
  imageSection.append(labeled("Grand côté", size), labeled("Cadre", ratio), exportImage, imagePreview); exportPanel.append(imageSection);
  const animation = section("Animation", "La lecture repart du début ; Arrêter revient à la scène interactive. Pendant la lecture, Pause et Reprendre restent disponibles. L’extrait muet est une suite d’images PNG de la scène témoin bois, pas une vidéo.");
  const playRecording = button("Lire depuis le début", () => run({ type: "playRecording" }), "playRecording");
  const rewindRecording = button("Retour au début", () => run({ type: "rewindRecording" }), "rewindRecording");
  const animationExportStatus = el("p", "control-hint"); animationExportStatus.hidden = true; animationExportStatus.setAttribute("role", "status"); animationExportStatus.dataset.testid = "animation-export-result";
  const downloadAnimation = button("Télécharger la dernière archive ZIP", () => { if (lastAnimationBlob) download(lastAnimationBlob, lastAnimationFilename); }); downloadAnimation.hidden = true;
  const exportAnimation = button("Exporter les images · 30 fps", async () => {
    const result = await run({ type: "exportAnimation", size: 1080, fps: 30 });
    if (disposed) return;
    animationExportStatus.hidden = false;
    if (!result.ok) { animationExportStatus.textContent = `Export non terminé : ${result.message}`; return; }
    const completed = animationExportResult(result.data);
    if (!completed) {
      const cancelled = result.data && typeof result.data === "object" && "cancelled" in result.data && result.data.cancelled;
      animationExportStatus.textContent = cancelled ? "Export annulé. Aucune nouvelle archive complète." : "Le résultat ne contient pas d’archive ZIP et de manifeste v1 valides. La réussite de cet export n’est pas confirmée.";
      return;
    }
    lastAnimationBlob = completed.blob; lastAnimationFilename = completed.filename;
    animationExportStatus.textContent = `Export terminé · ${completed.frameCount.toLocaleString("fr-FR")} images · ${completed.durationMs.toLocaleString("fr-FR")} ms de simulation · ${completed.width} × ${completed.height} px · ${completed.fps} images/s. Archive ZIP : ${completed.blob.size.toLocaleString("fr-FR")} octets (${(completed.blob.size / 1_048_576).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} Mio).`;
    downloadAnimation.hidden = false;
    download(completed.blob, completed.filename);
  }, "exportAnimation");
  const exportMute = button("Extrait muet · suite d’images", async () => {
    const result = await run({ type: "exportMuteExtract" });
    if (disposed) return;
    animationExportStatus.hidden = false;
    if (!result.ok) { animationExportStatus.textContent = `Extrait non terminé : ${result.message}`; return; }
    const completed = animationExportResult(result.data);
    if (!completed) {
      animationExportStatus.textContent = "Le résultat ne contient pas d’archive ZIP et de manifeste v1 valides. Ce n’est pas une vidéo.";
      return;
    }
    lastAnimationBlob = completed.blob; lastAnimationFilename = completed.filename;
    animationExportStatus.textContent = `Suite d’images · ${completed.frameCount.toLocaleString("fr-FR")} images · scène témoin bois · ${completed.blob.size.toLocaleString("fr-FR")} octets. Pas un fichier vidéo.`;
    downloadAnimation.hidden = false;
    download(completed.blob, completed.filename);
  }, "exportMuteExtract");
  animation.append(button("Enregistrer les gestes", () => run({ type: "startRecording" }), "startRecording"), button("Arrêter et exporter les gestes", async () => downloadResult(await run({ type: "stopRecording" }), "jelly-gestes.json"), "stopRecording"), playRecording, button("Arrêter la lecture", () => run({ type: "stopPlayback" }), "stopPlayback"), rewindRecording, exportAnimation, exportMute, animationExportStatus, downloadAnimation);
  exportPanel.append(animation);

  diagnostics.append(el("p", "control-hint", "Mesures observées. Un temps CPU ne représente pas un temps GPU. Les données indisponibles restent indiquées comme telles."));
  const diagnosticText = el("pre", "diagnostic-report", "Mesures indisponibles.");
  diagnosticText.tabIndex = 0; diagnosticText.setAttribute("aria-label", "Rapport diagnostic");
  const gpuResult = el("pre", "diagnostic-report"); gpuResult.hidden = true;
  gpuResult.tabIndex = 0; gpuResult.setAttribute("aria-label", "Résultat du contrôle GPU");
  diagnostics.append(button("Exporter les mesures", async () => { const data = await options.onDiagnosticExport?.(); if (data === undefined) { message("Aucun rapport disponible."); return; } download(new Blob([typeof data === "string" ? data : JSON.stringify(data, null, 2)], { type: "application/json" }), "jelly-mesures.json"); }));
  const gpuCheck = button("Vérifier le calcul GPU", async () => {
    if (!options.onGpuCheck) return;
    gpuCheckPending = true; gpuCheck.disabled = true; gpuResult.hidden = false; gpuResult.textContent = "Vérification du calcul GPU en cours…";
    render(app.getState());
    try { const result = await options.onGpuCheck(); gpuResult.textContent = typeof result === "string" ? result : JSON.stringify(result, null, 2); }
    catch (error) { gpuResult.textContent = error instanceof Error ? error.message : String(error); throw error; }
    finally { gpuCheckPending = false; gpuCheck.disabled = false; render(app.getState()); }
  });   gpuCheck.disabled = !options.onGpuCheck;
  const comparisonUi = mountComparisonPanel(app, {
    run,
    onError: reportError,
    extraBusy: () => gpuCheckPending,
    exportResult: downloadResult,
  });
  diagnostics.append(gpuCheck, gpuResult, comparisonUi.element, diagnosticText);
  cleanups.push(() => comparisonUi.dispose());
  const cancelOperation = button("Annuler l’opération", () => run({ type: "cancelOperation" }));
  cancelOperation.dataset.testid = "cancel-operation";
  cancelOperation.hidden = true;
  cancelOperation.inert = true;
  gates.push({ control: cancelOperation, command: "cancelOperation", allowBusy: true, available: (state) => state.simulation.status === "busy" || gpuCheckPending });

  function render(state: Readonly<AppState>) {
    if (disposed) return;
    current = state;
    const capabilities = app.getCapabilities();
    const selected = state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
    duplicateSelection.title = selected.length ? "Dupliquer les objets sélectionnés." : "Sélectionner au moins un objet à dupliquer.";
    deleteSelection.title = selected.length ? "Supprimer les objets sélectionnés." : "Supprimer la dernière lettre.";
    recenter.title = selected.length ? "Recentrer les objets sélectionnés." : "Recentrer toute la scène.";
    const isPlayback = state.presentation.operation === "playRecording";
    playRecording.textContent = isPlayback ? "Lecture en cours" : "Lire depuis le début";
    rewindRecording.title = isPlayback ? "Arrêter la lecture avant de revenir au début." : "Revenir au début de l’enregistrement.";
    recipeUi.render(state);
    lightUi.render(state);
    engineUi.render(state);
    sceneUi.render(state);
    comparisonUi.render(state);
    if (!draftDirty && document.activeElement !== editor) editor.value = state.document.text;
    if (document.activeElement !== name) name.value = state.document.name;
    const decisions = new Map<Gate["control"], boolean>();
    for (const gate of gates) {
      const allowBusy = typeof gate.allowBusy === "function" ? gate.allowBusy(state) : gate.allowBusy;
      const available = (!gate.command || capabilities.commands.includes(gate.command)) && (!gate.available || gate.available(state, capabilities)) && (allowBusy || state.simulation.status !== "busy" && !gpuCheckPending);
      decisions.set(gate.control, (decisions.get(gate.control) ?? true) && !!available);
    }
    for (const [control, enabled] of decisions) updateControlAvailability(control, enabled);
    redo.disabled = !state.history.canRedo || state.simulation.status === "busy";
    toolbarUi.render(state);
    colors.render(state);
    materialUi.render(state);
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
      if (helpUi?.isOpen() && !helpUi.element.hidden) {
        const box = helpUi.element.getBoundingClientRect();
        if (box.width > 0 && box.height > 0) published.push({ id: "help", x: box.x, y: box.y, width: box.width, height: box.height });
      }
      options.reportOcclusion?.(published);
    },
    title: "Jelly Text",
    panels: [
      { id: "material", label: "Matière", icon: "material", content: material },
      { id: "light", label: "Lumière", icon: "light", content: lightPanel },
      { id: "scenes", label: "Scènes", icon: "scenes", content: scenePanel },
      { id: "studio", label: "Studio", icon: "studio", content: studio },
      { id: "export", label: "Export", icon: "export", content: exportPanel },
      { id: "diagnostics", label: "Debug", icon: "debug", content: diagnostics },
    ],
    onEscape(event) {
      if (toolbarUi.closeAdd()) { event.preventDefault(); event.stopPropagation(); return true; }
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
      if (engineUi.cancelDraft()) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      return false;
    },
    onState: render,
  });
  shell.dock.append(cancelOperation);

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
  });
  shell.root.append(helpUi.element);
  helpUi.attach();
  const helpButton = createIconButton("Aide", "help", () => {
    toolbarUi.closeAdd();
    helpUi?.open();
    window.dispatchEvent(new Event("resize"));
  }, reportError);
  helpButton.dataset.testid = "open-help";
  settings.parentElement?.insertBefore(helpButton, settings);
  cleanups.push(() => { helpUi?.dispose(); });

  announce = (text, kind) => { shell.setLocalMessage(text, kind); };
  capture.setAttribute("aria-describedby", shell.status.id);
  render(app.getState());

  return {
    dispose() {
      disposed = true; cleanups.forEach((cleanup) => cleanup());
      previewImage.onload = null; previewImage.onerror = null; previewImage.removeAttribute("src");
      lastImageBlob = null; imagePreviewUrl = null;
      lastAnimationBlob = null;
      for (const url of [...objectUrls, ...thumbnailUrls]) URL.revokeObjectURL(url);
      shell.dispose();
    },
    setDiagnostics(report: string) {
      if (disposed) return;
      diagnosticText.textContent = report;
      engineUi.setObservedResolution(observedResolutionFromReport(report));
    },
    setProgress(text: string) {
      message(text, "info");
      comparisonUi.noteProgress(text);
    },
    focusCapture() { toolbarUi.focusCapture(); },
    closeHelp() {
      if (!helpUi?.isOpen()) return false;
      helpUi.close();
      return true;
    },
    setToolMode(mode: InteractionMode) { toolbarUi.setMode(mode); },
  };
}
