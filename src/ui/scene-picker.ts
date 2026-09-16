import {
  COLOR_OPTIONS,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type JellyApp,
  type SceneDocument,
} from "../app/index.ts";
import { UI_SCENES, sceneForUI } from "./fixtures.ts";
import { el } from "./controls.ts";
import { UNAVAILABLE_HELP, updateControlAvailability } from "./control-state.ts";

export type ScenePickerOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
};

export type ScenePickerHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
};

/** UI labels for Codex fixtures. No extra physics is introduced here. */
const DEMO_INTENT: Record<string, string> = {
  jelly: "Lettres lisibles",
  oo: "Fusion lente",
  spread: "Étirement",
  b8: "Deux couleurs",
  blob: "Jeu de lumière",
  mascot: "Un visage",
  mascots: "Huit visages",
  walk: "Promenade",
  lab: "Scène laboratoire",
  ten: "Charge",
};

const DEMO_ORDER = ["jelly", "oo", "spread", "b8", "blob", "mascot", "mascots", "walk", "lab", "ten"] as const;
const DEMO_INDEX = new Set<string>(DEMO_ORDER);

function catalog() {
  const ordered = DEMO_ORDER.map((id) => UI_SCENES.find((fixture) => fixture.id === id)).filter(
    (fixture): fixture is (typeof UI_SCENES)[number] => fixture !== undefined,
  );
  const extras = UI_SCENES.filter((fixture) => !DEMO_INDEX.has(fixture.id));
  return [...ordered, ...extras];
}

function fingerprint(document: SceneDocument): string {
  return JSON.stringify({
    name: document.name,
    text: document.text,
    objects: document.objects.map((object) => ({
      id: object.id,
      char: object.char,
      flavor: object.flavor,
      mascot: object.mascot === true,
      position: object.position,
    })),
  });
}

function swatch(flavor: string): string {
  return COLOR_OPTIONS.find((option) => option.id === flavor)?.swatch ?? "#e8d9c4";
}

function previewLabel(char: string): string {
  return char === "blob" ? "" : char;
}

export function mountScenePicker(app: JellyApp, options: ScenePickerOptions): ScenePickerHandle {
  const { run, onError, extraBusy } = options;
  const element = el("section", "scene-picker");
  element.dataset.testid = "scene-picker";
  element.append(el("h3", undefined, "Démonstrations"));

  const warning = el("p", "control-hint");
  warning.dataset.testid = "scene-replace-warning";
  warning.textContent = "Charger remplace la composition courante. Avec l’historique hybride, Annuler retrouve la précédente.";

  const history = el("p", "control-hint");
  history.dataset.testid = "scene-history-hint";

  const current = el("p", "control-hint");
  current.dataset.testid = "scene-current";

  const list = el("div", "scene-list");
  list.setAttribute("aria-label", "Scènes de démonstration");

  let lastCommand: Promise<unknown> = Promise.resolve();
  const track = (work: Promise<unknown>): Promise<unknown> => {
    lastCommand = work.catch(() => undefined);
    return work;
  };

  const cards = catalog().map((fixture) => {
    const card = el("button", "scene-card");
    card.type = "button";
    card.dataset.testid = `scene-${fixture.id}`;
    card.dataset.scene = fixture.id;

    const preview = el("span", "scene-preview");
    preview.dataset.preview = "neutral";
    preview.setAttribute("aria-hidden", "true");
    const shown = fixture.document.objects.slice(0, 4);
    for (const object of shown) {
      const chip = el("span", object.mascot ? "scene-preview-mascot" : object.char === "blob" ? "scene-preview-blob" : "scene-preview-letter", previewLabel(object.char));
      chip.style.background = swatch(object.flavor);
      preview.append(chip);
    }
    if (fixture.document.objects.length > shown.length) {
      preview.append(el("span", "scene-preview-more", `+${fixture.document.objects.length - shown.length}`));
    }

    const copy = el("span", "scene-copy");
    const intent = DEMO_INTENT[fixture.id];
    const name = el("span", "scene-name", fixture.title);
    const intention = el("span", "scene-intention", intent ?? fixture.description);
    intention.dataset.testid = `scene-intention-${fixture.id}`;
    const engine = el("span", "scene-engine");
    engine.dataset.testid = `scene-engine-${fixture.id}`;
    copy.append(name, intention, el("span", "scene-description", fixture.description), engine);

    card.append(preview, copy);
    card.setAttribute("aria-label", `${intent ? `${intent}. ` : ""}${fixture.title}. ${fixture.description}`);

    card.addEventListener("click", () => {
      if (card.disabled) return;
      void lastCommand.then(() => undefined, () => undefined).then(() => {
        const scene = sceneForUI(fixture.id);
        if (!scene) {
          onError?.(new Error("Cette fixture n’est pas une scène v1 utilisable."));
          return;
        }
        const state = app.getState();
        const capabilities = app.getCapabilities();
        if (state.document.engine === "volumetric" && scene.objects.length > capabilities.maxObjects) return;
        return track(run({ type: "loadScene", scene })).then((result) => {
          render(app.getState());
          return result;
        });
      }).catch((error) => onError?.(error));
    });

    list.append(card);
    return { fixture, card, engine };
  });

  element.append(warning, history, current, list);

  function render(state: Readonly<AppState>): void {
    const capabilities: Readonly<EngineCapabilities> = app.getCapabilities();
    const busy = state.simulation.status === "busy" || extraBusy?.() === true;
    const loadOn = capabilities.commands.includes("loadScene") && !busy;
    const lab = state.document.engine === "volumetric";
    history.textContent = capabilities.history
      ? "Annuler retrouve la composition précédente. Réinitialiser retrouve la scène chargée."
      : "Ce moteur n’a pas d’historique : charger remplace sans Annuler. Réinitialiser retrouve encore la scène chargée.";

    let matched: string | null = null;
    for (const { fixture, card, engine } of cards) {
      const overLab = lab && fixture.document.objects.length > capabilities.maxObjects;
      const enabled = loadOn && !overLab;
      engine.textContent = overLab
        ? `Non proposée au laboratoire · ${fixture.document.objects.length} objets, limite ${capabilities.maxObjects}`
        : fixture.laboratoryCompatible
          ? `${fixture.document.objects.length} objet${fixture.document.objects.length > 1 ? "s" : ""} · hybride et laboratoire`
          : `${fixture.document.objects.length} objets · hybride seulement`;
      card.title = overLab
        ? `Non proposée au laboratoire : ${fixture.document.objects.length} objets, limite ${capabilities.maxObjects}.`
        : `${fixture.title}. ${fixture.description} Charger remplace la composition courante.`;
      updateControlAvailability(card, enabled);
      if (!enabled && overLab) {
        card.title = `Non proposée au laboratoire : ${fixture.document.objects.length} objets, limite ${capabilities.maxObjects}.`;
      } else if (!enabled && !card.title) {
        card.title = UNAVAILABLE_HELP;
      }
      const selected = fingerprint(state.document) === fingerprint(fixture.document);
      card.classList.toggle("is-selected", selected);
      if (selected) card.setAttribute("aria-current", "page");
      else card.removeAttribute("aria-current");
      if (selected) matched = fixture.title;
    }
    current.textContent = matched ? `Composition actuelle : ${matched}` : "Composition personnelle — aucune démonstration chargée.";
  }

  return {
    element,
    dispose() {},
    render,
  };
}
