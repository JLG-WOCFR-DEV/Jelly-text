import {
  LAB_PROFILES,
  QUALITY_PROFILES,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type EngineMode,
  type JellyApp,
  type QualityMode,
  type SceneDocument,
} from "../app/index.ts";
import { createButton, el, labeled, select } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type EnginePanelOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
};

export type EnginePanelHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  cancelDraft(): boolean;
  setObservedResolution(text: string | null): void;
};

const LAB_OBJECT_LIMIT = 3;

const QUALITY_OPTIONS: ReadonlyArray<{ value: QualityMode; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "eco", label: "Éco" },
  { value: "balanced", label: "Équilibré" },
  { value: "high", label: "Élevé" },
];

const PROFILE_OPTIONS: ReadonlyArray<{ value: SceneDocument["labProfile"]; label: string }> = [
  { value: "light", label: `Léger · ${LAB_PROFILES.light.maxParticles.toLocaleString("fr-FR")} particules · interactif` },
  { value: "standard", label: `Standard · ${LAB_PROFILES.standard.maxParticles.toLocaleString("fr-FR")} particules · relance, non recetté à 30 fps` },
  { value: "extended", label: `Étendu · ${LAB_PROFILES.extended.maxParticles.toLocaleString("fr-FR")} particules · relance, coût élevé` },
];

function objectCount(state: Readonly<AppState>): number {
  return state.document.objects.length;
}

