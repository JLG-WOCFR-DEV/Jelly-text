import {
  LIGHT_PRESETS,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type FloorKind,
  type JellyApp,
  type LightPreset,
  type TransactionId,
} from "../app/index.ts";
import { admitObjectTransaction } from "../gestures.ts";
import { hasBasin } from "../app/floor.ts";
import { createButton, el, labeled, select } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";
import { mountWaveControls } from "./wave-controls.ts";
import { createParameterSlider, type ParameterSliderHandle, type SliderSpec } from "./slider.ts";

export type LightPanelOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
};

export type LightPanelHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  cancelActive(): boolean;
};

const PRESETS = [
  { value: "soft", label: "Studio bleu" },
  { value: "side", label: "Lumière latérale" },
  { value: "back", label: "Contre-jour" },
] as const satisfies ReadonlyArray<{ value: Exclude<LightPreset, "custom">; label: string }>;

const FLOORS: ReadonlyArray<{ value: FloorKind; label: string }> = [
  { value: "salon", label: "Salon · plancher en bois" },
  { value: "salon-pool", label: "Salon avec bassin d’eau" },
  { value: "candy", label: "Rivière de bonbons" },
  { value: "town", label: "Mini-ville en sucre" },
  { value: "pool", label: "Bassin d’eau" },
  { value: "ceramic", label: "Céramique" },
  { value: "wood", label: "Plancher en bois" },
  { value: "plain", label: "Travertin crème" },
];

const LIGHT_SLIDERS: ReadonlyArray<SliderSpec & { id: "azimuth" | "elevation" | "intensity" }> = [
  {
    id: "azimuth",
    label: "Azimut",
    min: -180,
    max: 180,
    step: 1,
    unit: "°",
    digits: 0,
    application: "immediate",
    description: "Tourne la lumière autour de la scène.",
  },
  {
    id: "elevation",
    label: "Hauteur",
    min: 5,
    max: 89,
    step: 1,
    unit: "°",
    digits: 0,
    application: "immediate",
    description: "Lève ou baisse la lumière.",
  },
  {
    id: "intensity",
    label: "Intensité",
    min: 0,
    max: 5,
    step: 0.05,
    digits: 2,
    application: "immediate",
    description: "Règle la force de l’éclairage.",
  },
];

function isNamedPreset(value: string): value is Exclude<LightPreset, "custom"> {
  return Object.hasOwn(LIGHT_PRESETS, value);
}

