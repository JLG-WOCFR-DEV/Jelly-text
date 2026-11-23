import { ARRIVAL_DEFAULTS, ARRIVAL_NAME_LIMIT, arrivalName, validateArrival, type Arrival } from "#sim/arrival.ts";
import { COLOR_OPTIONS, RECIPES } from "../../src/app/registry.ts";
import { MASCOT_SHAPES } from "../../src/sdf/mascot-shapes.ts";
import { el } from "../../src/ui/controls.ts";
import { mascotPortrait, paintMascotPortrait } from "../../src/ui/mascot-portrait.ts";
import "./arrival.css";

type Option = { id: string; label: string };

function selectField(label: string, name: string, options: readonly Option[], value: string) {
  const field = el("div", "arrival-field");
  const title = el("label", undefined, label);
  const select = el("select");
  select.name = name;
  select.id = `arrival-${name}`;
  title.htmlFor = select.id;
  for (const { label, id } of options) select.add(new Option(label, id));
  select.value = value;
  field.append(title, select);
  return { field, select };
}

function nameField(label: string, name: string, value: string) {
  const field = el("div", "arrival-field");
  const title = el("label", undefined, label);
  const input = el("input");
  input.name = name;
  input.id = `arrival-${name}`;
  input.required = true;
  input.value = value;
  input.maxLength = ARRIVAL_NAME_LIMIT;
  input.setAttribute("autocomplete", name === "player" ? "nickname" : "off");
  title.htmlFor = input.id;
  const error = el("p", "arrival-error");
  error.id = `${input.id}-error`;
  error.hidden = true;
  input.setAttribute("aria-describedby", error.id);
  input.addEventListener("input", () => {
    if (!arrivalName(input.value)) return;
    error.hidden = true;
    input.removeAttribute("aria-invalid");
  });
  field.append(title, input, error);
  return { field, input, error };
}

export function mountArrival(enter: (arrival: Arrival) => Promise<void>): () => void {
  const page = el("main", "arrival");
  page.dataset.testid = "game-arrival";
  const card = el("div", "arrival-card");
  const intro = el("div", "arrival-intro");
  const title = el("h1", undefined, "Jelly World");
  title.tabIndex = -1;
  const portrait = mascotPortrait(ARRIVAL_DEFAULTS.shape, ARRIVAL_DEFAULTS.flavor);
  portrait.classList.add("arrival-portrait");
  intro.append(title, portrait);

  const form = el("form", "arrival-form");
  form.noValidate = true;
  const player = nameField("Ton nom", "player", ARRIVAL_DEFAULTS.player);
  const island = nameField("Nom de l’île", "island", ARRIVAL_DEFAULTS.island);
  const shape = selectField("Forme", "shape", MASCOT_SHAPES, ARRIVAL_DEFAULTS.shape);
  const flavor = selectField("Parfum", "flavor", COLOR_OPTIONS, ARRIVAL_DEFAULTS.flavor);
  const coating = selectField("Nappage", "coating", RECIPES, ARRIVAL_DEFAULTS.coating);
  const avatar = el("fieldset");
  const note = el("p", "arrival-recipe");
  note.id = "arrival-recipe";
  coating.select.setAttribute("aria-describedby", note.id);
  avatar.append(el("legend", undefined, "Ta gelée"), shape.field, flavor.field, coating.field, note);
  const preview = () => {
    const appearance = validateArrival({ ...ARRIVAL_DEFAULTS, player: "Jelly", shape: shape.select.value, flavor: flavor.select.value, coating: coating.select.value });
    if (!appearance) return;
    paintMascotPortrait(portrait, appearance.shape, appearance.flavor);
    note.textContent = RECIPES.find(recipe => recipe.id === appearance.coating)!.description;
  };
  avatar.addEventListener("change", preview);
  preview();

  const submit = el("button", "arrival-submit", "Entrer dans le village");
  submit.type = "submit";
  const status = el("p", "arrival-error");
  status.setAttribute("role", "status");
  const studio = el("a", "arrival-studio", "Ouvrir le Studio Jelly Text");
  studio.href = "./apps/studio/";
  form.append(player.field, island.field, avatar, submit, status, studio);
  card.append(intro, form);
  page.append(card);
  document.body.append(page);
  title.focus({ preventScroll: true });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const missing = [player, island].filter(({ input }) => !arrivalName(input.value));
    if (missing.length) {
      for (const { input, error } of missing) {
        input.setAttribute("aria-invalid", "true");
        error.textContent = `Saisis un nom de 1 à ${ARRIVAL_NAME_LIMIT} caractères.`;
        error.hidden = false;
      }
      missing[0]?.input.focus();
      return;
    }
    const arrival = validateArrival(Object.fromEntries(new FormData(form)));
    if (!arrival) return;
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    status.textContent = "Préparation de ton arrivée…";
    try {
      await enter(arrival);
      page.remove();
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Réessaie d’entrer dans le village.";
      submit.disabled = false;
      form.removeAttribute("aria-busy");
    }
  });
  return () => page.remove();
}
