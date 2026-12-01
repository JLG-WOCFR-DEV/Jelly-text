import {
  RECIPES,
  type AppCommand,
  type AppState,
  type CommandResult,
  type EngineCapabilities,
  type JellyApp,
  type RecipeId,
  type SceneObject,
} from "../app/index.ts";
import { createButton, el } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type RecipePickerOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
};

export type RecipePickerHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  cancelDraft(): boolean;
};

type RecipeReading = {
  kind: "named" | "custom" | "mixed";
  id: RecipeId | "custom" | null;
};

function recipeReading(state: Readonly<AppState>): RecipeReading {
  const selected = state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
  const sources: ReadonlyArray<Pick<SceneObject, "recipeId">> = selected.length ? selected : [state.document.defaults];
  const first = sources[0]!.recipeId;
  if (sources.some((source) => source.recipeId !== first)) return { kind: "mixed", id: null };
  if (first === "custom") return { kind: "custom", id: "custom" };
  return { kind: "named", id: first };
}

function isRecipeId(value: string): value is RecipeId {
  return RECIPES.some((recipe) => recipe.id === value);
}

export function mountRecipePicker(app: JellyApp, options: RecipePickerOptions): RecipePickerHandle {
  const { run, onError, extraBusy } = options;
  const element = el("section", "recipe-picker");
  element.dataset.testid = "recipe-picker";

  const heading = el("div", "recipe-picker-head");
  heading.append(el("span", "control-label", "Recette"));
  const status = el("p", "control-hint");
  status.dataset.testid = "recipe-status";
  const target = el("p", "control-hint");
  target.dataset.testid = "recipe-target";
  heading.append(status, target);

  const grid = el("div", "recipe-grid");
  grid.setAttribute("role", "radiogroup");
  grid.setAttribute("aria-label", "Recette");

  let lastCommand: Promise<unknown> = Promise.resolve();
  const waitForIdle = (): Promise<void> =>
    lastCommand.then(
      () => undefined,
      () => undefined,
    );
  const track = (work: Promise<unknown>): Promise<unknown> => {
    lastCommand = work.catch(() => undefined);
    return work;
  };

  let pending: RecipeId | null = null;
  let lastNamed: RecipeId | null = null;
  let namedBeforeDraft: RecipeId | null = null;
  let drafting = false;
  let disposed = false;

  const applyRecipe = (recipeId: RecipeId, restart: boolean): Promise<CommandResult> => {
    const previousNamed = lastNamed;
    pending = recipeId;
    lastNamed = recipeId;
    drafting = false;
    return track(run({ type: "applyRecipe", recipeId, restart })).then((result) => {
      const outcome = result as CommandResult;
      pending = null;
      if (!outcome.ok) lastNamed = previousNamed;
      if (!disposed) render(app.getState());
      return outcome;
    });
  };

  const cards = RECIPES.map((recipe) => {
    const card = el("button", "recipe-card");
    card.type = "button";
    card.setAttribute("role", "radio");
    card.setAttribute("aria-label", `${recipe.label}. ${recipe.description}`);
    card.dataset.testid = `recipe-${recipe.id}`;
    card.dataset.recipe = recipe.id;

    const preview = el("span", "recipe-preview");
    preview.dataset.recipe = recipe.id;
    preview.dataset.preview = "neutral";
    preview.setAttribute("aria-hidden", "true");

    const copy = el("span", "recipe-copy");
    copy.append(el("span", "recipe-name", recipe.label), el("span", "recipe-description", recipe.description));
    card.append(preview, copy);

    card.addEventListener("click", () => {
      if (card.disabled) return;
      void waitForIdle()
        .then(() => {
          const engine = app.getState().document.engine;
          if (!recipe.engines.includes(engine)) return;
          if (engine === "volumetric") {
            if (!drafting) namedBeforeDraft = lastNamed;
            pending = recipe.id;
            lastNamed = recipe.id;
            drafting = true;
            render(app.getState());
            return;
          }
          return applyRecipe(recipe.id, false);
        })
        .catch((error) => onError?.(error));
    });
    grid.append(card);
    return { recipe, card };
  });

  grid.addEventListener("keydown", (event) => {
    const enabled = cards.filter((row) => !row.card.disabled);
    const index = enabled.findIndex((row) => row.card === document.activeElement);
    if (index < 0 || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? enabled.length - 1
          : (index + (event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1) + enabled.length) %
            enabled.length;
    enabled[next]!.card.focus();
    enabled[next]!.card.click();
  });

  const restore = createButton(
    "Rétablir la recette",
    async () => {
      const recipeId = pending && isRecipeId(pending) ? pending : lastNamed;
      if (!recipeId) return;
      await waitForIdle();
      await applyRecipe(recipeId, true);
    },
    onError,
  );
  restore.dataset.testid = "restore-recipe";

  element.append(heading, grid, restore);

  function render(state: Readonly<AppState>): void {
    if (disposed) return;
    const capabilities: Readonly<EngineCapabilities> = app.getCapabilities();
    const selected = state.document.objects.filter((object) => state.presentation.selection.includes(object.id));
    const reading = recipeReading(state);
    if (!drafting && reading.kind === "named" && reading.id && isRecipeId(reading.id)) lastNamed = reading.id;
    const shown =
      pending && isRecipeId(pending)
        ? pending
        : reading.kind === "named" && reading.id && isRecipeId(reading.id)
          ? reading.id
          : null;
    const busy = state.simulation.status === "busy" || extraBusy?.() === true;
    const commandOn = capabilities.commands.includes("applyRecipe");
    const volumetric = state.document.engine === "volumetric";

    target.textContent = selected.length ? "Matière des objets sélectionnés" : "Matière des prochains objets";
    status.textContent =
      reading.kind === "mixed"
        ? "Plusieurs matières"
        : reading.kind === "custom"
          ? "Personnalisé"
          : (RECIPES.find((recipe) => recipe.id === reading.id)?.label ?? "");

    grid.setAttribute(
      "aria-label",
      selected.length ? "Recette des objets sélectionnés" : "Recette des prochains objets",
    );
    restore.textContent = volumetric ? "Repartir avec cette recette" : "Rétablir la recette";

    for (const { recipe, card } of cards) {
      const compatible = recipe.engines.includes(state.document.engine);
      const enabled = commandOn && compatible && !busy;
      updateControlAvailability(card, enabled);
      card.title = compatible
        ? `${recipe.label}. ${recipe.description}`
        : "Cette recette n’est pas compatible avec le moteur actif.";
      const checked = shown === recipe.id;
      card.setAttribute("aria-checked", String(checked));
      card.classList.toggle("is-selected", checked);
    }

    const restoreId = pending && isRecipeId(pending) ? pending : lastNamed;
    const restoreOn = commandOn && !busy && !!restoreId && (reading.kind !== "mixed" || !!pending);
    updateControlAvailability(restore, restoreOn);
  }

  render(app.getState());

  return {
    element,
    dispose() {
      disposed = true;
      pending = null;
    },
    render,
    cancelDraft() {
      if (!drafting) return false;
      pending = null;
      drafting = false;
      lastNamed = namedBeforeDraft;
      namedBeforeDraft = null;
      render(app.getState());
      return true;
    },
  };
}
