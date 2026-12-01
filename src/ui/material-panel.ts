import type {
  AppCommand,
  AppState,
  CommandResult,
  EngineCapabilities,
  JellyApp,
  ParameterDefinition,
  SceneDocument,
  TransactionId,
} from "../app/index.ts";
import { admitObjectTransaction } from "../gestures.ts";
import { createParameterSlider, type ParameterSliderHandle } from "./slider.ts";
import { el, labeled, select } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type MaterialPanelOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
};

export type MaterialPanelHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  cancelActive(): boolean;
};

const PRIMARY = new Set(["softness", "adhesion", "melt"]);

function parameterValue(state: Readonly<AppState>, definition: ParameterDefinition): { value: number; mixed: boolean } {
  const selected = state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
  const sources = selected.length ? selected : [state.document.defaults];
  const read = (source: (typeof sources)[number]): number =>
    definition.id in source.parameters
      ? source.parameters[definition.id as keyof typeof source.parameters]
      : source.geometry[definition.id as keyof typeof source.geometry];
  const first = read(sources[0]!);
  const mixed = sources.some((source) => read(source) !== first);
  return { value: first, mixed };
}

export function mountMaterialPanel(app: JellyApp, options: MaterialPanelOptions): MaterialPanelHandle {
  const { run, onError, extraBusy } = options;
  const element = el("div", "material-panel");
  element.dataset.testid = "material-panel";
  const target = el("p", "control-hint");
  target.dataset.testid = "material-target";

  const fusion = select([
    { value: "off", label: "Désactivée" },
    { value: "contact", label: "Au contact" },
    { value: "slow", label: "Lente" },
  ]);
  fusion.dataset.testid = "fusion-mode";
  fusion.addEventListener("change", () => {
    void run({ type: "setFusionMode", mode: fusion.value as SceneDocument["fusionMode"] }).then((result) => {
      if (!result.ok) fusion.value = app.getState().document.fusionMode;
    });
  });

  const advanced = el("details", "advanced-controls");
  advanced.append(el("summary", undefined, "Forme et réglages avancés"));

  let lastCommand: Promise<unknown> = Promise.resolve();
  const waitForIdle = (): Promise<void> =>
    Promise.all([
      lastCommand.then(
        () => undefined,
        () => undefined,
      ),
      app.whenIdle(),
    ]).then(() => undefined);
  const track = (work: Promise<unknown>): Promise<unknown> => {
    lastCommand = work.catch(() => undefined);
    return work;
  };

  let transaction: TransactionId | null = null;
  let closing = false;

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

  const sliders: { definition: ParameterDefinition; slider: ParameterSliderHandle }[] = [];
  element.append(target, labeled("Fusion", fusion, "La collision reste active lorsque la fusion est désactivée."));
  for (const definition of app.getParameterDefinitions()) {
    const row: { definition: ParameterDefinition; slider: ParameterSliderHandle } = {
      definition,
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
        return track(run({ type: "setParameter", id: definition.id, value })).then((result) => {
          const outcome = result as CommandResult;
          if (!outcome.ok) {
            const accepted = parameterValue(app.getState(), definition);
            row.slider.render({
              value: accepted.value,
              mixed: accepted.mixed,
              enabled: true,
            });
          }
          return outcome;
        });
      },
      onCommit() {
        return endGesture(false);
      },
      onCancel() {
        return endGesture(true);
      },
      onApplyRestart:
        definition.application === "restart"
          ? (value) => track(run({ type: "setParameter", id: definition.id, value, restart: true }))
          : undefined,
    });
    sliders.push(row);
    (PRIMARY.has(definition.id) ? element : advanced).append(row.slider.element);
  }
  element.append(advanced);

  return {
    element,
    dispose() {
      void endGesture(true);
      for (const row of sliders) row.slider.dispose();
    },
    render(state) {
      const capabilities: Readonly<EngineCapabilities> = app.getCapabilities();
      const selected = state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
      target.textContent = selected.length
        ? `${selected.length} objet${selected.length > 1 ? "s" : ""} sélectionné${selected.length > 1 ? "s" : ""}`
        : "Réglages des prochains objets";
      if (document.activeElement !== fusion) fusion.value = state.document.fusionMode;
      const busy = state.simulation.status === "busy" || extraBusy?.() === true;
      const fusionOn = capabilities.commands.includes("setFusionMode") && !busy;
      updateControlAvailability(fusion, fusionOn);
      for (const { definition, slider } of sliders) {
        const { value, mixed } = parameterValue(state, definition);
        const available =
          capabilities.parameterIds.includes(definition.id) && definition.engines.includes(state.document.engine);
        const enabled = available && (slider.isEditing() || !busy);
        slider.render({
          value,
          mixed: mixed && !slider.isEditing(),
          enabled,
          applyEnabled: available && !busy && definition.application === "restart",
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
