import {
  parseText,
  type AppCommand,
  type AppState,
  type CommandResult,
  type JellyApp,
  type InteractionMode,
} from "../app/index.ts";
import { bindSceneIsolation, createButton, createIconButton, el, labeled, select, setControlName } from "./controls.ts";
import { DEFAULT_MASCOT_SHAPE, MASCOT_SHAPES, type MascotShape } from "../sdf/mascot-shapes.ts";
import { sceneTextSignal } from "./scene-text-signal.ts";
import type { SceneTextSignal } from "../services/scene-reading.ts";
import { mascotPortrait, paintMascotPortrait } from "./mascot-portrait.ts";
import { floorWithBasin, hasBasin, hasSalon } from "../app/floor.ts";
import { mountMenu } from "./menu.ts";
import { mountDecorPopover } from "./decor-popover.ts";
import { formatHour } from "../graphics/daylight.ts";

export type ToolbarOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  onModeChange?: (mode: InteractionMode) => void;
  onBounce?: () => void;
  onExploreReturn?: () => void;
  onAddOpen?: () => void;
  onSceneTextInput?: (signal: SceneTextSignal) => void;
  announce?: (text: string) => void;
};
export type ToolbarHandle = {
  element: HTMLElement;
  capture: HTMLInputElement;
  settings: HTMLButtonElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  setMode(mode: InteractionMode): void;
  focusCapture(): void;
  closeAdd(): boolean;
  closeDecor(): boolean;
  decorPanel: HTMLElement;
  isDecorOpen(): boolean;
  openDecor(): void;
  setDraftStatus(status: "saved" | "pending" | "unavailable"): void;
};

