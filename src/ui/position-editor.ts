import type { AppCommand, AppState, CommandResult, JellyApp, Vec3 } from "../app/index.ts";
import { createButton, el, labeled, section } from "./controls.ts";

/** Edit the group's center while preserving the relative positions of its members. */
export function mountPositionEditor(
  app: JellyApp,
  options: {
    run(command: AppCommand): Promise<CommandResult>;
    onError?: (error: unknown) => void;
    extraBusy?: () => boolean;
  },
) {
  const element = section(
    "Position",
    "En centimètres. Appliquer met en pause. Pour plusieurs objets, déplace le centre du groupe en conservant leurs écarts.",
  );
  element.dataset.testid = "position-editor";
  const form = el("form", "position-form");
  const fields = ["X · horizontal", "Y · hauteur", "Z · profondeur"].map((name, index) => {
    const field = el("input");
    field.type = "number";
    field.step = "0.1";
    field.min = "-1000";
    field.max = "1000";
    field.dataset.testid = `position-${["x", "y", "z"][index]}`;
    form.append(labeled(name, field));
    return field;
  });
  const status = el("p", "control-hint");
  status.id = "jelly-position-status";
  status.setAttribute("role", "status");
  fields.forEach((field) => field.setAttribute("aria-describedby", status.id));
  const apply = el("button", "chrome-button", "Appliquer la position");
  apply.type = "submit";
  apply.dataset.testid = "apply-position";
  let disposed = false;
  let dirty = false;
  let selection = "";
  let origin: Vec3 = [0, 0, 0];
  let pending = false;
  const selectedObjects = (state: Readonly<AppState>) =>
    state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
  const blocked = (state: Readonly<AppState>) =>
    pending ||
    state.simulation.status === "busy" ||
    !!state.presentation.transaction ||
    !!options.extraBusy?.() ||
    !app.getCapabilities().commands.includes("moveObjects");
  const render = (state: Readonly<AppState>) => {
    if (disposed) return;
    const selected = selectedObjects(state);
    const ids = JSON.stringify(state.presentation.selection);
    if (ids !== selection) {
      selection = ids;
      dirty = false;
    }
    if (!dirty) {
      origin = [0, 1, 2].map(
        (axis) => selected.reduce((sum, object) => sum + object.position[axis]!, 0) / (selected.length || 1),
      ) as Vec3;
      fields.forEach((field, axis) => {
        field.value = selected.length ? String(Number((origin[axis]! * 100).toFixed(3))) : "";
        field.removeAttribute("aria-invalid");
      });
      status.textContent = selected.length
        ? "Modifier les valeurs puis appliquer. Annuler restaure les positions."
        : "Sélectionne un objet pour modifier sa position.";
    }
    const busy = blocked(state) || !selected.length;
    fields.forEach((field) => {
      field.disabled = busy;
    });
    apply.disabled =
      busy ||
      !dirty ||
      fields.some(
        (field) => !field.value.trim() || !Number.isFinite(Number(field.value)) || Math.abs(Number(field.value)) > 1000,
      );
  };
  const onInput = () => {
    dirty = true;
    render(app.getState());
  };
  fields.forEach((field) => field.addEventListener("input", onInput));
  const onSubmit = (event: Event) => {
    event.preventDefault();
    if (apply.disabled) return;
    const state = app.getState();
    const selected = selectedObjects(state);
    if (blocked(state) || !selected.length) return;
    const target = fields.map((field) => Number(field.value) / 100) as Vec3;
    const center = [0, 1, 2].map(
      (axis) => selected.reduce((sum, object) => sum + object.position[axis]!, 0) / selected.length,
    );
    const positions = selected.map((object) => ({
      id: object.id,
      position: object.position.map((value, axis) => value + target[axis]! - center[axis]!) as Vec3,
    }));
    pending = true;
    render(state);
    void (async () => {
      if (!state.simulation.paused) {
        const paused = await options.run({ type: "setPaused", paused: true });
        if (!paused.ok) return paused;
      }
      return options.run({ type: "moveObjects", positions });
    })()
      .then((result) => {
        if (disposed) return;
        pending = false;
        if (result.ok) dirty = false;
        render(app.getState());
        if (!result.ok) status.textContent = result.message;
      })
      .catch((error) => {
        pending = false;
        if (!disposed) {
          render(app.getState());
          status.textContent = "La position n’a pas été appliquée. Réessaie.";
          options.onError?.(error);
        }
      });
  };
  form.addEventListener("submit", onSubmit);
  const reset = createButton(
    "Annuler les valeurs",
    () => {
      dirty = false;
      render(app.getState());
    },
    options.onError,
  );
  reset.dataset.testid = "discard-position";
  form.append(apply);
  element.append(form, status, reset);
  return {
    element,
    render,
    dispose() {
      disposed = true;
      form.removeEventListener("submit", onSubmit);
      fields.forEach((field) => field.removeEventListener("input", onInput));
      element.replaceChildren();
    },
  };
}
