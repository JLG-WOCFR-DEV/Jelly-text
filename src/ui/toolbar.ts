import type { AppCommand, AppState, CommandResult, JellyApp, InteractionMode } from "../app/index.ts";
import { bindSceneIsolation, createButton, createIconButton, el, labeled, setControlName } from "./controls.ts";

export type ToolbarOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  onModeChange?: (mode: InteractionMode) => void;
  onBounce?: () => void;
  onExploreReturn?: () => void;
  onAddOpen?: () => void;
};
export type ToolbarHandle = {
  element: HTMLElement;
  capture: HTMLInputElement;
  settings: HTMLButtonElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  setMode(mode: InteractionMode): void;
  focusCapture(): void;
  closeAdd(): boolean;
};

export function mountToolbar(app: JellyApp, options: ToolbarOptions): ToolbarHandle {
  const { run, onError } = options;
  const element = el("div", "toolbar shell-toolbar");
  element.setAttribute("role", "toolbar");
  element.setAttribute("aria-label", "Jelly Text");
  element.dataset.testid = "chrome-toolbar";
  const isolate = bindSceneIsolation(element);
  let mode: InteractionMode = "move";
  let disposed = false;
  let submitting = false;
  let latest = app.getState();
  const group = (label: string) => {
    const node = el("div", "toolbar-group");
    node.setAttribute("role", "group"); node.setAttribute("aria-label", label);
    return node;
  };
  const history = group("Historique");
  const undo = createIconButton("Annuler", "undo", () => run({ type: "undo" }), onError);
  const redo = createIconButton("Rétablir", "redo", () => run({ type: "redo" }), onError);
  undo.dataset.testid = "undo"; redo.dataset.testid = "redo";
  history.append(undo, redo);
  const tools = group("Manipuler les objets");
  const chooseMode = (next: InteractionMode) => { mode = next; options.onModeChange?.(next); render(latest); };
  const move = createIconButton("Déplacer les objets", "move", () => chooseMode("move"), onError);
  const deform = createIconButton("Malaxer la gelée", "hand", () => chooseMode("deform"), onError);
  const bounce = createIconButton("Faire rebondir", "bounce", () => options.onBounce?.(), onError);
  const explore = createIconButton("Explorer", "explore", () => chooseMode(mode === "explore" ? "move" : "explore"), onError);
  const home = createIconButton("Revenir au départ", "home", () => options.onExploreReturn?.(), onError);
  move.dataset.testid = "tool-move"; deform.dataset.testid = "tool-deform";
  bounce.dataset.testid = "tool-bounce"; explore.dataset.testid = "tool-explore"; home.dataset.testid = "tool-explore-return";
  tools.append(move, deform, bounce, explore, home);
  const view = group("Vue et lecture");
  const frame = createIconButton("Tout cadrer", "frame", () => run({ type: "frameAll" }), onError);
  const pause = createIconButton("Pause", "pause", () => run({ type: "setPaused", paused: !app.getState().simulation.paused }), onError);
  frame.dataset.testid = "frame-all"; pause.dataset.testid = "pause";
  view.append(frame, pause);
  const utility = group("Aide et réglages");
  const settings = createIconButton("Réglages", "settings", () => {
    closeAdd(false);
    return run({ type: "openPanel", panel: app.getState().presentation.panel ? null : "material" });
  }, onError);
  settings.dataset.testid = "settings";
  utility.append(settings);

  const add = createButton("Ajouter", () => setAddOpen(panel.hidden), onError);
  add.classList.add("add-trigger"); add.dataset.testid = "open-add";
  add.setAttribute("aria-controls", "jelly-add"); add.setAttribute("aria-expanded", "false");
  const panel = el("section", "add-popover");
  panel.id = "jelly-add"; panel.dataset.testid = "add-panel";
  panel.setAttribute("aria-label", "Ajouter à la scène"); panel.hidden = panel.inert = true;
  const head = el("div", "add-head");
  const close = createIconButton("Fermer l’ajout", "close", () => { closeAdd(true); }, onError);
  head.append(el("h2", undefined, "Ajouter à la scène"), close);
  const form = el("form", "add-text-form");
  const capture = el("input", "add-text-input");
  capture.type = "text"; capture.autofocus = false; capture.autocomplete = "off"; capture.spellcheck = false;
  capture.maxLength = 120; capture.placeholder = "Un mot, une initiale…";
  capture.dataset.testid = "type-capture"; capture.setAttribute("aria-label", "Texte à ajouter");
  const submit = el("button", "chrome-button add-text-submit", "Ajouter le texte"); submit.type = "submit";
  submit.dataset.testid = "add-text";
  form.append(labeled("Texte", capture), submit);
  const insert = async (command: AppCommand) => {
    if (submitting) return;
    submitting = true; render(latest);
    try {
      const result = await run(command);
      if (disposed) return;
      if (result.ok) { if (command.type === "addText") capture.value = ""; closeAdd(true); }
      else capture.setAttribute("aria-invalid", "true");
    } catch (error) { onError?.(error); }
    finally { submitting = false; if (!disposed) render(latest); }
  };
  const onSubmit = (event: Event) => { event.preventDefault(); if (capture.value.trim()) void insert({ type: "addText", text: capture.value }); };
  form.addEventListener("submit", onSubmit);
  const onInput = () => { capture.removeAttribute("aria-invalid"); render(latest); };
  capture.addEventListener("input", onInput);
  const objects = el("div", "add-objects");
  const blob = createButton("Goutte", () => insert({ type: "addBlob" }), onError);
  const mascot = createButton("Mascotte", () => insert({ type: "addBlob", mascot: true }), onError);
  const block = createButton("Bloc", () => insert({ type: "addBlob", prop: "block" }), onError);
  const ramp = createButton("Rampe", () => insert({ type: "addBlob", prop: "ramp" }), onError);
  blob.dataset.testid = "add-blob"; mascot.dataset.testid = "add-mascot";
  block.dataset.testid = "add-block"; ramp.dataset.testid = "add-ramp";
  blob.classList.add("object-choice"); mascot.classList.add("object-choice");
  block.classList.add("object-choice"); ramp.classList.add("object-choice");
  const blobIcon = el("span", "object-preview preview-drop"); blobIcon.setAttribute("aria-hidden", "true");
  const mascotIcon = el("span", "object-preview preview-mascot"); mascotIcon.setAttribute("aria-hidden", "true");
  const blockIcon = el("span", "object-preview preview-block"); blockIcon.setAttribute("aria-hidden", "true");
  const rampIcon = el("span", "object-preview preview-ramp"); rampIcon.setAttribute("aria-hidden", "true");
  blob.append(blobIcon); mascot.append(mascotIcon); block.append(blockIcon); ramp.append(rampIcon);
  objects.append(blob, mascot);
  const props = el("div", "add-objects");
  props.append(block, ramp);
  panel.append(head, form, el("p", "add-section-label", "Objets en gelée"), objects, el("p", "add-section-label", "Obstacles"), props);
  element.append(history, tools, view, utility, add, panel);

  function setAddOpen(open: boolean): void {
    panel.hidden = panel.inert = !open;
    add.setAttribute("aria-expanded", String(open));
    if (open) { options.onAddOpen?.(); void run({ type: "openPanel", panel: null }); capture.focus({ preventScroll: true }); }
    window.dispatchEvent(new Event("resize"));
  }
  function closeAdd(focus = false): boolean {
    if (panel.hidden) return false;
    setAddOpen(false); if (focus) add.focus({ preventScroll: true }); return true;
  }
  const outside = (event: PointerEvent) => { if (event.target instanceof Node && !element.contains(event.target)) closeAdd(false); };
  document.addEventListener("pointerdown", outside);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && closeAdd(true)) { event.preventDefault(); event.stopPropagation(); }
  };
  element.addEventListener("keydown", onKey);
  function render(state: Readonly<AppState>): void {
    latest = state;
    const capabilities = app.getCapabilities();
    const busy = state.simulation.status === "busy" || options.extraBusy?.() === true || submitting;
    undo.disabled = busy || !state.history.canUndo;
    redo.disabled = busy || !state.history.canRedo;
    undo.title = state.history.undoLabel ? `Annuler : ${state.history.undoLabel}` : "Rien à annuler";
    redo.title = state.history.redoLabel ? `Rétablir : ${state.history.redoLabel}` : "Rien à rétablir";
    frame.disabled = busy || !capabilities.commands.includes("frameAll");
    move.disabled = busy || !capabilities.commands.includes("moveObjects"); deform.disabled = busy;
    bounce.disabled = busy || !capabilities.commands.includes("moveObjects") || mode === "explore";
    explore.disabled = busy || !capabilities.commands.includes("moveObjects");
    home.disabled = busy || mode !== "explore";
    home.hidden = mode !== "explore";
    move.setAttribute("aria-pressed", String(mode === "move"));
    deform.setAttribute("aria-pressed", String(mode === "deform"));
    explore.setAttribute("aria-pressed", String(mode === "explore"));
    bounce.setAttribute("aria-pressed", "false");
    element.dataset.tool = mode;
    const playback = state.presentation.operation === "playRecording";
    pause.disabled = (busy && !playback) || !capabilities.commands.includes("setPaused");
    const name = playback
      ? state.simulation.paused ? "Reprendre la lecture" : "Pause lecture"
      : state.simulation.status === "error" ? "Réessayer"
      : state.simulation.paused ? "Reprendre" : "Pause";
    setControlName(pause, name); pause.dataset.icon = state.simulation.paused ? "play" : "pause";
    pause.setAttribute("aria-pressed", String(state.simulation.paused));
    capture.disabled = busy || !capabilities.commands.includes("addText");
    submit.disabled = capture.disabled || !capture.value.trim();
    blob.disabled = busy || mode === "explore" || !capabilities.commands.includes("addBlob");
    mascot.disabled = blob.disabled; block.disabled = blob.disabled; ramp.disabled = blob.disabled;
    add.disabled = busy || mode === "explore" || (blob.disabled && capture.disabled);
    settings.setAttribute("aria-expanded", String(state.presentation.panel !== null));
  }
  render(latest);
  return { element, capture, settings, render, closeAdd,
    setMode(next: InteractionMode) { mode = next; render(latest); },
    focusCapture() { if (!add.disabled) setAddOpen(true); },
    dispose() { disposed = true; isolate(); form.removeEventListener("submit", onSubmit); capture.removeEventListener("input", onInput); element.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", outside); },
  };
}
