import { editableKeyboardContext } from "../input.ts";
import type { AppCommand, JellyApp } from "../app/index.ts";

export function mountEditorShortcuts(
  app: JellyApp,
  options: {
    run(command: AppCommand): Promise<unknown>;
    save(): void;
    color?: () => void;
    isExploring(): boolean;
    extraBusy?: () => boolean;
    onError?: (error: unknown) => void;
  },
): () => void {
  const onKey = (event: KeyboardEvent) => {
    const candidates = [event.target, document.activeElement, ...(event.composedPath?.() ?? [])];
    const protectedSelectors = ["input", "textarea", "select", "[contenteditable]", '[role="dialog"]', '[role="menu"]'];
    if (
      candidates.some(
        (node) => node instanceof Element && protectedSelectors.some((selector) => node.closest(selector)),
      )
    )
      return;
    if (
      !event.defaultPrevented &&
      !event.repeat &&
      !event.isComposing &&
      !event.altKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      event.key.toLowerCase() === "c" &&
      !editableKeyboardContext(event)
    ) {
      const state = app.getState();
      if (
        state.simulation.status === "busy" ||
        state.presentation.transaction ||
        options.extraBusy?.() ||
        options.isExploring()
      )
        return;
      event.preventDefault();
      options.color?.();
      return;
    }
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.altKey ||
      !(event.metaKey || event.ctrlKey)
    )
      return;
    const state = app.getState();
    if (
      state.simulation.status === "busy" ||
      state.presentation.transaction ||
      options.extraBusy?.() ||
      options.isExploring()
    )
      return;
    const key = event.key.toLowerCase();
    let command: AppCommand | undefined;
    if (key === "a" && !event.shiftKey)
      command = { type: "select", ids: state.document.objects.map((object) => object.id) };
    if (
      key === "d" &&
      !event.shiftKey &&
      state.presentation.selection.length &&
      app.getCapabilities().commands.includes("duplicateSelection")
    )
      command = { type: "duplicateSelection" };
    if (key === "e" && event.shiftKey) command = { type: "openPanel", panel: "export" };
    if (key === "s" && !event.shiftKey) {
      event.preventDefault();
      options.save();
      return;
    }
    if (!command) return;
    event.preventDefault();
    void options.run(command).catch((error) => options.onError?.(error));
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
