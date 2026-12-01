import type { AppState, JellyApp } from "../app/index.ts";
import { effectiveWaveMode, WAVE_LABELS, WAVE_MODES } from "../physics/wave-machine.ts";
import { createButton, el } from "./controls.ts";
import { hasBasin } from "../app/floor.ts";
import { updateControlAvailability } from "./control-state.ts";
import type { LightPanelOptions } from "./light-panel.ts";

/** The document keeps the requested mode; reduced motion changes its effective mode. */
export function mountWaveControls(app: JellyApp, options: LightPanelOptions) {
  const element = el("div", "wave-controls");
  element.dataset.testid = "wave-controls";
  const title = el("span", "control-label", "Machine à vagues");
  const group = el("div", "wave-modes");
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", "Machine à vagues");
  const hint = el("p", "control-hint");
  hint.id = "wave-mode-help";
  hint.setAttribute("aria-live", "polite");
  group.setAttribute("aria-describedby", hint.id);
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  let current = app.getState();
  const buttons = WAVE_MODES.map((mode) => {
    const button = createButton(
      WAVE_LABELS[mode],
      () => options.run({ type: "setWaveMachine", mode }),
      options.onError,
    );
    button.dataset.testid = `wave-mode-${mode}`;
    button.setAttribute("role", "radio");
    group.append(button);
    return button;
  });
  group.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    const enabled = buttons.filter((button) => !button.disabled);
    if (!enabled.length) return;
    const focused = enabled.indexOf(document.activeElement as HTMLButtonElement);
    const index = focused >= 0 ? focused : enabled.findIndex((button) => button.tabIndex === 0);
    const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    const next =
      event.key === "Home"
        ? enabled[0]!
        : event.key === "End"
          ? enabled[enabled.length - 1]!
          : enabled[(index + delta + enabled.length) % enabled.length]!;
    event.preventDefault();
    next.focus();
    next.click();
  });
  element.append(title, group, hint);
  function render(state: Readonly<AppState>): void {
    current = state;
    const laboratory = state.document.engine !== "hybrid";
    element.hidden = !hasBasin(state.document.floor) && !laboratory;
    element.inert = element.hidden;
    const mode = effectiveWaveMode(state.document.waveMachine?.mode ?? "off", media.matches);
    const available =
      !laboratory &&
      hasBasin(state.document.floor) &&
      state.simulation.status !== "busy" &&
      !options.extraBusy?.() &&
      app.getCapabilities().commands.includes("setWaveMachine");
    const description = laboratory
      ? "La machine à vagues nécessite le bassin en mode Hybride."
      : media.matches
        ? "Mouvement réduit : machine limitée à Douce."
        : "Tu peux aussi toucher le caisson au bord du bassin.";
    // Avoid repeatedly announcing identical live-region text on simulation updates.
    if (hint.textContent !== description) hint.textContent = description;
    buttons.forEach((button, index) => {
      const selected = WAVE_MODES[index] === mode;
      button.setAttribute("aria-checked", String(selected));
      button.classList.toggle("is-selected", selected);
      button.tabIndex = selected ? 0 : -1;
      updateControlAvailability(button, available && (!media.matches || index < 2));
    });
  }
  const onPreference = (): void => render(current);
  media.addEventListener("change", onPreference);
  return {
    element,
    render,
    dispose() {
      media.removeEventListener("change", onPreference);
    },
  };
}