export function mountLightPanel(app: JellyApp, options: LightPanelOptions): LightPanelHandle {
  const { run, onError, extraBusy } = options;
  const element = el("div", "light-panel");
  element.dataset.testid = "light-panel";

  const heading = el("div", "light-panel-head");
  heading.append(el("span", "control-label", "Éclairage"));
  const status = el("p", "control-hint");
  status.dataset.testid = "light-status";
  heading.append(status);

  const presets = el("div", "light-presets");
  presets.setAttribute("role", "radiogroup");
  presets.setAttribute("aria-label", "Éclairage");

  let lastCommand: Promise<unknown> = Promise.resolve();
  const waitForIdle = (): Promise<void> =>
    Promise.all([
      lastCommand.then(
        () => undefined,
        () => undefined,
      ),
      app.whenIdle(),
    ]).then(() => undefined);
  const track = <T>(work: Promise<T>): Promise<T> => {
    lastCommand = work.then(
      () => undefined,
      () => undefined,
    );
    return work;
  };

  let transaction: TransactionId | null = null;
  let closing = false;
  let lastNamed: Exclude<LightPreset, "custom"> = "soft";
  const initialPreset = app.getState().document.light.preset;
  if (isNamedPreset(initialPreset)) lastNamed = initialPreset;

  const beginGesture = async (label: string): Promise<void> => {
    if (transaction || closing) return;
    await admitObjectTransaction({
      whenIdle: () => app.whenIdle(),
      stillHeld: () => !closing && !transaction,
      begin: () => {
        transaction = app.beginTransaction(label);
        return transaction;
      },
    });
  };

  const endGesture = async (cancel: boolean): Promise<void> => {
    const id = transaction;
    transaction = null;
    if (!id) return;
    closing = true;
    try {
      if (cancel) await app.cancelTransaction(id);
      else await app.commitTransaction(id);
    } finally {
      closing = false;
    }
  };

  const applyPreset = (preset: Exclude<LightPreset, "custom">): Promise<CommandResult> => {
    lastNamed = preset;
    for (const row of sliders) {
      if (row.slider.isEditing()) row.slider.abort();
    }
    return waitForIdle()
      .then(() => endGesture(true))
      .then(() => track(run({ type: "setLight", value: { preset } })))
      .then((result) => {
        if (!result.ok) {
          const accepted = app.getState().document.light.preset;
          lastNamed = isNamedPreset(accepted) ? accepted : lastNamed;
        }
        return result;
      });
  };

  const buttons = PRESETS.map((preset, index) => {
    const control = createButton(preset.label, () => applyPreset(preset.value), onError);
    control.dataset.testid = `light-preset-${preset.value}`;
    control.setAttribute("role", "radio");
    control.setAttribute("aria-checked", "false");
    control.tabIndex = index === 0 ? 0 : -1;
    presets.append(control);
    return control;
  });

  presets.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    const enabled = buttons.filter((control) => !control.disabled);
    const current = enabled.findIndex((control) => control.tabIndex === 0 || control === document.activeElement);
    if (!enabled.length || current < 0) return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    const next = enabled[(current + delta + enabled.length) % enabled.length]!;
    next.focus();
    next.click();
  });

  const restore = createButton("Rétablir l’éclairage", () => applyPreset(lastNamed), onError);
  restore.dataset.testid = "restore-light";

  const sliders: { key: "azimuth" | "elevation" | "intensity"; slider: ParameterSliderHandle }[] = [];
  for (const definition of LIGHT_SLIDERS) {
    const row: { key: typeof definition.id; slider: ParameterSliderHandle } = {
      key: definition.id,
      slider: null as unknown as ParameterSliderHandle,
    };
    row.slider = createParameterSlider({
      definition,
      waitForIdle,
      onError,
      async onBegin() {
        await beginGesture(`Modifier ${definition.label.toLowerCase()}`);
      },
      onPreview(value) {
        return track(run({ type: "setLight", value: { [definition.id]: value } })).then((result) => {
          if (!result.ok) {
            row.slider.render({
              value: app.getState().document.light[definition.id],
              mixed: false,
              enabled: true,
            });
          }
          return result;
        });
      },
      onCommit() {
        return endGesture(false);
      },
      onCancel() {
        return endGesture(true);
      },
    });
    sliders.push(row);
  }

  const floor = select(FLOORS);
  const waves = mountWaveControls(app, options);
  floor.dataset.testid = "floor";
  floor.addEventListener("change", () => {
    void track(run({ type: "setFloor", floor: floor.value as FloorKind })).then((result) => {
      if (!result.ok) floor.value = app.getState().document.floor;
    });
  });

  element.append(
    heading,
    el("p", "control-hint", "L’éclairage et le sol s’appliquent à toute la scène. Les lettres restent identiques."),
    presets,
    restore,
    ...sliders.map((row) => row.slider.element),
    labeled("Sol et décor", floor),
    waves.element,
  );

  return {
    element,
    dispose() {
      waves.dispose();
      void endGesture(true);
      for (const row of sliders) row.slider.dispose();
    },
    render(state) {
      waves.render(state);
      const capabilities: Readonly<EngineCapabilities> = app.getCapabilities();
      const light = state.document.light;
      if (isNamedPreset(light.preset)) lastNamed = light.preset;
      const busy = state.simulation.status === "busy" || extraBusy?.() === true;
      const lightOn = capabilities.commands.includes("setLight") && !busy;
      const floorOn = capabilities.commands.includes("setFloor") && !busy;
      const named = isNamedPreset(light.preset) ? light.preset : null;
      status.textContent = named ? PRESETS.find((preset) => preset.value === named)!.label : "Personnalisé";
      buttons.forEach((control, index) => {
        const preset = PRESETS[index]!;
        const active = preset.value === named;
        control.setAttribute("aria-checked", String(active));
        control.classList.toggle("is-selected", active);
        control.tabIndex = active || (named === null && index === 0) ? 0 : -1;
        updateControlAvailability(control, lightOn);
      });
      updateControlAvailability(restore, lightOn && light.preset === "custom");
      if (document.activeElement !== floor) floor.value = state.document.floor;
      updateControlAvailability(floor, floorOn);
      for (const option of floor.querySelectorAll("option"))
        if (hasBasin((option as HTMLOptionElement).value as FloorKind))
          (option as HTMLOptionElement).disabled = state.document.engine !== "hybrid";
      for (const row of sliders) {
        row.slider.render({
          value: light[row.key],
          mixed: false,
          enabled: lightOn || row.slider.isEditing(),
        });
      }
    },
    cancelActive() {
      const active = sliders.filter((row) => row.slider.isEditing());
      if (!active.length && !transaction) return false;
      for (const row of active) row.slider.abort();
      if (transaction) void endGesture(true);
      return true;
    },
  };
}
