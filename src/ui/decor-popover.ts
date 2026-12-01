import type { AppCommand, AppState, CommandResult, FloorKind, JellyApp, TransactionId } from "../app/index.ts";
import { admitObjectTransaction } from "../gestures.ts";
import { hasBasin } from "../app/floor.ts";
import { DAY_MOMENTS, formatHour } from "../graphics/daylight.ts";
import { bindSceneIsolation, createButton, createIconButton, el, setControlName } from "./controls.ts";
import { createParameterSlider } from "./slider.ts";
import { villageStore } from "../services/village.ts";

export type DecorPopoverOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  onOpen?: () => void;
  busy?: () => boolean;
  announce?: (text: string) => void;
};

export type DecorPopoverHandle = {
  panel: HTMLElement;
  open(trigger: HTMLElement, section?: "decor" | "hour"): void;
  close(focus?: boolean): boolean;
  isOpen(trigger?: HTMLElement): boolean;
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

export function describeHour(hour: number, floor: FloorKind = "town"): string {
  const h = hour % 24;
  const sky =
    h >= 21 || h <= 5
      ? `la nuit est tombée${floor === "town" ? " : la statue brille" : ""}`
      : h >= 18
        ? "le soleil se couche"
        : h < 11
          ? "le jour se lève"
          : "il fait jour";
  return `${formatHour(hour)}, ${sky}.`;
}

/** « Décor » next to Incarner: where the scene takes place, and at what time of day. */
export function mountDecorPopover(app: JellyApp, options: DecorPopoverOptions): DecorPopoverHandle {
  const { run, onError } = options;
  const panel = el("section", "add-popover decor-popover");
  panel.id = "jelly-decor";
  panel.dataset.testid = "decor-panel";
  panel.dataset.jellyUi = "true";
  const isolate = bindSceneIsolation(panel);
  panel.setAttribute("aria-label", "Décor");
  panel.hidden = panel.inert = true;
  let trigger: HTMLElement | null = null;
  let home: HTMLElement | null = null;
  let latest = app.getState();
  const choose = async (command: AppCommand, finish: boolean) => {
    const before = app.getState().document;
    const result = await run(command);
    if (result.ok) {
      const after = app.getState().document;
      if (command.type === "setFloor" && after.floor !== before.floor)
        options.announce?.(`Décor : ${PLACES.find((place) => place.value === after.floor)!.label}.`);
      if (command.type === "setLight" && after.light.hour !== before.light.hour)
        options.announce?.(describeHour(after.light.hour!, after.floor));
      if (finish) close(true);
    }
    return result;
  };

  const head = el("div", "add-head");
  const closeButton = createIconButton(
    "Fermer le décor",
    "close",
    () => {
      close(true);
    },
    onError,
  );
  const title = el("h2", undefined, "Décor");
  head.append(title, closeButton);

  const places = el("div", "decor-places");
  places.setAttribute("role", "radiogroup");
  places.setAttribute("aria-label", "Lieu");
  const placeButtons = PLACES.map((place) => {
    const button = createButton(place.label, () => choose({ type: "setFloor", floor: place.value }, true), onError);
    button.classList.add("decor-choice");
    button.dataset.testid = `decor-${place.value}`;
    button.dataset.place = place.value;
    button.setAttribute("role", "radio");
    places.append(button);
    return button;
  });

  // The hour: four named moments, and a slider for anything in between (one undo step per drag).
  const moments = el("div", "decor-moments");
  moments.setAttribute("role", "radiogroup");
  moments.setAttribute("aria-label", "Moment de la journée");
  const momentButtons = DAY_MOMENTS.map((moment) => {
    const button = createButton(
      moment.label,
      () => choose({ type: "setLight", value: { hour: moment.hour } }, true),
      onError,
    );
    button.classList.add("decor-choice");
    button.dataset.testid = `decor-hour-${moment.id}`;
    button.setAttribute("role", "radio");
    moments.append(button);
    return button;
  });
  function radioKeys(group: HTMLElement, buttons: HTMLButtonElement[], command: (index: number) => AppCommand): void {
    group.addEventListener("keydown", (event) => {
      const enabled = buttons.filter((button) => !button.disabled);
      const index = enabled.indexOf(document.activeElement as HTMLButtonElement);
      if (
        index < 0 ||
        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", " ", "Enter"].includes(event.key)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === " " || event.key === "Enter") {
        enabled[index]!.click();
        return;
      }
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? enabled.length - 1
            : (index + (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1) + enabled.length) % enabled.length;
      const button = enabled[next]!;
      button.focus({ preventScroll: true });
      void choose(command(buttons.indexOf(button)), false).catch(onError);
    });
  }
  radioKeys(places, placeButtons, (index) => ({ type: "setFloor", floor: PLACES[index]!.value }));
  radioKeys(moments, momentButtons, (index) => ({ type: "setLight", value: { hour: DAY_MOMENTS[index]!.hour } }));
  const rove = (buttons: HTMLButtonElement[]) => {
    const entry =
      buttons.find((button) => !button.disabled && button.getAttribute("aria-checked") === "true") ??
      buttons.find((button) => !button.disabled);
    for (const button of buttons) button.tabIndex = button === entry ? 0 : -1;
  };
  let transaction: TransactionId | null = null,
    closing = false;
  let gestureHour: number | undefined;
  const endGesture = async (cancel: boolean) => {
    const id = transaction;
    transaction = null;
    if (!id) return;
    closing = true;
    try {
      if (cancel) await app.cancelTransaction(id);
      else {
        await app.commitTransaction(id);
        const accepted = app.getState().document.light.hour;
        if (accepted !== undefined && accepted !== gestureHour)
          options.announce?.(describeHour(accepted, app.getState().document.floor));
      }
    } finally {
      closing = false;
    }
  };
  const hour = createParameterSlider({
    definition: { id: "hour", label: "Réglage fin", min: 0, max: 24, step: 0.25, format: formatHour },
    waitForIdle: () => app.whenIdle(),
    onError,
    async onBegin() {
      if (transaction || closing) return;
      gestureHour = app.getState().document.light.hour;
      await admitObjectTransaction({
        whenIdle: () => app.whenIdle(),
        stillHeld: () => !panel.hidden && !closing && !transaction,
        begin: () => (transaction = app.beginTransaction("Changer l’heure")),
      });
    },
    onPreview: (value) => run({ type: "setLight", value: { hour: value } }),
    onCommit: () => endGesture(false),
    onCancel: () => endGesture(true),
  });
  hour.element.dataset.testid = "decor-hour";

  const placeLabel = el("p", "add-section-label", "Lieu");
  const realLabel = el("label", "control-field"),
    real = el("input");
  real.type = "checkbox";
  real.dataset.testid = "village-real-time";
  realLabel.append(real, el("span", undefined, "Heure réelle"));
  real.addEventListener("change", () =>
    villageStore().change((s) => {
      s.realTime = real.checked;
    }),
  );
  panel.append(
    head,
    placeLabel,
    places,
    el("p", "add-section-label", "Heure"),
    moments,
    hour.element,
    realLabel,
    el(
      "p",
      "control-hint",
      "La nuit, la Mini-ville s’illumine de rose et de turquoise, et des grappes de lucioles se promènent près des arbres et de l’eau.",
    ),
  );

  const isOpen = (from?: HTMLElement) => !panel.hidden && (!from || trigger === from);
  function positionPanel(): void {
    if (!isOpen() || !trigger) return;
    home ??= panel.parentElement;
    const mobile = window.matchMedia("(max-width: 800px)").matches;
    // Backdrop blur on the toolbar creates a fixed containing block. The mobile
    // sheet must live outside it to remain anchored to the viewport in Auto too.
    const parent = mobile ? document.body : home;
    if (parent && panel.parentElement !== parent) parent.append(panel);
    const bar = panel.offsetParent?.getBoundingClientRect(),
      box = trigger.getBoundingClientRect();
    panel.style.left =
      bar && !mobile ? `${Math.max(0, Math.min(box.left - bar.left - 16, bar.width - panel.offsetWidth))}px` : "";
  }
  function open(from: HTMLElement, section: "decor" | "hour" = "decor"): void {
    if (isOpen()) close(false);
    trigger = from;
    const hourOnly = section === "hour";
    placeLabel.hidden = places.hidden = places.inert = hourOnly;
    title.textContent = hourOnly ? "Heure de la journée" : "Décor";
    panel.setAttribute("aria-label", title.textContent);
    setControlName(closeButton, hourOnly ? "Fermer l’heure" : "Fermer le décor");
    panel.hidden = panel.inert = false;
    from.setAttribute("aria-expanded", "true");
    positionPanel();
    options.onOpen?.();
    const buttons = hourOnly ? momentButtons : placeButtons;
    (buttons.find((button) => button.getAttribute("aria-checked") === "true") ?? buttons[0])?.focus({
      preventScroll: true,
    });
    window.dispatchEvent(new Event("resize"));
  }
  function close(focus = false): boolean {
    if (panel.hidden) return false;
    panel.hidden = panel.inert = true;
    hour.abort();
    void endGesture(true).catch(onError);
    trigger?.setAttribute("aria-expanded", "false");
    if (focus) trigger?.focus({ preventScroll: true });
    window.dispatchEvent(new Event("resize"));
    return true;
  }

  function render(state: Readonly<AppState>): void {
    latest = state;
    const capabilities = app.getCapabilities(),
      busy = state.simulation.status === "busy" || options.busy?.() === true;
    const floorOn = capabilities.commands.includes("setFloor") && !busy,
      lightOn = capabilities.commands.includes("setLight") && !busy;
    for (const button of placeButtons) {
      const value = button.dataset.place as FloorKind,
        current = state.document.floor === value;
      button.setAttribute("aria-checked", String(current));
      button.classList.toggle("is-current", current);
      button.disabled = !floorOn || (hasBasin(value) && state.document.engine !== "hybrid");
    }
    const chosen = state.document.light.hour;
    realLabel.hidden = state.document.floor !== "town" || !state.document.objects.some((o) => o.villager);
    if (!realLabel.hidden) real.checked = villageStore().snapshot.realTime;
    for (const [i, button] of momentButtons.entries()) {
      const current = chosen !== undefined && Math.abs(chosen - DAY_MOMENTS[i]!.hour) < 0.01;
      button.setAttribute("aria-checked", String(current));
      button.classList.toggle("is-current", current);
      button.disabled = !lightOn;
    }
    rove(placeButtons);
    rove(momentButtons);
    if (!hour.isEditing()) hour.render({ value: chosen ?? STUDIO_HOUR, mixed: false, enabled: lightOn });
  }
  render(latest);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented && close(true)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", positionPanel);

  return {
    panel,
    open,
    close,
    isOpen,
    render,
    dispose() {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", positionPanel);
      isolate();
      void endGesture(true);
      hour.dispose();
      panel.remove();
    },
  };
}