export function mountEnginePanel(app: JellyApp, options: EnginePanelOptions): EnginePanelHandle {
  const { run, onError, extraBusy } = options;
  const element = el("section", "engine-panel");
  element.dataset.testid = "engine-panel";
  element.append(el("h3", undefined, "Moteur et qualité"));

  const hint = el("p", "control-hint", "Changer de moteur ou de profil de laboratoire repart de la composition initiale. Le laboratoire accepte trois objets au maximum. Léger est le défaut recetté ; Standard et Étendu sont un choix explicite. Auto ne change que le rendu, pas la matière.");
  const count = el("p", "control-hint");
  count.dataset.testid = "engine-count";
  const resolution = el("p", "control-hint");
  resolution.dataset.testid = "engine-resolution";
  let observedResolution: string | null = null;

  const engines = el("div", "engine-choices");
  engines.setAttribute("role", "radiogroup");
  engines.setAttribute("aria-label", "Moteur");

  let engineDraft: EngineMode | null = null;
  let profileDraft: SceneDocument["labProfile"] | null = null;

  const engineButtons = (["hybrid", "volumetric"] as const).map((mode, index) => {
    const label = mode === "hybrid" ? "Hybride" : "Laboratoire";
    const control = createButton(label, () => {
      engineDraft = mode === app.getState().document.engine ? null : mode;
      render(app.getState());
    }, onError);
    control.dataset.testid = `engine-${mode}`;
    control.setAttribute("role", "radio");
    control.setAttribute("aria-checked", "false");
    control.tabIndex = index === 0 ? 0 : -1;
    engines.append(control);
    return { mode, control };
  });

  const restartEngine = createButton("Repartir avec ce moteur", async () => {
    const engine = engineDraft ?? app.getState().document.engine;
    const result = await run({ type: "setEngine", engine, restart: true });
    if (result.ok) engineDraft = null;
  }, onError);
  restartEngine.dataset.testid = "apply-engine";

  const quality = select(QUALITY_OPTIONS);
  quality.dataset.testid = "quality";
  for (const option of quality.querySelectorAll("option")) {
    const profile = option.value === "auto" ? null : QUALITY_PROFILES[option.value as Exclude<QualityMode, "auto">];
    if (profile) option.title = `Budget de départ ${profile.maxPixels.toLocaleString("fr-FR")} px · pas une résolution observée.`;
  }
  quality.addEventListener("change", () => {
    void run({ type: "setQuality", quality: quality.value as QualityMode }).then((result) => {
      if (!result.ok) quality.value = app.getState().document.quality;
    });
  });

  const profile = select(PROFILE_OPTIONS);
  profile.dataset.testid = "lab-profile";
  profile.addEventListener("change", () => {
    const next = profile.value as SceneDocument["labProfile"];
    profileDraft = next === app.getState().document.labProfile ? null : next;
    render(app.getState());
  });
  const applyProfile = createButton("Relancer avec ce profil", async () => {
    const next = profileDraft ?? app.getState().document.labProfile;
    const result = await run({ type: "setLabProfile", profile: next, restart: true });
    if (result.ok) profileDraft = null;
  }, onError);
  applyProfile.dataset.testid = "apply-lab-profile";

  const pause = createButton("Pause", () => {
    const paused = app.getState().simulation.paused;
    return run({ type: "setPaused", paused: !paused });
  }, onError);
  pause.dataset.testid = "engine-pause";

  element.append(
    hint,
    count,
    el("span", "control-label", "Moteur"),
    engines,
    restartEngine,
    labeled("Qualité du rendu", quality, "Le mode Auto n’ajuste que le rendu. Les sliders de matière restent tels quels. Éco réduit les bulles internes."),
    resolution,
    labeled("Profil du laboratoire", profile),
    applyProfile,
    pause,
  );

  function showResolution(): void {
    resolution.textContent = observedResolution
      ? `Résolution observée : ${observedResolution}`
      : "Résolution observée : indisponible";
  }
  showResolution();

  function render(state: Readonly<AppState>): void {
    const capabilities: Readonly<EngineCapabilities> = app.getCapabilities();
    const busy = state.simulation.status === "busy" || extraBusy?.() === true;
    const engineOn = capabilities.commands.includes("setEngine") && !busy;
    const qualityOn = capabilities.commands.includes("setQuality") && !busy;
    const profileOn = capabilities.commands.includes("setLabProfile") && !busy;
    const pauseOn = capabilities.commands.includes("setPaused") && (!busy || state.presentation.operation === "playRecording");
    const shownEngine = engineDraft ?? state.document.engine;
    const overLab = objectCount(state) > LAB_OBJECT_LIMIT;
    count.textContent = overLab
      ? `${objectCount(state)} objets · le laboratoire en accepte ${LAB_OBJECT_LIMIT}`
      : `${objectCount(state)} objet${objectCount(state) > 1 ? "s" : ""} · laboratoire : ${LAB_OBJECT_LIMIT} maximum`;
    engineButtons.forEach(({ mode, control }) => {
      const available = capabilities.availableEngines.includes(mode);
      const active = mode === shownEngine;
      control.setAttribute("aria-checked", String(active));
      control.classList.toggle("is-selected", active);
      control.tabIndex = active ? 0 : -1;
      updateControlAvailability(control, engineOn && available);
    });
    const engineChanged = shownEngine !== state.document.engine;
    updateControlAvailability(restartEngine, engineOn && engineChanged);
    if (document.activeElement !== quality) quality.value = state.document.quality;
    updateControlAvailability(quality, qualityOn);
    const shownProfile = profileDraft ?? state.document.labProfile;
    if (document.activeElement !== profile) profile.value = shownProfile;
    updateControlAvailability(profile, profileOn);
    updateControlAvailability(applyProfile, profileOn && shownProfile !== state.document.labProfile);
    const paused = state.simulation.paused;
    pause.textContent = paused ? "Reprendre" : "Pause";
    pause.setAttribute("aria-pressed", String(paused));
    updateControlAvailability(pause, pauseOn);
    showResolution();
  }

  engines.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    const enabled = engineButtons.filter((row) => !row.control.disabled);
    const current = enabled.findIndex((row) => row.control === document.activeElement || row.control.tabIndex === 0);
    if (!enabled.length || current < 0) return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    const next = enabled[(current + delta + enabled.length) % enabled.length]!;
    next.control.focus();
    next.control.click();
  });

  return {
    element,
    dispose() {},
    render,
    cancelDraft() {
      if (!engineDraft && !profileDraft) return false;
      engineDraft = null;
      profileDraft = null;
      render(app.getState());
      return true;
    },
    setObservedResolution(text) {
      observedResolution = text && text.trim() ? text.trim() : null;
      showResolution();
    },
  };
}
