import {
  COLOR_OPTIONS,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type JellyApp,
} from "../app/index.ts";
import { el } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type ColorPickerOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
};

export type ColorPickerHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
};

type FlavorId = (typeof COLOR_OPTIONS)[number]["id"];

function flavorTarget(state: Readonly<AppState>): { flavor: FlavorId | null; mixed: boolean; count: number } {
  const selected = state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
  if (!selected.length) return { flavor: state.document.defaults.flavor, mixed: false, count: 0 };
  const first = selected[0]!.flavor;
  const mixed = selected.some((object) => object.flavor !== first);
  return { flavor: mixed ? null : first, mixed, count: selected.length };
}

export function mountColorPicker(app: JellyApp, options: ColorPickerOptions): ColorPickerHandle {
  const { run, onError, extraBusy } = options;
  const element = el("div", "flavors color-picker");
  element.setAttribute("role", "radiogroup");
  element.dataset.testid = "color-picker";

  const colorButtons = COLOR_OPTIONS.map((color) => {
    const control = el("button", "flavor");
    control.type = "button";
    control.setAttribute("role", "radio");
    control.setAttribute("aria-label", color.label);
    control.title = color.label;
    control.style.setProperty("--flavor", color.swatch);
    control.dataset.testid = `flavor-${color.id}`;
    control.addEventListener("click", () => {
      if (control.disabled) return;
      const active = document.activeElement;
      void Promise.resolve()
        .then(() => run({ type: "setColor", flavor: color.id }))
        .then(() => {
          if (active instanceof HTMLElement && active === control) control.focus({ preventScroll: true });
        })
        .catch((error) => onError?.(error));
    });
    element.append(control);
    return control;
  });

  element.addEventListener("keydown", (event) => {
    const index = colorButtons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 || !["ArrowLeft", "ArrowRight", "Home", "End", "Enter", " "].includes(event.key)) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      colorButtons[index]!.click();
      return;
    }
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? colorButtons.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + colorButtons.length) % colorButtons.length;
    colorButtons.forEach((control, buttonIndex) => {
      control.tabIndex = buttonIndex === next ? 0 : -1;
    });
    colorButtons[next]!.focus();
  });

  return {
    element,
    dispose() {},
    render(state) {
      const capabilities: Readonly<EngineCapabilities> = app.getCapabilities();
      const { flavor, mixed, count } = flavorTarget(state);
      const busy = state.simulation.status === "busy" || extraBusy?.() === true;
      const enabled = capabilities.commands.includes("setColor") && !busy;
      element.setAttribute(
        "aria-label",
        mixed
          ? "Plusieurs couleurs"
          : count
            ? `Couleur de ${count} objet${count > 1 ? "s" : ""}`
            : "Couleur des prochains objets",
      );
      colorButtons.forEach((control, index) => {
        const option = COLOR_OPTIONS[index]!;
        const active = option.id === flavor;
        control.setAttribute("aria-checked", String(active));
        control.classList.toggle("is-active", active);
        control.tabIndex = active || (flavor === null && index === 0) ? 0 : -1;
        updateControlAvailability(control, enabled);
      });
    },
  };
}