export function mountToolbar(app: JellyApp, options: ToolbarOptions): ToolbarHandle {
  const { run, onError } = options;
  const element = el("div", "toolbar shell-toolbar");
  element.setAttribute("role", "toolbar");
  element.setAttribute("aria-label", "Jelly Text");
  element.dataset.testid = "chrome-toolbar";
  const isolate = bindSceneIsolation(element);
  let mode: InteractionMode = "move";
  let disposed = false;
  let submitting = false;
  let composing = false;
  let latest = app.getState();
  const group = (label: string) => {
    const node = el("div", "toolbar-group");
    node.setAttribute("role", "group");
    node.setAttribute("aria-label", label);
    return node;
  };
  const history = group("Historique");
  const undo = createIconButton("Annuler", "undo", () => run({ type: "undo" }), onError);
  const redo = createIconButton("Rétablir", "redo", () => run({ type: "redo" }), onError);
  undo.dataset.testid = "undo";
  redo.dataset.testid = "redo";
  history.append(undo, redo);
  // Two ways to play, nothing to configure: touch the jelly, or become the mascot.
  const tools = group("Jouer");
  const chooseMode = (next: InteractionMode) => {
    mode = next;
    options.onModeChange?.(next);
    render(latest);
  };
  const move = createIconButton(
    "Toucher la gelée · glisse pour lancer, appui long pour déplacer",
    "hand",
    () => chooseMode("move"),
    onError,
  );
  const bounce = createIconButton("Faire rebondir · Espace", "bounce", () => options.onBounce?.(), onError);
  const explore = createIconButton(
    "Incarner une mascotte · flèches ou ZQSD",
    "mascot",
    () => chooseMode(mode === "explore" ? "move" : "explore"),
    onError,
  );
  const home = createIconButton("Revenir au départ", "home", () => options.onExploreReturn?.(), onError);
  move.dataset.testid = "tool-move";
  bounce.dataset.testid = "tool-bounce";
  explore.dataset.testid = "tool-explore";
  home.dataset.testid = "tool-explore-return";
  // Where and when: the decor and the time of day, one tap away from playing.
  const decorPanel = mountDecorPopover(app, {
    run,
    onError,
    announce: options.announce,
    busy: () => options.extraBusy?.() === true,
    onOpen: () => {
      closeAdd(false);
      more.close(false);
      options.onAddOpen?.();
      void run({ type: "openPanel", panel: null });
    },
  });
  const decor = createIconButton(
    "Décor et heure de la journée",
    "decor",
    () => {
      if (decorPanel.isOpen(decor)) decorPanel.close(true);
      else decorPanel.open(decor);
    },
    onError,
  );
  decor.dataset.testid = "tool-decor";
  decor.setAttribute("aria-controls", "jelly-decor");
  decor.setAttribute("aria-expanded", "false");
  const time = createIconButton(
    "Changer l’heure",
    "clock",
    () => {
      if (decorPanel.isOpen(time)) decorPanel.close(true);
      else decorPanel.open(time, "hour");
    },
    onError,
  );
  time.dataset.testid = "tool-hour";
  time.setAttribute("aria-controls", "jelly-decor");
  time.setAttribute("aria-expanded", "false");
  tools.append(move, explore, decor, time, bounce, home);
  const view = group("Vue et lecture");
  const frame = createIconButton("Tout cadrer", "frame", () => run({ type: "frameAll" }), onError);
  const pause = createIconButton(
    "Pause",
    "pause",
    () => run({ type: "setPaused", paused: !app.getState().simulation.paused }),
    onError,
  );
  frame.dataset.testid = "frame-all";
  pause.dataset.testid = "pause";
  view.append(frame, pause);
  const utility = group("Aide et réglages");
  const settings = createIconButton(
    "Réglages",
    "settings",
    () => {
      closeAdd(false);
      return run({ type: "openPanel", panel: app.getState().presentation.panel ? null : "material" });
    },
    onError,
  );
  settings.dataset.testid = "settings";
  utility.classList.add("toolbar-utility");
  utility.append(settings);
  // On a phone the rail keeps undo, the two play modes and pause; the rest moves into one menu.
  // Each entry clicks the original control, so both paths share one action and one availability.
  const moreGroup = group("Plus d’actions");
  moreGroup.classList.add("toolbar-more-group");
  const more = mountMenu({
    label: "",
    align: "end",
    onError,
    items: () => [
      // The narrowest phones also hand Rétablir to the menu (see the 360 px rule in style.css).
      ...(window.innerWidth <= 360
        ? [{ id: "redo", label: "Rétablir", disabled: redo.disabled, onSelect: () => redo.click() }]
        : []),
      {
        id: "bounce",
        label: "Rebondir",
        hint: typeof matchMedia === "function" && matchMedia("(any-pointer: coarse)").matches ? undefined : "Espace",
        disabled: bounce.disabled,
        onSelect: () => bounce.click(),
      },
      { id: "decor", label: "Décor et heure", onSelect: () => decorPanel.open(more.trigger) },
      {
        id: "hour",
        label: "Changer l’heure",
        disabled: time.disabled,
        onSelect: () => decorPanel.open(more.trigger, "hour"),
      },
      { id: "frame", label: "Tout cadrer", disabled: frame.disabled, onSelect: () => frame.click() },
      ...(mode === "explore"
        ? [{ id: "home", label: "Revenir au départ", disabled: home.disabled, onSelect: () => home.click() }]
        : []),
      {
        id: "help",
        label: "Aide",
        onSelect: () => element.querySelector<HTMLButtonElement>('[data-testid="open-help"]')?.click(),
      },
      { id: "settings", label: "Réglages", disabled: settings.disabled, onSelect: () => settings.click() },
    ],
  });
  more.trigger.className = "chrome-button chrome-icon-button toolbar-more";
  more.trigger.textContent = "";
  more.trigger.dataset.icon = "more";
  more.trigger.dataset.testid = "tool-more";
  more.trigger.append(el("span", "visually-hidden", "Plus d’actions"));
  setControlName(more.trigger, "Plus d’actions");
  more.popup.setAttribute("aria-label", "Plus d’actions");
  moreGroup.append(more.trigger);
  more.trigger.addEventListener("click", () => closeAdd(false));
  const onWide = () => {
    if (window.innerWidth > 800) more.close(false);
  };
  window.addEventListener("resize", onWide);

  const brand = el("div", "studio-brand");
  const compositionName = createButton(
    "",
    () => {
      closeAdd(false);
      return run({ type: "openPanel", panel: "studio" });
    },
    onError,
  );
  compositionName.classList.add("studio-document");
  compositionName.dataset.testid = "open-studio";
  compositionName.setAttribute("aria-controls", "jelly-settings");
  const draftStatus = el("span", "studio-draft", "Brouillon local");
  draftStatus.dataset.testid = "draft-status";
  draftStatus.setAttribute("role", "status");
  draftStatus.title =
    "La composition est sauvegardée automatiquement après une modification. Elle sera reprise dans ce navigateur. Les mouvements instantanés ne sont pas conservés.";
  const metadata = el("div", "studio-meta");
  metadata.append(compositionName, draftStatus);
  brand.append(el("strong", "studio-wordmark", "Jelly Text"), metadata);
  const rail = el("div", "studio-tool-rail");
  rail.append(history, tools, view, utility, moreGroup);
  for (const [control, text] of [
    [move, "Toucher"],
    [explore, "Incarner"],
    [decor, "Décor"],
  ] as const) {
    control.classList.add("tool-labeled");
    const label = el("span", "tool-label", text);
    label.setAttribute("aria-hidden", "true");
    control.append(label);
  }
  const exportAction = createButton(
    "Exporter",
    () => {
      closeAdd(false);
      return run({ type: "openPanel", panel: "export" });
    },
    onError,
  );
  exportAction.dataset.testid = "open-export";
  exportAction.classList.add("studio-export");
  exportAction.setAttribute("aria-controls", "jelly-settings");

  const add = createButton("Ajouter", () => setAddOpen(Boolean(panel.hidden)), onError);
  add.classList.add("add-trigger");
  add.dataset.testid = "open-add";
  add.setAttribute("aria-controls", "jelly-add");
  add.setAttribute("aria-expanded", "false");
  const panel = el("section", "add-popover");
  panel.id = "jelly-add";
  panel.dataset.testid = "add-panel";
  panel.setAttribute("aria-label", "Ajouter à la scène");
  panel.hidden = panel.inert = true;
  const head = el("div", "add-head");
  const close = createIconButton(
    "Fermer l’ajout",
    "close",
    () => {
      closeAdd(true);
    },
    onError,
  );
  head.append(el("h2", undefined, "Ajouter à la scène"), close);
  const form = el("form", "add-text-form");
  const capture = el("input", "add-text-input");
  capture.type = "text";
  capture.autofocus = false;
  capture.autocomplete = "off";
  capture.spellcheck = false;
  capture.maxLength = 120;
  capture.placeholder = "Un mot, une initiale…";
  capture.dataset.testid = "type-capture";
  capture.setAttribute("aria-label", "Texte à ajouter");
  const submit = el("button", "chrome-button add-text-submit", "Ajouter le texte");
  submit.type = "submit";
  submit.dataset.testid = "add-text";
  const textHint = el("p", "control-hint");
  textHint.id = "jelly-add-text-hint";
  textHint.dataset.testid = "add-text-hint";
  textHint.setAttribute("role", "status");
  capture.setAttribute("aria-describedby", textHint.id);
  form.append(labeled("Texte", capture), textHint, submit);
  const insert = async (command: AppCommand) => {
    if (submitting) return;
    submitting = true;
    render(latest);
    try {
      const result = await run(command);
      if (disposed) return;
      if (result.ok) {
        if (command.type === "addText") capture.value = "";
        closeAdd(true);
        if (command.type === "addBlob" && command.mascot) {
          const ids = (result.data as { ids?: string[] } | undefined)?.ids;
          if (ids?.length) await run({ type: "select", ids });
          await run({ type: "openPanel", panel: "mascot" });
        }
      } else capture.setAttribute("aria-invalid", "true");
    } catch (error) {
      onError?.(error);
    } finally {
      submitting = false;
      if (!disposed) render(latest);
    }
  };
  const onSubmit = (event: Event) => {
    event.preventDefault();
    if (!submit.disabled && !composing) void insert({ type: "addText", text: capture.value });
  };
  form.addEventListener("submit", onSubmit);
  const signalText = () => {
    if (!composing && !capture.disabled && !submitting) options.onSceneTextInput?.(sceneTextSignal(capture));
  };
  const endAttention = () => options.onSceneTextInput?.(null);
  const onInput = (event: Event) => {
    capture.removeAttribute("aria-invalid");
    render(latest);
    if (!(event as InputEvent).isComposing) signalText();
  };
  capture.addEventListener("input", onInput);
  const onCompositionStart = () => {
    composing = true;
    endAttention();
    render(latest);
  };
  const onCompositionEnd = () => {
    composing = false;
    render(latest);
    signalText();
  };
  capture.addEventListener("compositionstart", onCompositionStart);
  capture.addEventListener("compositionend", onCompositionEnd);
  capture.addEventListener("blur", endAttention);
  capture.addEventListener("focus", signalText);
  capture.addEventListener("keyup", signalText);
  capture.addEventListener("click", signalText);
  const objects = el("div", "add-objects");
  const mascotShape = select(MASCOT_SHAPES.map((shape) => ({ value: shape.id, label: shape.label })));
  mascotShape.value = DEFAULT_MASCOT_SHAPE;
  mascotShape.dataset.testid = "add-mascot-shape";
  const blob = createButton("Goutte", () => insert({ type: "addBlob" }), onError);
  const mascot = createButton(
    "Mascotte",
    () => insert({ type: "addBlob", mascot: true, mascotShape: mascotShape.value as MascotShape }),
    onError,
  );
  const block = createButton("Bloc", () => insert({ type: "addBlob", prop: "block" }), onError);
  const ramp = createButton("Rampe", () => insert({ type: "addBlob", prop: "ramp" }), onError);
  const post = createButton("Poteau", () => insert({ type: "addBlob", prop: "post" }), onError);
  blob.dataset.testid = "add-blob";
  mascot.dataset.testid = "add-mascot";
  block.dataset.testid = "add-block";
  ramp.dataset.testid = "add-ramp";
  post.dataset.testid = "add-post";
  post.classList.add("object-choice");
  blob.classList.add("object-choice");
  mascot.classList.add("object-choice");
  block.classList.add("object-choice");
  ramp.classList.add("object-choice");
  const blobIcon = el("span", "object-preview preview-drop");
  blobIcon.setAttribute("aria-hidden", "true");
  const mascotIcon = el("span", "object-preview preview-mascot");
  mascotIcon.setAttribute("aria-hidden", "true");
  blobIcon.append(mascotPortrait("drop", "blueberry", false));
  const mascotDrawing = mascotPortrait(DEFAULT_MASCOT_SHAPE);
  mascotIcon.append(mascotDrawing);
  const onMascotShape = () => paintMascotPortrait(mascotDrawing, mascotShape.value as MascotShape);
  mascotShape.addEventListener("change", onMascotShape);
  const blockIcon = el("span", "object-preview preview-block");
  blockIcon.setAttribute("aria-hidden", "true");
  const rampIcon = el("span", "object-preview preview-ramp");
  rampIcon.setAttribute("aria-hidden", "true");
  const postIcon = el("span", "object-preview preview-post");
  postIcon.setAttribute("aria-hidden", "true");
  post.append(postIcon);
  blob.append(blobIcon);
  mascot.append(mascotIcon);
  block.append(blockIcon);
  ramp.append(rampIcon);
  objects.append(blob, mascot);
  const props = el("div", "add-objects");
  props.append(block, ramp, post);
  const basin = createButton(
    "Bassin d’eau",
    () => insert({ type: "setFloor", floor: floorWithBasin(latest.document.floor) }),
    onError,
  );
  basin.dataset.testid = "add-basin";
  const basinHint = el("p", "control-hint", "Un bassin pour faire flotter les personnages de la scène.");
  panel.append(
    head,
    form,
    el("p", "add-section-label", "Objets en gelée"),
    labeled("Forme du personnage", mascotShape),
    objects,
    el("p", "add-section-label", "Obstacles"),
    props,
    el("p", "add-section-label", "Décor"),
    basin,
    basinHint,
  );
  element.append(brand, rail, add, exportAction, panel, decorPanel.panel);

  function setAddOpen(open: boolean): void {
    if (!open) endAttention();
    panel.hidden = panel.inert = !open;
    add.setAttribute("aria-expanded", String(open));
    if (open) {
      more.close(false);
      decorPanel.close(false);
      options.onAddOpen?.();
      void run({ type: "openPanel", panel: null });
      capture.focus({ preventScroll: true });
    }
    window.dispatchEvent(new Event("resize"));
  }
  function closeAdd(focus = false): boolean {
    if (panel.hidden) return false;
    setAddOpen(false);
    if (focus) add.focus({ preventScroll: true });
    return true;
  }
  const outside = (event: PointerEvent) => {
    if (event.target instanceof Node && !element.contains(event.target) && !decorPanel.panel.contains(event.target)) {
      closeAdd(false);
      if (decorPanel.close(true)) event.preventDefault();
    }
  };
  document.addEventListener("pointerdown", outside);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && (closeAdd(true) || decorPanel.close(true))) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  element.addEventListener("keydown", onKey);
  function render(state: Readonly<AppState>): void {
    latest = state;
    decorPanel.render(state);
    const capabilities = app.getCapabilities();
    const busy = state.simulation.status === "busy" || options.extraBusy?.() === true || submitting;
    compositionName.textContent = state.document.name || "Sans titre";
    compositionName.title = `Ouvrir le Studio · ${compositionName.textContent}`;
    compositionName.setAttribute("aria-label", `Ouvrir le Studio · ${compositionName.textContent}`);
    compositionName.setAttribute("aria-expanded", String(state.presentation.panel === "studio"));
    exportAction.setAttribute("aria-expanded", String(state.presentation.panel === "export"));
    undo.disabled = busy || !state.history.canUndo;
    redo.disabled = busy || !state.history.canRedo;
    undo.title = state.history.undoLabel ? `Annuler : ${state.history.undoLabel}` : "Rien à annuler";
    redo.title = state.history.redoLabel ? `Rétablir : ${state.history.redoLabel}` : "Rien à rétablir";
    frame.disabled = busy || !capabilities.commands.includes("frameAll");
    move.disabled = busy;
    bounce.disabled = busy || !capabilities.commands.includes("moveObjects") || mode === "explore";
    explore.disabled = busy || !capabilities.commands.includes("moveObjects");
    home.disabled = busy || mode !== "explore";
    time.disabled = busy || !capabilities.commands.includes("setLight");
    setControlName(time, `Changer l’heure · ${formatHour(state.document.light.hour ?? 15)}`);
    home.hidden = mode !== "explore";
    // The legacy stretch-only mode still lives behind the API; it reads as touching.
    move.setAttribute("aria-pressed", String(mode !== "explore"));
    explore.setAttribute("aria-pressed", String(mode === "explore"));
    bounce.setAttribute("aria-pressed", "false");
    element.dataset.tool = mode;
    const playback = state.presentation.operation === "playRecording";
    pause.disabled = (busy && !playback) || !capabilities.commands.includes("setPaused");
    const name = playback
      ? state.simulation.paused
        ? "Reprendre la lecture"
        : "Pause lecture"
      : state.simulation.status === "error"
        ? "Réessayer"
        : state.simulation.paused
          ? "Reprendre"
          : "Pause";
    setControlName(pause, name);
    pause.dataset.icon = state.simulation.paused ? "play" : "pause";
    pause.setAttribute("aria-pressed", String(state.simulation.paused));
    capture.disabled = busy || !capabilities.commands.includes("addText");
    let invalid = false;
    try {
      const parsed = parseText(capture.value);
      const letters = [...parsed.text].filter((char) => char !== " ").length;
      const remaining = Math.max(0, capabilities.maxObjects - state.document.objects.length);
      invalid = parsed.unsupported.length > 0 || letters > remaining;
      textHint.textContent = composing
        ? "Saisie en cours…"
        : parsed.unsupported.length
          ? `Caractères non pris en charge : ${parsed.unsupported.join(" ")}. Utilise des lettres A–Z ou des chiffres.`
          : letters > remaining
            ? `Place disponible : ${remaining} objet${remaining > 1 ? "s" : ""}. Raccourcis le texte ou supprime des objets.`
            : letters
              ? `${parsed.text} · ${letters} lettre${letters > 1 ? "s" : ""}`
              : "Lettres A–Z et chiffres. Les accents sont convertis en capitales.";
    } catch (error) {
      invalid = true;
      textHint.textContent = error instanceof Error ? error.message : "Texte invalide.";
    }
    capture.setAttribute("aria-invalid", String(invalid));
    submit.disabled = capture.disabled || !capture.value.trim() || invalid || composing;
    blob.disabled = busy || mode === "explore" || !capabilities.commands.includes("addBlob");
    mascotShape.disabled = busy || mode === "explore" || !capabilities.commands.includes("addBlob");
    mascot.disabled = blob.disabled;
    block.disabled = blob.disabled;
    ramp.disabled = blob.disabled;
    post.disabled = blob.disabled;
    // In the living room the basin settles in front of the sofa; once installed, the action is spent.
    basinHint.textContent = hasBasin(state.document.floor)
      ? "Le bassin est déjà installé."
      : hasSalon(state.document.floor)
        ? "Un bassin au milieu du salon, juste devant le canapé : on peut y plonger depuis l’assise."
        : "Un bassin pour faire flotter les personnages de la scène.";
    basin.disabled =
      hasBasin(state.document.floor) ||
      busy ||
      submitting ||
      mode === "explore" ||
      state.document.engine !== "hybrid" ||
      !capabilities.commands.includes("setFloor");
    add.disabled = busy || mode === "explore" || (blob.disabled && capture.disabled);
    settings.setAttribute("aria-expanded", String(state.presentation.panel !== null));
  }
  render(latest);
  return {
    element,
    capture,
    settings,
    render,
    closeAdd,
    decorPanel: decorPanel.panel,
    isDecorOpen: decorPanel.isOpen,
    closeDecor: () => decorPanel.close(true),
    openDecor: () => decorPanel.open(window.innerWidth <= 800 ? more.trigger : decor),
    setDraftStatus(status) {
      draftStatus.dataset.status = status;
      draftStatus.textContent =
        status === "saved" ? "Sauvegardé ici" : status === "pending" ? "Sauvegarde…" : "Sauvegarde indisponible";
      draftStatus.title =
        status === "unavailable"
          ? "La sauvegarde automatique a échoué. Exporte la composition en fichier depuis Export pour la conserver."
          : "La composition est sauvegardée automatiquement après une modification. Elle sera reprise dans ce navigateur. Les mouvements instantanés ne sont pas conservés.";
    },
    setMode(next: InteractionMode) {
      mode = next;
      more.close(false);
      render(latest);
    },
    focusCapture() {
      if (!add.disabled) setAddOpen(true);
    },
    dispose() {
      disposed = true;
      endAttention();
      isolate();
      more.dispose();
      decorPanel.dispose();
      window.removeEventListener("resize", onWide);
      mascotShape.removeEventListener("change", onMascotShape);
      form.removeEventListener("submit", onSubmit);
      capture.removeEventListener("input", onInput);
      capture.removeEventListener("compositionstart", onCompositionStart);
      capture.removeEventListener("compositionend", onCompositionEnd);
      capture.removeEventListener("blur", endAttention);
      capture.removeEventListener("focus", signalText);
      capture.removeEventListener("keyup", signalText);
      capture.removeEventListener("click", signalText);
      element.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", outside);
    },
  };
}
