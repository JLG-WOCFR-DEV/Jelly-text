import { COLOR_OPTIONS, type AppCommand, type AppState, type CommandResult } from "../app/index.ts";
import { mascotShapeLabel } from "../sdf/mascot-shapes.ts";
import { bindSceneIsolation, el } from "./controls.ts";

type FlavorId = (typeof COLOR_OPTIONS)[number]["id"];
const COLUMNS = 4;

/** Name shown in the menu title: the letter itself, the character's shape, or the kind of object. */
export function objectLabel(state: Readonly<AppState>, id: string): string {
  const object = state.document.objects.find((item) => item.id === id);
  if (!object) return "Forme";
  if (object.prop) return object.prop === "block" ? "Bloc" : object.prop === "ramp" ? "Rampe" : "Poteau";
  if (object.mascot) return mascotShapeLabel(object.mascotShape ?? "drop");
  return object.char === "blob" ? "Goutte" : object.char;
}

/** Desktop right click: the selected shape's colours, at the pointer, without opening the settings. */
export function mountColorMenu(options: {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
}) {
  const element = el("div", "color-menu");
  element.dataset.testid = "color-menu";
  element.setAttribute("role", "menu");
  element.hidden = element.inert = true;
  const title = el("p", "color-menu-title");
  title.id = "jelly-color-menu-title";
  element.setAttribute("aria-labelledby", title.id);
  const grid = el("div", "color-menu-grid");
  const swatches = COLOR_OPTIONS.map((color) => {
    const node = el("button", "flavor");
    node.type = "button";
    node.tabIndex = -1;
    node.setAttribute("role", "menuitemradio");
    node.setAttribute("aria-checked", "false");
    node.setAttribute("aria-label", color.label);
    node.title = color.label;
    node.style.setProperty("--flavor", color.swatch);
    node.dataset.testid = `color-menu-${color.id}`;
    node.addEventListener("click", () => {
      close(false);
      void options.run({ type: "setColor", flavor: color.id as FlavorId }).catch((error) => options.onError?.(error));
    });
    grid.append(node);
    return node;
  });
  element.append(title, grid);
  const isolate = bindSceneIsolation(element);
  let returnFocus: Element | null = null;

  function close(restore = true): void {
    if (element.hidden) return;
    element.hidden = element.inert = true;
    if (restore && returnFocus instanceof HTMLElement && returnFocus.isConnected)
      returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }
  const focusAt = (index: number) =>
    swatches[(index + swatches.length) % swatches.length]?.focus({ preventScroll: true });
  const onKey = (event: KeyboardEvent) => {
    if (element.hidden) return;
    const index = swatches.findIndex((node) => node === document.activeElement);
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS } as Record<string, number>;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key in step) {
      event.preventDefault();
      event.stopPropagation();
      focusAt((index < 0 ? 0 : index) + step[event.key]!);
    } else if (event.key === "Tab") close(false);
  };
  const onOutside = (event: Event) => {
    if (!element.hidden && event.target instanceof Node && !element.contains(event.target)) close(false);
  };
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("pointerdown", onOutside, true);
  const onResize = () => close(false);
  window.addEventListener("resize", onResize);

  function open(label: string, flavor: string | null, clientX: number, clientY: number): void {
    returnFocus = document.activeElement;
    title.textContent = `Couleur · ${label}`;
    for (const [i, node] of swatches.entries()) {
      const current = COLOR_OPTIONS[i]!.id === flavor;
      node.setAttribute("aria-checked", String(current));
      node.classList.toggle("is-active", current);
    }
    element.hidden = element.inert = false;
    const box = { width: element.offsetWidth, height: element.offsetHeight };
    element.style.left = `${Math.round(Math.max(8, Math.min(clientX + 6, innerWidth - box.width - 8)))}px`;
    element.style.top = `${Math.round(Math.max(8, Math.min(clientY + 6, innerHeight - box.height - 8)))}px`;
    focusAt(
      Math.max(
        0,
        swatches.findIndex((node) => node.getAttribute("aria-checked") === "true"),
      ),
    );
  }
  return {
    element,
    isOpen: () => !element.hidden,
    close,
    open,
    openAt(label: string, flavor: string | null, _placement: "center"): void {
      open(label, flavor, 0, 0);
      const box = { width: element.offsetWidth, height: element.offsetHeight };
      const rail = document.querySelector(".toolbar")?.getBoundingClientRect();
      element.style.left = `${Math.max(8, Math.round((innerWidth - box.width) / 2))}px`;
      element.style.top = `${Math.max(8, Math.min((rail?.bottom ?? 60) + 10, innerHeight - box.height - 8))}px`;
    },
    dispose(): void {
      close(false);
      isolate();
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onOutside, true);
      window.removeEventListener("resize", onResize);
      element.remove();
    },
  };
}
