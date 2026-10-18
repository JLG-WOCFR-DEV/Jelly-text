import type { AppCommand, AppState, CommandResult, FloorKind, JellyApp, TransactionId } from "../app/index.ts";
import { admitObjectTransaction } from "../gestures.ts";
import { hasBasin } from "../app/floor.ts";
import { DAY_MOMENTS, formatHour } from "../graphics/daylight.ts";
import { createButton, createIconButton, el } from "./controls.ts";
import { createParameterSlider } from "./slider.ts";

export type DecorPopoverOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  onOpen?: () => void;
  busy?: () => boolean;
};

export type DecorPopoverHandle = {
  panel: HTMLElement;
  open(trigger: HTMLElement): void;
  close(focus?: boolean): boolean;
  isOpen(): boolean;
  render(state: Readonly<AppState>): void;
  dispose(): void;
};

/** The places, the town first: it is where the demo opens. */
const PLACES: ReadonlyArray<{ value: FloorKind; label: string }> = [
  { value: "town", label: "Mini-ville" },
  { value: "candy", label: "Rivière de bonbons" },
  { value: "salon", label: "Salon" },
  { value: "salon-pool", label: "Salon et bassin" },
  { value: "pool", label: "Bassin d’eau" },
  { value: "wood", label: "Plancher" },
  { value: "ceramic", label: "Céramique" },
  { value: "plain", label: "Travertin" },
];
/** Without a chosen hour the decor keeps its studio light, shown as early afternoon. */
const STUDIO_HOUR = 15;

/** « Décor » next to Incarner: where the scene takes place, and at what time of day. */
export function mountDecorPopover(app: JellyApp, options: DecorPopoverOptions): DecorPopoverHandle {
  const { run, onError } = options;
  const panel = el("section", "add-popover decor-popover");
  panel.id = "jelly-decor"; panel.dataset.testid = "decor-panel";
  panel.setAttribute("aria-label", "Décor"); panel.hidden = panel.inert = true;
  let trigger: HTMLElement | null = null;
  let latest = app.getState();

  const head = el("div", "add-head");
  const closeButton = createIconButton("Fermer le décor", "close", () => { close(true); }, onError);
  head.append(el("h2", undefined, "Décor"), closeButton);

  const places = el("div", "decor-places");
  places.setAttribute("role", "radiogroup"); places.setAttribute("aria-label", "Lieu");
  const placeButtons = PLACES.map(place => {
    const button = createButton(place.label, () => run({ type: "setFloor", floor: place.value }), onError);
    button.classList.add("decor-choice"); button.dataset.testid = `decor-${place.value}`; button.dataset.place = place.value;
    button.setAttribute("role", "radio");
    places.append(button);
    return button;
  });

  // The hour: four named moments, and a slider for anything in between (one undo step per drag).
  const moments = el("div", "decor-moments");
  moments.setAttribute("role", "radiogroup"); moments.setAttribute("aria-label", "Moment de la journée");
  const momentButtons = DAY_MOMENTS.map(moment => {
    const button = createButton(moment.label, () => run({ type: "setLight", value: { hour: moment.hour } }), onError);
    button.classList.add("decor-choice"); button.dataset.testid = `decor-hour-${moment.id}`;
    button.setAttribute("role", "radio");
    moments.append(button);
    return button;
  });
  let transaction: TransactionId | null = null, closing = false;
  const endGesture = async (cancel: boolean) => {
    const id = transaction; transaction = null;
    if (!id) return;
    closing = true;
    try { if (cancel) await app.cancelTransaction(id); else await app.commitTransaction(id); } finally { closing = false; }
  };
  const hour = createParameterSlider({
    definition: { id: "hour", label: "Réglage fin", min: 0, max: 24, step: .25, format: formatHour },
    waitForIdle: () => app.whenIdle(),
    onError,
    async onBegin() {
      if (transaction || closing) return;
      await admitObjectTransaction({ whenIdle: () => app.whenIdle(), stillHeld: () => !closing && !transaction, begin: () => (transaction = app.beginTransaction("Changer l’heure")) });
    },
    onPreview: value => run({ type: "setLight", value: { hour: value } }),
    onCommit: () => endGesture(false),
    onCancel: () => endGesture(true),
  });
  hour.element.dataset.testid = "decor-hour";

  panel.append(head, el("p", "add-section-label", "Lieu"), places, el("p", "add-section-label", "Heure"), moments, hour.element,
    el("p", "control-hint", "La nuit, les fenêtres et les lampadaires s’allument, et la statue de la fontaine brille."));

  const isOpen = () => !panel.hidden;
  function open(from: HTMLElement): void {
    trigger = from;
    panel.hidden = panel.inert = false;
    from.setAttribute("aria-expanded", "true");
    // Under its button, kept inside the toolbar's width.
    const bar = panel.offsetParent?.getBoundingClientRect(), box = from.getBoundingClientRect();
    if (bar && !matchMedia("(max-width: 800px)").matches) panel.style.left = `${Math.max(0, Math.min(box.left - bar.left - 16, bar.width - panel.offsetWidth))}px`;
    else panel.style.left = "";
    options.onOpen?.();
    (placeButtons.find(button => button.getAttribute("aria-checked") === "true") ?? placeButtons[0])?.focus({ preventScroll: true });
    window.dispatchEvent(new Event("resize"));
  }
  function close(focus = false): boolean {
    if (panel.hidden) return false;
    panel.hidden = panel.inert = true;
    trigger?.setAttribute("aria-expanded", "false");
    if (focus) trigger?.focus({ preventScroll: true });
    window.dispatchEvent(new Event("resize"));
    return true;
  }

  function render(state: Readonly<AppState>): void {
    latest = state;
    const capabilities = app.getCapabilities(), busy = state.simulation.status === "busy" || options.busy?.() === true;
    const floorOn = capabilities.commands.includes("setFloor") && !busy, lightOn = capabilities.commands.includes("setLight") && !busy;
    for (const button of placeButtons) {
      const value = button.dataset.place as FloorKind, current = state.document.floor === value;
      button.setAttribute("aria-checked", String(current)); button.classList.toggle("is-current", current);
      button.disabled = !floorOn || (hasBasin(value) && state.document.engine !== "hybrid");
    }
    const chosen = state.document.light.hour;
    for (const [i, button] of momentButtons.entries()) {
      const current = chosen !== undefined && Math.abs(chosen - DAY_MOMENTS[i]!.hour) < .01;
      button.setAttribute("aria-checked", String(current)); button.classList.toggle("is-current", current);
      button.disabled = !lightOn;
    }
    if (!hour.isEditing()) hour.render({ value: chosen ?? STUDIO_HOUR, mixed: false, enabled: lightOn });
  }
  render(latest);

  return {
    panel, open, close, isOpen, render,
    dispose() { void endGesture(true); hour.dispose(); },
  };
}
