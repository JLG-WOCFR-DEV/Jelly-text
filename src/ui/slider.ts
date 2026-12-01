/** Shared range slider: one transaction per gesture, preview on input, commit once. */

import { createButton, el, labeled } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

const GESTURE_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"];

export type SliderSpec = {
  id: string;
  label: string;
  description?: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
  application?: "immediate" | "restart";
  digits?: number;
  /** Custom display (and spoken value), e.g. "19 h 30". */
  format?: (value: number) => string;
};

export function formatParameterValue(definition: SliderSpec, value: number): string {
  if (definition.format) return definition.format(value);
  const digits = definition.digits ?? (definition.id === "spacing" ? 3 : 2);
  return `${value.toFixed(digits)}${definition.unit ? ` ${definition.unit}` : ""}`;
}

export type ParameterSliderOptions = {
  definition: SliderSpec;
  waitForIdle: () => Promise<void>;
  onBegin: () => Promise<unknown> | void;
  onPreview: (value: number) => Promise<unknown> | void;
  onCommit: () => Promise<unknown> | void;
  onCancel: () => Promise<unknown> | void;
  onApplyRestart?: (value: number) => Promise<unknown> | void;
  onError?: (error: unknown) => void;
};

export type ParameterSliderHandle = {
  element: HTMLElement;
  control: HTMLInputElement;
  apply?: HTMLButtonElement;
  dispose(): void;
  render(options: { value: number; mixed: boolean; enabled: boolean; applyEnabled?: boolean }): void;
  isEditing(): boolean;
  abort(): void;
};

export function createParameterSlider(options: ParameterSliderOptions): ParameterSliderHandle {
  const { definition, waitForIdle, onBegin, onPreview, onCommit, onCancel, onApplyRestart, onError } = options;
  const restart = definition.application === "restart";
  const row = el("div", "parameter-row");
  row.dataset.testid = `parameter-${definition.id}`;
  const control = el("input");
  control.type = "range";
  control.min = String(definition.min);
  control.max = String(definition.max);
  control.step = String(definition.step);
  control.dataset.testid = `slider-${definition.id}`;
  const output = el("output", "parameter-value");
  output.dataset.testid = `parameter-value-${definition.id}`;

  let editing = false;
  let starting: Promise<void> | null = null;
  let generation = 0;
  let mixed = false;
  const cleanups: (() => void)[] = [];

  const show = (value: number, asMixed = mixed): void => {
    output.value = asMixed ? "Plusieurs valeurs" : formatParameterValue(definition, value);
    control.setAttribute("aria-valuetext", output.value);
    row.classList.toggle("is-mixed", asMixed);
  };

  const begin = (): Promise<void> => {
    if (restart || control.disabled) return Promise.resolve();
    if (editing) return Promise.resolve();
    if (starting) return starting;
    const admitted = generation;
    starting = waitForIdle()
      .then(() => onBegin())
      .then(() => {
        if (control.disabled || admitted !== generation) return;
        mixed = false;
        editing = true;
      });
    void starting
      .catch((error) => {
        onError?.(error);
      })
      .finally(() => {
        starting = null;
      });
    return starting;
  };

  const finish = (cancel: boolean): void => {
    if (!editing) return;
    editing = false;
    void Promise.resolve(cancel ? onCancel() : onCommit()).catch((error) => {
      onError?.(error);
    });
  };

  const onPointerDown = (): void => {
    void begin();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && editing) {
      event.preventDefault();
      event.stopPropagation();
      finish(true);
      return;
    }
    if (!GESTURE_KEYS.includes(event.key)) return;
    void begin();
  };
  const onInput = (): void => {
    mixed = false;
    const value = Number(control.value);
    show(value, false);
    if (restart) return;
    void begin()
      .then(() => {
        if (editing) return onPreview(value);
      })
      .catch((error) => {
        onError?.(error);
      });
  };
  const onChange = (): void => {
    // Native keyboard ranges emit input and change in the same event turn.
    // Let admission and the input preview enqueue before committing the gesture.
    if (!restart)
      void Promise.resolve(starting)
        .then(() => finish(false))
        .catch(onError);
  };
  const onPointerCancel = (): void => {
    abortEditing();
  };
  const onBlur = (): void => {
    if (!restart)
      void Promise.resolve(starting)
        .then(() => finish(false))
        .catch(onError);
  };
  function abortEditing(): void {
    generation++;
    if (editing) finish(true);
    else if (starting) void starting.then(() => onCancel()).catch(onError);
  }

  control.addEventListener("pointerdown", onPointerDown);
  control.addEventListener("keydown", onKeyDown);
  control.addEventListener("input", onInput);
  control.addEventListener("change", onChange);
  control.addEventListener("pointercancel", onPointerCancel);
  control.addEventListener("blur", onBlur);
  cleanups.push(() => {
    control.removeEventListener("pointerdown", onPointerDown);
    control.removeEventListener("keydown", onKeyDown);
    control.removeEventListener("input", onInput);
    control.removeEventListener("change", onChange);
    control.removeEventListener("pointercancel", onPointerCancel);
    control.removeEventListener("blur", onBlur);
    abortEditing();
  });

  row.append(labeled(definition.label, control, definition.description), output);

  let apply: HTMLButtonElement | undefined;
  if (restart && onApplyRestart) {
    apply = createButton("Appliquer la forme", () => onApplyRestart(Number(control.value)), onError);
    apply.dataset.testid = `apply-${definition.id}`;
    row.append(apply);
  }

  return {
    element: row,
    control,
    apply,
    dispose() {
      cleanups.forEach((cleanup) => {
        cleanup();
      });
    },
    render({ value, mixed: nextMixed, enabled, applyEnabled }) {
      mixed = nextMixed && !editing;
      if (!editing && !starting) {
        control.value = String(value);
        show(value, mixed);
      }
      updateControlAvailability(control, enabled);
      if (apply) updateControlAvailability(apply, applyEnabled ?? enabled);
    },
    isEditing() {
      return editing || starting !== null;
    },
    abort() {
      abortEditing();
    },
  };
}
