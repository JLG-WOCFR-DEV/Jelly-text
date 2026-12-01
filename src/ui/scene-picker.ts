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
import { mascotPortrait } from "./mascot-portrait.ts";

export type ScenePickerOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  /** Test and laboratory scenes are developer tools. */
  developer?: boolean;
};

export type ScenePickerHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
};

/** Editorial labels only. The fixture documents stay the source of the scene. */
const SCENE_COPY: Record<string, { title: string; line: string }> = {
  mascot: { title: "Mascotte", line: "Un visage à déplacer, malaxer et faire rebondir." },
  town: {
    title: "Mini-ville",
    line: "Une ville en sucre : grimpe sur les toits, traverse les ponts, patauge dans la fontaine.",
  },
  river: {
    title: "Rivière rose",
    line: "Un diorama en sucre. Marche dans l’eau rose qui coule, traverse le pont en réglisse.",
  },
  plunge: {
    title: "Plongeon au salon",
    line: "Le bassin au milieu du salon. Incarne le fantôme sur le canapé et saute dans l’eau.",
  },
  shapes: { title: "Petite famille", line: "Mochi, Nuage, Lapin, Étoile et Petit fantôme. Cinq formes à rencontrer." },
  pool: {
    title: "Au fil de l’eau",
    line: "Trois compagnons flottent dans le bassin. Déplace-les pour créer des ondulations.",
  },
  waves: { title: "Grosses vagues", line: "La machine fait de la houle. Touche le caisson pour changer les vagues." },
  bath: { title: "Bain de lettres", line: "JELLY flotte autour d’elle : les lettres qui l’effleurent sont avalées." },
  duo: { title: "Duo", line: "Une gelée souple et un petit bonbon. Colle-les longtemps : une chimère à deux visages." },
  jelly: { title: "Lettres", line: "Le mot JELLY, pour lire les formes et les rapprocher." },
  blob: { title: "Matière", line: "Une goutte seule, à éclairer et à étirer." },
  oo: { title: "Contact", line: "Deux lettres qui se touchent et gardent leurs ouvertures." },
  spread: { title: "Écartées", line: "Trois lettres loin l’une de l’autre, pour un détail local." },
  b8: { title: "Petites ouvertures", line: "B et 8, pour voir les trous de la gelée." },
  walk: { title: "Promenade", line: "Une mascotte devant JELLY. ZQSD marche, Maj court, Espace saute." },
  fusion: { title: "Fusion", line: "Approche le personnage sur le côté d’une lettre." },
  garden: { title: "Petit jardin", line: "Monte la rampe, puis va vers les lettres." },
  squeeze: {
    title: "Passage étroit",
    line: "Fais passer la mascotte entre les poteaux : la gelée se resserre puis reprend sa forme.",
  },
  mascots: { title: "Huit mascottes", line: "Huit visages, pour la charge et les bulles." },
  ten: { title: "Dix lettres", line: "Une longue rangée, pour la charge." },
  lab: { title: "Laboratoire", line: "Trois lettres GEL, dans la limite du laboratoire." },
};

const DISCOVERY_IDS = [
  "mascot",
  "town",
  "river",
  "plunge",
  "duo",
  "jelly",
  "blob",
  "pool",
  "waves",
  "bath",
  "shapes",
  "squeeze",
  "fusion",
  "garden",
] as const;
const TEST_IDS = ["mascots", "ten", "lab"] as const;

