import type { AppCommand, AppState, CommandResult, JellyApp, SceneObject } from "../app/index.ts";
import { createButton, el, labeled, section } from "./controls.ts";
import { mascotShapeLabel } from "../sdf/mascot-shapes.ts";
import { itemName } from "#sim/items.ts";
import { decorBase } from "#sim/catalogue.ts";
import { VILLAGERS } from "#sim/residents.ts";

export function objectName(object: SceneObject, index: number): string {
  if (object.id === "village-mailbox") return "Boîte aux lettres";
  if (object.decorItem) return `${itemName(decorBase(object.decorItem))} · ${index + 1}`;
  if (object.villager) return VILLAGERS.find((v) => v.id === object.villager)!.name;
  const name =
    object.prop === "post"
      ? "Poteau"
      : object.prop === "block"
        ? "Bloc"
        : object.prop === "ramp"
          ? "Rampe"
          : object.mascot
            ? object.mascotShape && object.mascotShape !== "drop"
              ? mascotShapeLabel(object.mascotShape)
              : "Mascotte"
            : object.char === "blob"
              ? "Goutte"
              : `Lettre ${object.char}`;
  return `${name} · ${index + 1}`;
}

export function mountObjectList(
  app: JellyApp,
  options: {
    run(command: AppCommand): Promise<CommandResult>;
    onError?: (error: unknown) => void;
    extraBusy?: () => boolean;
  },
) {
  const element = section(
    "Objets",
    "Sélectionne une forme ici, même si elle est masquée. Maj-clic ajoute ou retire un objet.",
  );
  element.dataset.testid = "object-list";
  const search = el("input");
  search.type = "search";
  search.placeholder = "Lettre, mascotte, goutte…";
  search.dataset.testid = "object-search";
  const actions = el("div", "object-list-actions");
  const all = createButton(
    "Tout sélectionner",
    () => options.run({ type: "select", ids: app.getState().document.objects.map((object) => object.id) }),
    options.onError,
  );
  const clear = createButton("Désélectionner", () => options.run({ type: "select", ids: [] }), options.onError);
  all.dataset.testid = "select-all";
  clear.dataset.testid = "clear-selection";
  actions.append(all, clear);
  const count = el("p", "control-hint");
  count.dataset.testid = "object-count";
  count.setAttribute("role", "status");
  const list = el("div", "object-rows");
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Objets de la composition");
  const empty = el("p", "control-hint");
  const rows = new Map<string, HTMLButtonElement>();
  let signature = "";
  let disposed = false;
  const render = (state: Readonly<AppState>) => {
    if (disposed) return;
    const busy = state.simulation.status === "busy" || !!state.presentation.transaction || !!options.extraBusy?.();
    const objects = state.document.objects;
    const nextSignature = objects.map((object, index) => `${object.id}:${objectName(object, index)}`).join("|");
    if (signature !== nextSignature) {
      const focusedId = [...rows].find(([, row]) => document.activeElement === row)?.[0];
      signature = nextSignature;
      rows.clear();
      list.replaceChildren();
      objects.forEach((object, index) => {
        const row = el("button", "chrome-button object-row");
        row.type = "button";
        row.textContent = objectName(object, index);
        row.dataset.testid = `object-${object.id}`;
        row.addEventListener("click", (event) => {
          if (row.disabled) return;
          const selected = app.getState().presentation.selection;
          const additive =
            (event as MouseEvent).shiftKey || (event as MouseEvent).metaKey || (event as MouseEvent).ctrlKey;
          const ids = additive
            ? selected.includes(object.id)
              ? selected.filter((id) => id !== object.id)
              : [...selected, object.id]
            : [object.id];
          void options.run({ type: "select", ids }).catch((error) => options.onError?.(error));
        });
        rows.set(object.id, row);
        list.append(row);
      });
      if (focusedId) rows.get(focusedId)?.focus({ preventScroll: true });
    }
    const query = search.value.trim().toLocaleLowerCase("fr");
    let visible = 0;
    objects.forEach((object) => {
      const row = rows.get(object.id)!;
      row.hidden = row.inert = !row.textContent?.toLocaleLowerCase("fr").includes(query);
      if (!row.hidden) visible++;
      row.disabled = busy;
      row.setAttribute("aria-pressed", String(state.presentation.selection.includes(object.id)));
    });
    all.disabled = busy || !objects.length;
    clear.disabled = busy || !state.presentation.selection.length;
    count.textContent = `${state.presentation.selection.length} sélectionné${state.presentation.selection.length > 1 ? "s" : ""} · ${objects.length} objet${objects.length > 1 ? "s" : ""}`;
    empty.hidden = visible > 0;
    empty.textContent = objects.length
      ? "Aucun objet ne correspond à la recherche."
      : "Ajoute du texte ou une forme pour commencer.";
  };
  const onInput = () => render(app.getState());
  search.addEventListener("input", onInput);
  element.append(labeled("Rechercher un objet", search), actions, count, list, empty);
  return {
    element,
    render,
    dispose() {
      disposed = true;
      search.removeEventListener("input", onInput);
      rows.clear();
      element.replaceChildren();
    },
  };
}
