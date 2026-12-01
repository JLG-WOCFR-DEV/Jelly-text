import type { AppState, InteractionMode } from "../app/types.ts";
import { bindSceneIsolation, createButton, el } from "./controls.ts";

/** A selected character advertises the control mode next to the playground. */
export function mountMascotSelection(options: { onExplore: () => void; extraBusy?: () => boolean }) {
  const element = el("div", "mascot-selection");
  element.dataset.testid = "mascot-selection";
  const isolate = bindSceneIsolation(element);
  const copy = el("div"),
    title = el("span", "control-label", "Mascotte sélectionnée");
  copy.append(title, el("small", "control-hint", "Prends le contrôle · ZQSD, Espace"));
  let available = false;
  const button = createButton("Incarner", () => {
    if (available) options.onExplore();
  });
  button.dataset.testid = "mascot-selection-explore";
  button.setAttribute("aria-label", "Incarner cette mascotte");
  element.append(copy, button);
  element.hidden = true;
  element.inert = true;
  return {
    element,
    render: (state: Readonly<AppState>, mode: InteractionMode) => {
      const selected = state.document.objects.find(
        (object) => object.mascot && state.presentation.selection.includes(object.id),
      );
      const visible = !!selected && mode !== "explore";
      element.hidden = !visible;
      element.inert = !visible;
      available =
        visible &&
        state.document.engine === "hybrid" &&
        !state.presentation.transaction &&
        state.simulation.status !== "busy" &&
        state.simulation.status !== "error" &&
        !options.extraBusy?.();
      button.disabled = !available;
    },
    dispose: () => {
      available = false;
      isolate();
      element.remove();
    },
  };
}
