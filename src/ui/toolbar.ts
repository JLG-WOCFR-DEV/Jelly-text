import {
  COLOR_OPTIONS,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type JellyApp,
} from "../app/index.ts";
import { consumeTextInput } from "./text-input.ts";
import { bindSceneIsolation, createButton, el } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type ToolbarOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
};

type Gate = {
  control: HTMLButtonElement | HTMLInputElement;
  command?: AppCommand["type"];
  available?: (state: Readonly<AppState>, capabilities: Readonly<EngineCapabilities>) => boolean;
  allowBusy?: boolean | ((state: Readonly<AppState>) => boolean);
};

export type ToolbarHandle = {
  element: HTMLElement;
  capture: HTMLInputElement;
  settings: HTMLButtonElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  focusCapture(): void;
};

export function mountToolbar(app: JellyApp, options: ToolbarOptions): ToolbarHandle {
  const { run, onError, extraBusy } = options;
  const gates: Gate[] = [];
  const cleanups: (() => void)[] = [];

  const element = el("div", "toolbar shell-toolbar");
  element.setAttribute("role", "toolbar");
  element.setAttribute("aria-label", "Jelly Text");
  element.dataset.testid = "chrome-toolbar";
  cleanups.push(bindSceneIsolation(element));

  const hint = el("p", "hint", "Tape, attrape, rapproche.");
  hint.dataset.testid = "hint";

  const capture = el("input", "type-capture");
  capture.type = "text";
  capture.autocomplete = "off";
  capture.spellcheck = false;
  capture.placeholder = "Aa";
  capture.setAttribute("aria-label", "Ajouter du texte en gelée");
  capture.dataset.testid = "type-capture";
  cleanups.push(consumeTextInput(capture, (text) => {
    void run({ type: "addText", text }).then((result) => {
      capture.setAttribute("aria-invalid", String(!result.ok));
      if (!result.ok && !capture.value) capture.value = text;
    });
  }));
  gates.push({ control: capture, command: "addText" });

  const flavors = el("div", "flavors");
  flavors.setAttribute("role", "radiogroup");
  flavors.setAttribute("aria-label", "Couleur");
  const colorButtons = COLOR_OPTIONS.map((color) => {
    const control = createButton("", () => run({ type: "setColor", flavor: color.id }), onError);
    control.className = "flavor";
    control.setAttribute("role", "radio");
    control.setAttribute("aria-label", color.label);
    control.title = color.label;
    control.style.setProperty("--flavor", color.swatch);
    control.dataset.testid = `flavor-${color.id}`;
    gates.push({ control, command: "setColor" });
    flavors.append(control);
    return control;
  });
  flavors.addEventListener("keydown", (event) => {
    const index = colorButtons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? colorButtons.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + colorButtons.length) % colorButtons.length;
    colorButtons[next]!.focus();
    colorButtons[next]!.click();
  });

  const pause = createButton("Pause", () => run({ type: "setPaused", paused: !app.getState().simulation.paused }), onError);
  pause.dataset.testid = "pause";
  gates.push({
    control: pause,
    command: "setPaused",
    allowBusy: (state) => state.presentation.operation === "playRecording",
  });

  const frame = createButton("Tout cadrer", () => run({ type: "frameAll" }), onError);
  frame.dataset.testid = "frame-all";
  gates.push({ control: frame, command: "frameAll" });

  const undo = createButton("Annuler", () => run({ type: "undo" }), onError);
  undo.dataset.testid = "undo";
  gates.push({ control: undo, available: (state) => state.history.canUndo });

  const settings = createButton("Réglages", () => run({ type: "openPanel", panel: app.getState().presentation.panel ? null : "material" }), onError);
  settings.setAttribute("aria-controls", "jelly-settings");
  settings.dataset.testid = "settings";

  const reset = createButton("Réinitialiser", () => run({ type: "reset" }), onError);
  reset.dataset.testid = "reset";
  gates.push({ control: reset, command: "reset" });

  element.append(hint, capture, flavors, pause, frame, undo, settings, reset);

  function render(state: Readonly<AppState>): void {
    const capabilities = app.getCapabilities();
    const selected = state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
    hint.dataset.bodyCount = String(state.document.objects.length);
    flavors.setAttribute("aria-label", selected.length ? "Couleur des objets sélectionnés" : "Couleur des prochains objets");
    const flavor = selected.length ? selected.every((object) => object.flavor === selected[0]!.flavor) ? selected[0]!.flavor : null : state.document.defaults.flavor;
    colorButtons.forEach((control, index) => {
      const active = COLOR_OPTIONS[index]!.id === flavor;
      control.setAttribute("aria-checked", String(active));
      control.classList.toggle("is-active", active);
      control.tabIndex = active || flavor === null && index === 0 ? 0 : -1;
    });
    const isPlayback = state.presentation.operation === "playRecording";
    pause.textContent = isPlayback ? state.simulation.paused ? "Reprendre la lecture" : "Pause lecture" : state.simulation.paused ? "Reprendre" : "Pause";
    pause.setAttribute("aria-pressed", String(state.simulation.paused));
    reset.title = isPlayback ? "Arrêter la lecture avant de réinitialiser la composition." : "Rétablir la composition initiale ; cette action est annulable dans le moteur hybride.";
    undo.title = state.history.undoLabel ? `Annuler : ${state.history.undoLabel}` : "Rien à annuler";
    settings.setAttribute("aria-expanded", String(state.presentation.panel !== null));
    const extra = extraBusy?.() === true;
    const decisions = new Map<Gate["control"], boolean>();
    for (const gate of gates) {
      const allowBusy = typeof gate.allowBusy === "function" ? gate.allowBusy(state) : gate.allowBusy;
      const available = (!gate.command || capabilities.commands.includes(gate.command)) && (!gate.available || gate.available(state, capabilities)) && (allowBusy || state.simulation.status !== "busy" && !extra);
      decisions.set(gate.control, (decisions.get(gate.control) ?? true) && !!available);
    }
    for (const [control, enabled] of decisions) updateControlAvailability(control, enabled);
    undo.disabled = !state.history.canUndo || state.simulation.status === "busy" || extra;
  }

  return {
    element,
    capture,
    settings,
    dispose() {
      cleanups.forEach((cleanup) => {
        cleanup();
      });
    },
    render,
    focusCapture() {
      if (!capture.disabled) capture.focus({ preventScroll: true });
    },
  };
}
