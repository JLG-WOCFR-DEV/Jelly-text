import {
  COLOR_OPTIONS, LIGHT_PRESETS, RECIPES, SceneLibrary, LibraryError, COMPARISON_SCENARIOS,
  parseText, type AppCommand, type AppState, type CommandResult, type EngineCapabilities,
  type JellyApp, type ParameterDefinition, type SceneDocument, type TransactionId,
} from "../app/index.ts";
import { consumeTextInput } from "./text-input.ts";
import { sceneForUI, UI_SCENES } from "./fixtures.ts";
import { updateControlAvailability } from "./control-state.ts";
import { allocatedMemory, comparisonView, milliseconds } from "./comparison-view.ts";
import { animationExportResult } from "./animation-result.ts";
import { createButton, el, labeled, section, select } from "./controls.ts";
import { mountShell, type ReportOcclusion } from "./shell.ts";

export type ChromeOptions = {
  onGpuCheck?: () => Promise<unknown>;
  onDiagnosticExport?: () => unknown;
  reportOcclusion?: ReportOcclusion;
};
type Gate = { control: HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement; command?: AppCommand["type"]; available?: (state: Readonly<AppState>, capabilities: Readonly<EngineCapabilities>) => boolean; allowBusy?: boolean | ((state: Readonly<AppState>) => boolean) };