function byIds(ids: readonly string[]) {
  return ids
    .map((id) => UI_SCENES.find((fixture) => fixture.id === id))
    .filter((fixture): fixture is (typeof UI_SCENES)[number] => fixture !== undefined);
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
      mascotShape: object.mascotShape,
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

  const warning = el("p", "control-hint");
  warning.dataset.testid = "scene-replace-warning";
  warning.textContent =
    options.developer === false
      ? "Charger remplace la composition courante. Annuler retrouve la précédente."
      : "Charger remplace la composition courante. Avec l’historique hybride, Annuler retrouve la précédente.";

  const history = el("p", "control-hint");
  history.dataset.testid = "scene-history-hint";

  const current = el("p", "control-hint");
  current.dataset.testid = "scene-current";

  const discoveryList = el("div", "scene-list");
  discoveryList.dataset.testid = "scene-discovery";
  discoveryList.setAttribute("aria-label", "Scènes pour commencer");
  const otherList = el("div", "scene-list");
  otherList.dataset.testid = "scene-other";
  otherList.setAttribute("aria-label", "Autres scènes");
  const testsList = el("div", "scene-list scene-tests");
  testsList.id = "scene-tests";
  testsList.dataset.testid = "scene-tests";
  testsList.hidden = true;
  testsList.inert = true;
  testsList.setAttribute("aria-label", "Tests et laboratoire");
  const testsToggle = el("button", "chrome-button scene-tests-toggle", "Tests et laboratoire");
  testsToggle.type = "button";
  testsToggle.dataset.testid = "scene-tests-toggle";
  testsToggle.setAttribute("aria-expanded", "false");
  testsToggle.setAttribute("aria-controls", "scene-tests");
  testsToggle.addEventListener("click", () => {
    const open = testsList.hidden;
    testsList.hidden = !open;
    testsList.inert = !open;
    testsToggle.setAttribute("aria-expanded", String(open));
  });

  let lastCommand: Promise<unknown> = Promise.resolve();
  const track = (work: Promise<unknown>): Promise<unknown> => {
    lastCommand = work.catch(() => undefined);
    return work;
  };

  const placed = new Set<string>([...DISCOVERY_IDS, ...TEST_IDS]);
  const groups = [
    { fixtures: byIds(DISCOVERY_IDS), list: discoveryList },
    { fixtures: UI_SCENES.filter((fixture) => !placed.has(fixture.id)), list: otherList },
    { fixtures: byIds(TEST_IDS), list: testsList },
  ];
  const cards = groups.flatMap(({ fixtures, list }) =>
    fixtures.map((fixture) => {
      const card = el("button", "scene-card");
      card.type = "button";
      card.dataset.testid = `scene-${fixture.id}`;
      card.dataset.scene = fixture.id;

      const preview = el("span", "scene-preview");
      preview.dataset.preview = "neutral";
      preview.setAttribute("aria-hidden", "true");
      const shown = fixture.document.objects.slice(0, 4);
      for (const object of shown) {
        const chip = el(
          "span",
          object.mascot
            ? "scene-preview-mascot"
            : object.char === "blob"
              ? "scene-preview-blob"
              : "scene-preview-letter",
          previewLabel(object.char),
        );
        if (object.mascot) {
          chip.textContent = "";
          chip.append(mascotPortrait(object.mascotShape, object.flavor));
        } else chip.style.background = swatch(object.flavor);
        preview.append(chip);
      }
      if (fixture.document.objects.length > shown.length) {
        preview.append(el("span", "scene-preview-more", `+${fixture.document.objects.length - shown.length}`));
      }

      const copy = el("span", "scene-copy");
      const editorial = SCENE_COPY[fixture.id];
      const name = el("span", "scene-name", editorial?.title ?? fixture.title);
      const line = editorial?.line ?? fixture.description;
      const intention = el("span", "scene-intention", line);
      intention.dataset.testid = `scene-intention-${fixture.id}`;
      const engine = el("span", "scene-engine");
      engine.dataset.testid = `scene-engine-${fixture.id}`;
      copy.append(name, intention, engine);

      card.append(preview, copy);
      card.setAttribute("aria-label", `${name.textContent}. ${line}`);

      card.addEventListener("click", () => {
        if (card.disabled) return;
        void lastCommand
          .then(
            () => undefined,
            () => undefined,
          )
          .then(() => {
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
          })
          .catch((error) => onError?.(error));
      });

      list.append(card);
      return { fixture, card, engine };
    }),
  );

  const discovery = el("div", "scene-group");
  discovery.append(el("h3", undefined, "Pour commencer"), discoveryList);
  const others = el("div", "scene-group");
  if (otherList.childNodes.length) others.append(el("h3", undefined, "Autres scènes"), otherList);
  const tests = el("div", "scene-group");
  if (testsList.childNodes.length && options.developer !== false) tests.append(testsToggle, testsList);
  element.append(warning, history, current, discovery, others, tests);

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
      // Players see the size of the scene; engine compatibility is a developer detail.
      engine.textContent =
        options.developer === false
          ? `${fixture.document.objects.length} objet${fixture.document.objects.length > 1 ? "s" : ""}`
          : overLab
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
    current.textContent = matched
      ? `Composition actuelle : ${matched}`
      : "Composition personnelle — aucune démonstration chargée.";
  }

  return {
    element,
    dispose() {},
    render,
  };
}
