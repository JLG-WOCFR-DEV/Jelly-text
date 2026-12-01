import { parseText, type AppCommand, type AppState, type CommandResult, type JellyApp } from "../app/index.ts";
import { createButton, el, labeled } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";
import { sceneTextSignal } from "./scene-text-signal.ts";
import type { SceneTextSignal } from "../services/scene-reading.ts";

export type TextEditorOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  onSceneTextInput?: (signal: SceneTextSignal) => void;
};

export type TextEditorHandle = {
  element: HTMLElement;
  editor: HTMLTextAreaElement;
  isDirty(): boolean;
  acceptDocument(): void;
  dispose(): void;
  render(state: Readonly<AppState>): void;
};

const IDLE_HINT = "Les boules restent. Appliquer remplace les lettres et met la simulation en pause.";

function previewCopy(value: string): { invalid: boolean; text: string } {
  try {
    const parsed = parseText(value);
    if (parsed.unsupported.length) {
      return { invalid: true, text: `Caractères non pris en charge : ${parsed.unsupported.join(" ")}` };
    }
    return {
      invalid: false,
      text: `Capitales : ${parsed.text || "texte vide"}. Les boules restent. Appliquer remplace les lettres.`,
    };
  } catch (error) {
    return { invalid: true, text: error instanceof Error ? error.message : String(error) };
  }
}

export function mountTextEditor(app: JellyApp, options: TextEditorOptions): TextEditorHandle {
  const { run, onError, extraBusy } = options;
  const element = el("section", "text-editor-panel");
  element.dataset.testid = "text-editor-panel";

  const editor = el("textarea", "text-editor");
  editor.rows = 6;
  editor.spellcheck = false;
  editor.dataset.testid = "text-editor";
  editor.value = app.getState().document.text;

  const hint = el("p", "control-hint", IDLE_HINT);
  hint.id = "jelly-editor-hint";
  hint.dataset.testid = "text-editor-hint";
  editor.setAttribute("aria-describedby", hint.id);

  let dirty = false;
  let composing = false;
  let disposed = false;
  const signalText = () => {
    if (!composing && !editor.disabled) options.onSceneTextInput?.(sceneTextSignal(editor));
  };
  const endAttention = () => options.onSceneTextInput?.(null);

  const syncAvailability = (): void => {
    if (disposed) return;
    const state = app.getState();
    const capabilities = app.getCapabilities();
    const busy = state.simulation.status === "busy" || !!extraBusy?.();
    const canApply = capabilities.commands.includes("applyText") && !busy && !composing;
    updateControlAvailability(editor, canApply);
    updateControlAvailability(apply, canApply);
    updateControlAvailability(discard, dirty && !busy);
  };

  const paintPreview = (): void => {
    if (disposed) return;
    if (!dirty) {
      editor.removeAttribute("aria-invalid");
      hint.textContent = IDLE_HINT;
    } else {
      const preview = previewCopy(editor.value);
      editor.setAttribute("aria-invalid", String(preview.invalid));
      hint.textContent = preview.text;
    }
    syncAvailability();
  };

  const apply = createButton("Appliquer le texte", () => {
    if (composing) return;
    void run({ type: "applyText", text: editor.value })
      .then((result) => {
        if (disposed) return;
        if (result.ok) {
          endAttention();
          dirty = false;
          editor.value = app.getState().document.text;
          paintPreview();
          return;
        }
        paintPreview();
      })
      .catch((error) => onError?.(error));
  });
  apply.dataset.testid = "apply-text";

  const discard = createButton("Annuler le brouillon", () => {
    endAttention();
    dirty = false;
    composing = false;
    editor.value = app.getState().document.text;
    paintPreview();
  });
  discard.dataset.testid = "discard-text-draft";

  const onCompositionStart = (): void => {
    endAttention();
    composing = true;
    syncAvailability();
  };
  const onCompositionEnd = (): void => {
    composing = false;
    dirty = true;
    paintPreview();
    signalText();
  };
  const onInput = (event: Event): void => {
    dirty = true;
    if (composing || (event as InputEvent).isComposing) return;
    paintPreview();
    signalText();
  };
  editor.addEventListener("compositionstart", onCompositionStart);
  editor.addEventListener("compositionend", onCompositionEnd);
  editor.addEventListener("input", onInput);
  editor.addEventListener("blur", endAttention);
  editor.addEventListener("focus", signalText);
  editor.addEventListener("keyup", signalText);
  editor.addEventListener("click", signalText);

  element.append(labeled("Composition", editor), hint, apply, discard);

  const acceptDocument = (): void => {
    endAttention();
    dirty = false;
    composing = false;
    editor.value = app.getState().document.text;
    paintPreview();
  };

  return {
    element,
    editor,
    isDirty: () => dirty,
    acceptDocument,
    dispose() {
      if (disposed) return;
      disposed = true;
      endAttention();
      editor.removeEventListener("compositionstart", onCompositionStart);
      editor.removeEventListener("compositionend", onCompositionEnd);
      editor.removeEventListener("input", onInput);
      editor.removeEventListener("blur", endAttention);
      editor.removeEventListener("focus", signalText);
      editor.removeEventListener("keyup", signalText);
      editor.removeEventListener("click", signalText);
      element.replaceChildren();
    },
    render(state: Readonly<AppState>) {
      if (disposed) return;
      if (!dirty && document.activeElement !== editor) {
        editor.value = state.document.text;
      }
      paintPreview();
    },
  };
}