export function mountChrome(root: HTMLElement, app: JellyApp, options: ChromeOptions = {}) {
  let disposed = false;
  let current = app.getState();
  let draftDirty = false;
  let activeSlider: TransactionId | null = null;
  let libraryBusy = false;
  let gpuCheckPending = false;
  let recipeDraft: string | null = null;
  let engineDraft: string | null = null;
  let profileDraft: string | null = null;
  let imagePreviewUrl: string | null = null;
  let lastImageBlob: Blob | null = null;
  let lastImageFilename = "jelly-text.png";
  let lastAnimationBlob: Blob | null = null;
  let lastAnimationFilename = "jelly-animation.zip";
  const gates: Gate[] = [];
  const updates: (() => void)[] = [];
  const cleanups: (() => void)[] = [];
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

  const toolbar = el("div", "toolbar");
  toolbar.setAttribute("role", "toolbar"); toolbar.setAttribute("aria-label", "Jelly Text");
  const hint = el("p", "hint", "Tape, attrape, rapproche."); hint.dataset.testid = "hint";
  const capture = el("input", "type-capture");
  capture.type = "text"; capture.autocomplete = "off"; capture.spellcheck = false; capture.placeholder = "Aa";
  capture.setAttribute("aria-label", "Ajouter du texte en gelée"); capture.dataset.testid = "type-capture";
  cleanups.push(consumeTextInput(capture, (text) => {
    void run({ type: "addText", text }).then((result) => {
      capture.setAttribute("aria-invalid", String(!result.ok));
      if (!result.ok && !capture.value) capture.value = text;
    });
  }));
  gates.push({ control: capture, command: "addText" });
  const flavors = el("div", "flavors"); flavors.setAttribute("role", "radiogroup"); flavors.setAttribute("aria-label", "Couleur");
  const colorButtons = COLOR_OPTIONS.map((color) => {
    const control = button("", () => run({ type: "setColor", flavor: color.id }), "setColor");
    control.className = "flavor"; control.setAttribute("role", "radio"); control.setAttribute("aria-label", color.label); control.title = color.label;
    control.style.setProperty("--flavor", color.swatch); control.dataset.testid = `flavor-${color.id}`;
    flavors.append(control); return control;
  });
  flavors.addEventListener("keydown", (event) => {
    const index = colorButtons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? colorButtons.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + colorButtons.length) % colorButtons.length;
    colorButtons[next]!.focus(); colorButtons[next]!.click();
  });
  const pause = button("Pause", () => run({ type: "setPaused", paused: !app.getState().simulation.paused }), "setPaused"); pause.dataset.testid = "pause";
  const frame = button("Tout cadrer", () => run({ type: "frameAll" }), "frameAll"); frame.dataset.testid = "frame-all";
  const undo = button("Annuler", () => run({ type: "undo" })); gates.push({ control: undo, available: (state) => state.history.canUndo }); undo.dataset.testid = "undo";
  const settings = button("Réglages", () => run({ type: "openPanel", panel: app.getState().presentation.panel ? null : "material" }));
  settings.setAttribute("aria-controls", "jelly-settings"); settings.dataset.testid = "settings";
  const reset = button("Réinitialiser", () => run({ type: "reset" }), "reset"); reset.dataset.testid = "reset";
  toolbar.append(hint, capture, flavors, pause, frame, undo, settings, reset);

  const material = el("div", "panel-content");
  const lightPanel = el("div", "panel-content");
  const scenePanel = el("div", "panel-content");
  const studio = el("div", "panel-content");
  const diagnostics = el("div", "panel-content");
  const target = el("p", "control-hint"); material.append(target);
  const recipeSelect = select([{ value: "custom", label: "Personnalisé / plusieurs matières" }, ...RECIPES.map((recipe) => ({ value: recipe.id, label: `${recipe.label} — ${recipe.description}` }))]);
  recipeSelect.options[0]!.disabled = true;
  recipeSelect.addEventListener("change", () => {
    recipeDraft = recipeSelect.value;
    if (app.getState().document.engine !== "volumetric") void run({ type: "applyRecipe", recipeId: recipeSelect.value as typeof RECIPES[number]["id"] }).then((result) => { if (result.ok) recipeDraft = null; });
  });
  gates.push({ control: recipeSelect, command: "applyRecipe" }); material.append(labeled("Recette", recipeSelect));
  const applyRecipe = button("Rétablir la recette", async () => {
    if (recipeSelect.value === "custom") return;
    const result = await run({ type: "applyRecipe", recipeId: recipeSelect.value as typeof RECIPES[number]["id"], restart: true });
    if (result.ok) recipeDraft = null;
  }, "applyRecipe"); material.append(applyRecipe);
  const fusion = select([{ value: "off", label: "Désactivée" }, { value: "contact", label: "Au contact" }, { value: "slow", label: "Lente" }]);
  fusion.addEventListener("change", () => { void run({ type: "setFusionMode", mode: fusion.value as SceneDocument["fusionMode"] }); });
  gates.push({ control: fusion, command: "setFusionMode" }); material.append(labeled("Fusion", fusion, "La collision reste active lorsque la fusion est désactivée."));
  const advanced = el("details", "advanced-controls"); advanced.append(el("summary", undefined, "Forme et réglages avancés"));

  const endSlider = async (cancel = false) => {
    const transaction = activeSlider; activeSlider = null;
    if (!transaction) return;
    try { if (cancel) await app.cancelTransaction(transaction); else await app.commitTransaction(transaction); } catch (error) { reportError(error); }
  };
  function parameterControl(definition: ParameterDefinition) {
    const row = el("div", "parameter-row");
    const control = el("input"); control.type = "range"; control.min = String(definition.min); control.max = String(definition.max); control.step = String(definition.step);
    const output = el("output", "parameter-value");
    const begin = () => {
      if (activeSlider || control.disabled || definition.application === "restart") return;
      try { activeSlider = app.beginTransaction(`Modifier ${definition.label.toLowerCase()}`); } catch (error) { reportError(error); }
    };
    control.addEventListener("pointerdown", begin);
    control.addEventListener("keydown", (event) => { if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) begin(); });
    control.addEventListener("input", () => {
      output.value = `${Number(control.value).toFixed(definition.id === "spacing" ? 3 : 2)}${definition.unit ? ` ${definition.unit}` : ""}`;
      if (definition.application === "restart") return;
      void run({ type: "setParameter", id: definition.id, value: Number(control.value) });
    });
    control.addEventListener("change", () => { if (definition.application !== "restart") void endSlider(); });
    control.addEventListener("pointercancel", () => { void endSlider(true); });
    control.addEventListener("blur", () => { if (definition.application !== "restart") void endSlider(); });
    row.append(labeled(definition.label, control, definition.description), output);
    if (definition.application === "restart") {
      // Structural controls preview their numeric value; reconstruction has an explicit action.
      control.removeEventListener("pointerdown", begin);
      const apply = button("Appliquer la forme", async () => {
        await run({ type: "setParameter", id: definition.id, value: Number(control.value), restart: true });
        await endSlider();
      }, "setParameter");
      row.append(apply);
      gates.push({ control: apply, available: (_state, capabilities) => capabilities.parameterIds.includes(definition.id) });
    }
    gates.push({ control, command: "setParameter", available: (_state, capabilities) => capabilities.parameterIds.includes(definition.id) && definition.engines.includes(current.document.engine) });
    updates.push(() => {
      const objects = current.document.objects.filter((object) => current.presentation.selection.includes(object.id));
      const source = objects[0] ?? current.document.defaults;
      const value = definition.id in source.parameters ? source.parameters[definition.id as keyof typeof source.parameters] : source.geometry[definition.id as keyof typeof source.geometry];
      if (document.activeElement !== control) { control.value = String(value); output.value = `${value.toFixed(definition.id === "spacing" ? 3 : 2)}${definition.unit ? ` ${definition.unit}` : ""}`; }
    });
    return row;
  }
  for (const definition of app.getParameterDefinitions()) (definition.id === "softness" || definition.id === "adhesion" || definition.id === "melt" ? material : advanced).append(parameterControl(definition));
  material.append(advanced);

  const lightPreset = select(Object.entries(LIGHT_PRESETS).map(([value]) => ({ value, label: value === "soft" ? "Studio doux" : value === "side" ? "Lumière latérale" : "Contre-jour" })).concat([{ value: "custom", label: "Personnalisé" }]));
  lightPreset.addEventListener("change", () => { void run({ type: "setLight", value: { preset: lightPreset.value as SceneDocument["light"]["preset"] } }); });
  gates.push({ control: lightPreset, command: "setLight" }); lightPanel.append(labeled("Éclairage", lightPreset));
  for (const [key, label, min, max, step] of [["azimuth", "Azimut", -180, 180, 1], ["elevation", "Hauteur", 5, 89, 1], ["intensity", "Intensité", 0, 5, 0.05]] as const) {
    const control = el("input"); control.type = "range"; control.min = String(min); control.max = String(max); control.step = String(step);
    const value = el("output", "parameter-value");
    control.addEventListener("pointerdown", () => { try { activeSlider = app.beginTransaction(`Modifier ${label.toLowerCase()}`); } catch (error) { reportError(error); } });
    control.addEventListener("keydown", (event) => {
      if (activeSlider || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      try { activeSlider = app.beginTransaction(`Modifier ${label.toLowerCase()}`); } catch (error) { reportError(error); }
    });
    control.addEventListener("input", () => { value.value = control.value; void run({ type: "setLight", value: { [key]: Number(control.value) } }); });
    control.addEventListener("change", () => { void endSlider(); }); control.addEventListener("pointercancel", () => { void endSlider(true); });
    control.addEventListener("blur", () => { void endSlider(); });
    lightPanel.append(labeled(label, control), value); gates.push({ control, command: "setLight" });
    updates.push(() => { if (document.activeElement !== control) control.value = String(current.document.light[key]); value.value = control.value; });
  }
  const floor = select([{ value: "ceramic", label: "Céramique" }, { value: "wood", label: "Bois" }, { value: "plain", label: "Clair" }]);
  floor.addEventListener("change", () => { void run({ type: "setFloor", floor: floor.value as SceneDocument["floor"] }); }); gates.push({ control: floor, command: "setFloor" });
  lightPanel.append(labeled("Sol", floor));
  const qualitySection = section("Moteur et qualité", "Changer de moteur repart de la composition initiale. Le laboratoire accepte trois objets au maximum.");
  const engine = select([{ value: "hybrid", label: "Hybride" }, { value: "volumetric", label: "Volumétrique · laboratoire" }]);
  engine.addEventListener("change", () => { engineDraft = engine.value; });
  const switchEngine = button("Repartir avec ce moteur", async () => { const result = await run({ type: "setEngine", engine: engine.value as SceneDocument["engine"], restart: true }); if (result.ok) engineDraft = null; }, "setEngine");
  gates.push({ control: engine, command: "setEngine" });
  const quality = select([{ value: "auto", label: "Auto" }, { value: "eco", label: "Éco" }, { value: "balanced", label: "Équilibré" }, { value: "high", label: "Élevé" }]);
  quality.addEventListener("change", () => { void run({ type: "setQuality", quality: quality.value as SceneDocument["quality"] }); }); gates.push({ control: quality, command: "setQuality" });
  const profile = select([{ value: "light", label: "Léger · 16 000 particules" }, { value: "standard", label: "Standard · 32 000 particules" }, { value: "extended", label: "Étendu · 64 000 particules" }]);
  profile.addEventListener("change", () => { profileDraft = profile.value; });
  const applyProfile = button("Relancer avec ce profil", async () => { const result = await run({ type: "setLabProfile", profile: profile.value as SceneDocument["labProfile"], restart: true }); if (result.ok) profileDraft = null; }, "setLabProfile");
  gates.push({ control: profile, command: "setLabProfile" });
  qualitySection.append(labeled("Moteur", engine), switchEngine, labeled("Qualité du rendu", quality), labeled("Profil du laboratoire", profile), applyProfile);
  lightPanel.append(qualitySection);

  scenePanel.append(el("p", "control-hint", "Compositions fixes pour observer la lisibilité, la fusion et la lumière."));
  for (const fixture of UI_SCENES) {
    const load = button(fixture.title, async () => { const scene = sceneForUI(fixture.id); if (scene) await run({ type: "loadScene", scene }); }, "loadScene");
    load.classList.add("scene-choice"); load.title = fixture.description; load.dataset.testid = `scene-${fixture.id}`;
    scenePanel.append(load);
  }

  const editor = el("textarea", "text-editor"); editor.rows = 2; editor.value = current.document.text; editor.spellcheck = false;
  const editorHint = el("p", "control-hint", "Appliquer reconstruit les lettres et met la simulation en pause."); editorHint.id = "jelly-editor-hint"; editor.setAttribute("aria-describedby", editorHint.id);
  editor.addEventListener("input", () => {
    draftDirty = true;
    try { const parsed = parseText(editor.value); editor.setAttribute("aria-invalid", String(!!parsed.unsupported.length)); editorHint.textContent = parsed.unsupported.length ? `Caractères non pris en charge : ${parsed.unsupported.join(" ")}` : `Capitales : ${parsed.text || "texte vide"}. Appliquer reconstruit les lettres.`; }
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
  storage.append(button("Enregistrer une copie", async () => { await library.save({ name: name.value, document: app.getState().document }); await refreshLibrary(); message("Composition enregistrée dans ce navigateur."); }), button("Afficher mes compositions", refreshLibrary));
  const importFile = el("input"); importFile.type = "file"; importFile.accept = ".json,application/json"; importFile.hidden = true;
  importFile.addEventListener("change", () => {
    const file = importFile.files?.[0]; importFile.value = ""; if (!file) return;
    if (file.size > 2_000_000) { message("Fichier trop volumineux (2 Mo maximum)."); return; }
    void file.text().then((scene) => run({ type: "loadScene", scene })).then((result) => { if (result.ok) { draftDirty = false; editor.value = app.getState().document.text; } }).catch(reportError);
  });
  storage.append(button("Importer un fichier", () => importFile.click(), "loadScene"), button("Exporter la composition", async () => downloadResult(await run({ type: "exportScene" }), `${name.value || "jelly-text"}.json`)), importFile, libraryStatus, libraryList); studio.append(storage);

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
  imageSection.append(labeled("Grand côté", size), labeled("Cadre", ratio), exportImage, imagePreview); studio.append(imageSection);
  const animation = section("Animation", "La lecture repart du début ; Arrêter revient à la scène interactive. Pendant la lecture, Pause et Reprendre restent disponibles.");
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
  animation.append(button("Enregistrer les gestes", () => run({ type: "startRecording" }), "startRecording"), button("Arrêter et exporter les gestes", async () => downloadResult(await run({ type: "stopRecording" }), "jelly-gestes.json"), "stopRecording"), playRecording, button("Arrêter la lecture", () => run({ type: "stopPlayback" }), "stopPlayback"), rewindRecording, exportAnimation, animationExportStatus, downloadAnimation);
  studio.append(animation);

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
  }); gpuCheck.disabled = !options.onGpuCheck;
  const comparisonResult = section("Résultat de la comparaison"); comparisonResult.hidden = true;
  comparisonResult.dataset.testid = "comparison-result";
  const comparisonScenario=el("select");
  for(const definition of COMPARISON_SCENARIOS){const option=el("option",undefined,definition.label);option.value=definition.id;comparisonScenario.append(option);}
  comparisonScenario.value="stretch";
  gates.push({control:comparisonScenario,command:"compare"});
  diagnostics.append(labeled("Scénario de comparaison",comparisonScenario));
  const compare = button("Comparer les moteurs", async () => {
    const result = await run({ type: "compare", scenario: comparisonScenario.value });
    if (disposed) return;
    comparisonResult.hidden = false; comparisonResult.replaceChildren();
    if (!result.ok) { comparisonResult.append(el("h3", undefined, "Comparaison non terminée"), el("p", "control-hint", result.message)); return; }
    const reportData = el("details", "comparison-raw-data");
    const reportJSON = el("pre", "diagnostic-report", JSON.stringify(result.data, null, 2) ?? "Aucune donnée reçue.");
    reportJSON.setAttribute("aria-label", "Rapport comparatif JSON"); reportJSON.tabIndex = 0;
    reportData.append(el("summary", undefined, "Données du rapport"), reportJSON);
    const view = comparisonView(result.data);
    if (!view) { comparisonResult.append(el("h3", undefined, "Rapport incompatible"), el("p", "control-hint", "Le résultat reçu ne contient pas de comparaison lisible. Aucune mesure ou capture n’est déduite."), button("Exporter le résultat JSON", () => downloadResult(result, "jelly-comparaison.json")), reportData); return; }
    comparisonResult.append(el("h3", undefined, view.title), el("p", "control-hint", view.sceneName), el("p", "control-hint", view.protocol));
    if (view.issues.length) {
      const issues = el("ul", "comparison-issues"); for (const issue of view.issues) issues.append(el("li", undefined, issue)); comparisonResult.append(issues);
    }
    comparisonResult.append(el("p", "control-hint", "Temps présentés par passage, sans classement automatique. Les buffers alloués ne représentent pas la mémoire totale du GPU."));
    const scroll = el("div", "comparison-table-scroll"); scroll.tabIndex = 0; scroll.setAttribute("role", "region"); scroll.setAttribute("aria-label", "Mesures de chaque passage de comparaison");
    const table = el("table", "comparison-table"); const header = el("thead"); const headerRow = el("tr");
    for (const title of ["Passage", "État", "Image médiane", "Image p95", "GPU médian", "Buffers", "Particules"]) { const cell = el("th", undefined, title); cell.scope = "col"; headerRow.append(cell); }
    header.append(headerRow); table.append(header);
    const body = el("tbody"); const images = el("div", "comparison-images");
    for (const row of view.rows) {
      const label = `${row.engine} · ${row.repetition ?? "?"}`; const tr = el("tr"); const name = el("th", undefined, label); name.scope = "row"; tr.append(name);
      for (const value of [row.status, milliseconds(row.frameMedianMs), milliseconds(row.frameP95Ms), milliseconds(row.gpuMedianMs), allocatedMemory(row.allocatedBytes), row.particles === null ? "Indisponible" : row.particles.toLocaleString("fr-FR")]) tr.append(el("td", undefined, value));
      body.append(tr);
      const figure = el("figure", "comparison-capture"); figure.append(el("figcaption", undefined, label));
      if (row.capture) {
        const image = el("img"); image.src = row.capture.dataURL; image.alt = `Capture réelle — ${label}`; image.loading = "lazy";
        figure.append(image, el("p", "control-hint", `Capturée à ${milliseconds(row.capture.atMs)} ; cible ${milliseconds(row.capture.targetMs)}.`));
      } else figure.append(el("p", "control-hint", "Capture indisponible."));
      if (row.error) figure.append(el("p", "control-hint", row.error));
      images.append(figure);
    }
    table.append(body); scroll.append(table); comparisonResult.append(scroll, images, button("Exporter le rapport JSON", () => downloadResult(result, "jelly-comparaison.json")), reportData);
  }, "compare");
  diagnostics.append(gpuCheck, gpuResult, compare, comparisonResult, diagnosticText);
  const cancelOperation = button("Annuler l’opération", () => run({ type: "cancelOperation" }));
  gates.push({ control: cancelOperation, command: "cancelOperation", allowBusy: true, available: (state) => state.simulation.status === "busy" || gpuCheckPending });

  function render(state: Readonly<AppState>) {
    if (disposed) return;
    current = state;
    const capabilities = app.getCapabilities();
    const selected = state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
    duplicateSelection.title = selected.length ? "Dupliquer les objets sélectionnés." : "Sélectionner au moins un objet à dupliquer.";
    deleteSelection.title = selected.length ? "Supprimer les objets sélectionnés." : "Supprimer la dernière lettre.";
    recenter.title = selected.length ? "Recentrer les objets sélectionnés." : "Recentrer toute la scène.";
    hint.dataset.bodyCount = String(state.document.objects.length);
    target.textContent = selected.length ? `${selected.length} objet${selected.length > 1 ? "s" : ""} sélectionné${selected.length > 1 ? "s" : ""}` : "Réglages des prochains objets";
    flavors.setAttribute("aria-label", selected.length ? "Couleur des objets sélectionnés" : "Couleur des prochains objets");
    const flavor = selected.length ? selected.every((object) => object.flavor === selected[0]!.flavor) ? selected[0]!.flavor : null : state.document.defaults.flavor;
    colorButtons.forEach((control, index) => { const active = COLOR_OPTIONS[index]!.id === flavor; control.setAttribute("aria-checked", String(active)); control.classList.toggle("is-active", active); control.tabIndex = active || flavor === null && index === 0 ? 0 : -1; });
    const isPlayback = state.presentation.operation === "playRecording";
    pause.textContent = isPlayback ? state.simulation.paused ? "Reprendre la lecture" : "Pause lecture" : state.simulation.paused ? "Reprendre" : "Pause";
    pause.setAttribute("aria-pressed", String(state.simulation.paused));
    playRecording.textContent = isPlayback ? "Lecture en cours" : "Lire depuis le début";
    reset.title = isPlayback ? "Arrêter la lecture avant de réinitialiser la composition." : "Rétablir la composition initiale ; cette action est annulable dans le moteur hybride.";
    rewindRecording.title = isPlayback ? "Arrêter la lecture avant de revenir au début." : "Revenir au début de l’enregistrement.";
    undo.title = state.history.undoLabel ? `Annuler : ${state.history.undoLabel}` : "Rien à annuler";
    const recipeId = selected.length ? selected.every((object) => object.recipeId === selected[0]!.recipeId) ? selected[0]!.recipeId : "custom" : state.document.defaults.recipeId;
    recipeSelect.value = recipeDraft ?? recipeId;
    applyRecipe.textContent = state.document.engine === "volumetric" ? "Repartir avec cette recette" : "Rétablir la recette";
    for (const option of recipeSelect.options) if (option.value !== "custom") option.disabled = !RECIPES.find((recipe) => recipe.id === option.value)?.engines.includes(state.document.engine);
    fusion.value = state.document.fusionMode; lightPreset.value = state.document.light.preset; floor.value = state.document.floor; quality.value = state.document.quality;
    engine.value = engineDraft ?? state.document.engine;
    profile.value = profileDraft ?? state.document.labProfile;
    for (const option of engine.options) option.disabled = !capabilities.availableEngines.includes(option.value as SceneDocument["engine"]);
    if (!draftDirty && document.activeElement !== editor) editor.value = state.document.text;
    if (document.activeElement !== name) name.value = state.document.name;
    for (const update of updates) update();
    const decisions = new Map<Gate["control"], boolean>();
    for (const gate of gates) {
      const allowBusy = typeof gate.allowBusy === "function" ? gate.allowBusy(state) : gate.allowBusy;
      const available = (!gate.command || capabilities.commands.includes(gate.command)) && (!gate.available || gate.available(state, capabilities)) && (allowBusy || state.simulation.status !== "busy" && !gpuCheckPending);
      decisions.set(gate.control, (decisions.get(gate.control) ?? true) && !!available);
    }
    for (const [control, enabled] of decisions) updateControlAvailability(control, enabled);
    // Local facade commands are independent of renderer capability declarations.
    undo.disabled = !state.history.canUndo || state.simulation.status === "busy";
    redo.disabled = !state.history.canRedo || state.simulation.status === "busy";
  }

  const shell = mountShell(root, {
    app,
    toolbar,
    trigger: settings,
    reportOcclusion: options.reportOcclusion,
    title: "Jelly Text",
    panels: [
      { id: "material", label: "Matière", content: material },
      { id: "light", label: "Lumière", content: lightPanel },
      { id: "scenes", label: "Scènes", content: scenePanel },
      { id: "studio", label: "Studio", content: studio },
      { id: "diagnostics", label: "Mesures", content: diagnostics },
    ],
    onEscape(event) {
      if (!activeSlider) return false;
      event.preventDefault();
      event.stopPropagation();
      void endSlider(true);
      return true;
    },
    onState: render,
  });
  shell.panel.append(cancelOperation);
  announce = (text, kind) => { shell.setLocalMessage(text, kind); };
  capture.setAttribute("aria-describedby", shell.status.id);

  return {
    dispose() {
      disposed = true; cleanups.forEach((cleanup) => cleanup());
      if (activeSlider) void app.cancelTransaction(activeSlider).catch(() => undefined);
      previewImage.onload = null; previewImage.onerror = null; previewImage.removeAttribute("src");
      lastImageBlob = null; imagePreviewUrl = null;
      lastAnimationBlob = null;
      for (const url of [...objectUrls, ...thumbnailUrls]) URL.revokeObjectURL(url);
      shell.dispose();
    },
    setDiagnostics(report: string) { if (!disposed) diagnosticText.textContent = report; },
    setProgress(text: string) { message(text, "info"); },
    focusCapture() { if (!capture.disabled) capture.focus({ preventScroll: true }); },
  };
}
