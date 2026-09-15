import {
  COLOR_OPTIONS,
  type AppCommand,
  type AppState,
  type CommandResult,
  type JellyApp,
  type SceneObject,
} from "../app/index.ts";
import { el } from "./controls.ts";

/** Token strip mirroring `document.objects` in order: letters and drops, click to select. */

export type ComposerOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
};

export type ComposerHandle = {
  element: HTMLElement;
  render(state: Readonly<AppState>): void;
  dispose(): void;
};

const FLAVOR_LABEL = new Map(COLOR_OPTIONS.map((color) => [color.id, color.label] as const));
const FLAVOR_SWATCH = new Map(COLOR_OPTIONS.map((color) => [color.id, color.swatch] as const));

export function tokenLabel(object: Pick<SceneObject, "char" | "flavor">): string {
  const flavor = FLAVOR_LABEL.get(object.flavor) ?? object.flavor;
  return object.char === "blob" ? `Goutte, ${flavor.toLowerCase()}` : `Lettre ${object.char}, ${flavor.toLowerCase()}`;
}

export function nextSelection(current: readonly string[], id: string, additive: boolean): string[] {
  if (additive) return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  if (current.length === 1 && current[0] === id) return [];
  return [id];
}

export function mountComposer(app: JellyApp, options: ComposerOptions): ComposerHandle {
  const { run, onError } = options;
  const element = el("div", "composer-strip");
  element.dataset.testid = "composer-strip";
  element.setAttribute("role", "listbox");
  element.setAttribute("aria-label", "Formes posées, dans l’ordre");
  element.setAttribute("aria-multiselectable", "true");

  const tokens = new Map<string, HTMLButtonElement>();
  let order: string[] = [];
  let tabStop: string | undefined;
  let latest: Readonly<AppState> = app.getState();
  let disposed = false;

  const setTabStop = (id: string): void => {
    tabStop = id;
    for (const [tokenId, token] of tokens) token.tabIndex = tokenId === id ? 0 : -1;
  };

  const select = (id: string, additive: boolean): void => {
    const ids = nextSelection(latest.presentation.selection, id, additive);
    void Promise.resolve()
      .then(() => run({ type: "select", ids }))
      .catch((error) => onError?.(error));
  };

  const onKey = (event: KeyboardEvent): void => {
    const active = document.activeElement as HTMLButtonElement | null;
    const index = order.findIndex((id) => tokens.get(id) === active);
    if (index < 0 || active?.disabled) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next = event.key === "Home"
        ? 0
        : event.key === "End"
          ? order.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + order.length) % order.length;
      setTabStop(order[next]!);
      tokens.get(order[next]!)?.focus();
      return;
    }
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      select(order[index]!, event.shiftKey);
    }
  };
  element.addEventListener("keydown", onKey);

  function createToken(object: SceneObject): HTMLButtonElement {
    const token = el("button", "composer-token");
    token.type = "button";
    token.setAttribute("role", "option");
    token.dataset.testid = `composer-token-${object.id}`;
    token.dataset.kind = object.char === "blob" ? "blob" : "letter";
    token.append(el("span", "composer-token-glyph", object.char === "blob" ? "" : object.char));
    token.addEventListener("focus", () => setTabStop(object.id));
    token.addEventListener("click", (event) => {
      if (token.disabled) return;
      setTabStop(object.id);
      select(object.id, event.shiftKey);
    });
    return token;
  }

  function paintToken(token: HTMLButtonElement, object: SceneObject, selected: boolean, tabbable: boolean, busy: boolean): void {
    token.dataset.kind = object.char === "blob" ? "blob" : "letter";
    token.dataset.flavor = object.flavor;
    token.style.setProperty("--flavor", FLAVOR_SWATCH.get(object.flavor) ?? "#ddd");
    const glyph = token.firstChild as HTMLElement | null;
    if (glyph) glyph.textContent = object.char === "blob" ? "" : object.char;
    const label = tokenLabel(object);
    token.setAttribute("aria-label", label);
    token.title = selected ? `${label} · sélectionnée. Clic : désélectionner.` : `${label}. Clic : sélectionner, Maj+clic : ajouter à la sélection.`;
    token.setAttribute("aria-selected", String(selected));
    token.classList.toggle("is-selected", selected);
    token.tabIndex = tabbable ? 0 : -1;
    token.disabled = busy;
  }

  return {
    element,
    render(state) {
      if (disposed) return;
      latest = state;
      const objects = state.document.objects;
      const ids = objects.map((object) => object.id);
      const grew = ids.length > order.length;
      const focusedIndex = order.findIndex((id) => tokens.get(id) === document.activeElement);
      const removedFocus = focusedIndex >= 0 && !ids.includes(order[focusedIndex]!);
      for (const id of order) if (!ids.includes(id)) { tokens.get(id)?.remove(); tokens.delete(id); }
      const selection = state.presentation.selection;
      const busy = state.simulation.status === "busy";
      tabStop = removedFocus ? ids[Math.min(focusedIndex, ids.length - 1)]
        : tabStop && ids.includes(tabStop) ? tabStop
          : selection.find((id) => ids.includes(id)) ?? ids[0];
      objects.forEach((object, index) => {
        let token = tokens.get(object.id);
        if (!token) {
          token = createToken(object);
          tokens.set(object.id, token);
          if (grew && order.length) token.classList.add("is-new");
        }
        paintToken(token, object, selection.includes(object.id), object.id === tabStop, busy);
        const current = element.childNodes[index];
        if (current !== token) {
          if (current) element.insertBefore(token, current as Node);
          else element.append(token);
        }
      });
      order = ids;
      if (removedFocus && tabStop && !busy && !element.hidden && !element.inert) tokens.get(tabStop)?.focus();
      element.dataset.count = String(ids.length);
      element.dataset.blobs = String(objects.filter((object) => object.char === "blob").length);
      if (grew && typeof element.scrollWidth === "number") element.scrollLeft = element.scrollWidth;
    },
    dispose() {
      disposed = true;
      element.removeEventListener("keydown", onKey);
      element.replaceChildren();
      tokens.clear();
    },
  };
}
