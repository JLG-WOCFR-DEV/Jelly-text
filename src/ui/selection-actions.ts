import type { AppCommand, AppState, CommandResult, JellyApp } from "../app/index.ts";
import { createButton, section } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type SelectionActionsOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
};

export type SelectionActionsHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
};

export function mountSelectionActions(app: JellyApp, options: SelectionActionsOptions): SelectionActionsHandle {
  const { run, onError, extraBusy } = options;
  const element = section("Sélection");
  element.dataset.testid = "selection-actions";

  const duplicate = createButton("Dupliquer", () => run({ type: "duplicateSelection" }), onError);
  duplicate.dataset.testid = "duplicate-selection";
  const remove = createButton("Supprimer", () => run({ type: "deleteSelection" }), onError);
  remove.dataset.testid = "delete-selection";
  const recenter = createButton("Recentrer", () => run({ type: "recenter" }), onError);
  recenter.dataset.testid = "recenter-selection";
  const align = createButton("Aligner en hauteur", () => run({ type: "alignSelection", axis: "y" }), onError);
  align.dataset.testid = "align-selection";
  const alignX = createButton("Aligner en X", () => run({ type: "alignSelection", axis: "x" }), onError);
  const alignZ = createButton("Aligner en Z", () => run({ type: "alignSelection", axis: "z" }), onError);
  alignX.dataset.testid = "align-selection-x";
  alignZ.dataset.testid = "align-selection-z";
  const undo = createButton("Annuler", () => run({ type: "undo" }), onError);
  undo.dataset.testid = "selection-undo";
  const redo = createButton("Rétablir", () => run({ type: "redo" }), onError);
  redo.dataset.testid = "selection-redo";

  element.append(duplicate, remove, recenter, align, alignX, alignZ, undo, redo);

  let disposed = false;

  return {
    element,
    dispose() {
      if (disposed) return;
      disposed = true;
      element.replaceChildren();
    },
    render(state: Readonly<AppState>) {
      if (disposed) return;
      const capabilities = app.getCapabilities();
      const busy = state.simulation.status === "busy" || !!extraBusy?.() || !!state.presentation.transaction;
      const selected = state.presentation.selection.length;
      const hasLetter = state.document.objects.some((object) => object.char !== "blob");
      const command = (type: AppCommand["type"]): boolean => capabilities.commands.includes(type);

      duplicate.title = selected ? "Dupliquer les objets sélectionnés." : "Sélectionner au moins un objet à dupliquer.";
      remove.title = selected ? "Supprimer les objets sélectionnés." : "Supprimer la dernière lettre.";
      recenter.title = selected ? "Recentrer les objets sélectionnés." : "Recentrer toute la scène.";
      align.title =
        selected >= 2 ? "Aligner les objets sélectionnés en hauteur." : "Sélectionner au moins deux objets à aligner.";
      undo.title = state.history.undoLabel ? `Annuler : ${state.history.undoLabel}` : "Rien à annuler";
      redo.title = state.history.redoLabel ? `Rétablir : ${state.history.redoLabel}` : "Rien à rétablir";

      updateControlAvailability(duplicate, !busy && command("duplicateSelection") && selected > 0);
      updateControlAvailability(remove, !busy && command("deleteSelection") && (selected > 0 || hasLetter));
      updateControlAvailability(recenter, !busy && command("recenter") && state.document.objects.length > 0);
      updateControlAvailability(align, !busy && command("alignSelection") && selected >= 2);
      for (const control of [alignX, alignZ]) {
        control.title =
          selected >= 2
            ? "Aligner les objets sélectionnés sur cet axe."
            : "Sélectionner au moins deux objets à aligner.";
        updateControlAvailability(control, !busy && command("alignSelection") && selected >= 2);
      }
      updateControlAvailability(undo, !busy && capabilities.history && state.history.canUndo);
      updateControlAvailability(redo, !busy && capabilities.history && state.history.canRedo);
    },
  };
}
