import {
  RECIPES,
  type AppCommand,
  type AppState,
  type CommandResult,
  type InteractionMode,
  type JellyApp,
} from "../app/index.ts";
import { exploreMascotId } from "../explore-session.ts";
import { expressionBoard, type FaceSituation } from "../graphics/expression.ts";
import { FACE_LABELS, mountExpressionBoard } from "./expression-board.ts";
import { paintMascotPortrait } from "./mascot-portrait.ts";
import { createButton, el, labeled, section, select } from "./controls.ts";
import { DEFAULT_MASCOT_SHAPE, MASCOT_SHAPES, mascotShapeLabel, type MascotShape } from "../sdf/mascot-shapes.ts";
import { onSoundChange, setSoundEnabled, soundEnabled } from "../jelly-sound.ts";
import { companionEnabled, onCompanionPreferenceChange, setCompanionEnabled } from "../services/companion-memory.ts";

export function mountMascotPanel(
  app: JellyApp,
  options: {
    run(command: AppCommand): Promise<CommandResult>;
    onModeChange?: (mode: InteractionMode) => void;
    onBounce?: () => void;
    onError?: (error: unknown) => void;
    extraBusy?: () => boolean;
  },
) {
  const element = el("div", "panel-content mascot-panel");
  element.dataset.testid = "mascot-panel";
  const play = section(
    "Jouer avec la mascotte",
    "Un petit personnage en gelée qui suit ton regard et réagit à tes gestes.",
  );
  const choose = el("select");
  choose.dataset.testid = "mascot-target";
  const shape = select(MASCOT_SHAPES.map((value) => ({ value: value.id, label: value.label })));
  shape.dataset.testid = "mascot-shape";
  let addShape: MascotShape = DEFAULT_MASCOT_SHAPE;
  const preview = el("div", "mascot-reaction");
  const mark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  mark.setAttribute("viewBox", "0 0 64 72");
  mark.setAttribute("aria-hidden", "true");
  const reaction = el("p", "control-hint");
  reaction.dataset.testid = "mascot-reaction";
  reaction.setAttribute("role", "status");
  preview.append(mark, reaction);
  const hint = el("p", "control-hint");
  hint.dataset.testid = "mascot-play-hint";
  const actions = el("div", "mascot-actions");
  let mode: InteractionMode = "move";
  let pending = false;
  let disposed = false;
  let signature = "";
  let reactionSignature = "";
  let faceSignature = "";
  let latest = app.getState();
  let faces: readonly { id: string; situation: FaceSituation }[] = [];
  const poses = expressionBoard();
  const allowed = () => {
    const state = app.getState();
    return (
      !disposed &&
      !pending &&
      state.document.engine === "hybrid" &&
      state.simulation.status !== "busy" &&
      !state.presentation.transaction &&
      !options.extraBusy?.()
    );
  };
  const target = (state: Readonly<AppState> = app.getState()) =>
    exploreMascotId(state.document.objects, state.presentation.selection);
  const act = async (action: "bounce" | "deform" | "explore") => {
    if (action === "explore" && mode === "explore") {
      options.onModeChange?.("move");
      return;
    }
    if (!allowed() || mode === "explore") return;
    const id = target();
    if (!id) return;
    pending = true;
    render(app.getState());
    try {
      const selected = await options.run({ type: "select", ids: [id] });
      if (!selected.ok || disposed) return;
      if (action === "bounce") options.onBounce?.();
      else {
        options.onModeChange?.(action);
        await options.run({ type: "openPanel", panel: null });
      }
    } finally {
      pending = false;
      if (!disposed) render(app.getState());
    }
  };
  const bounce = createButton("Faire rebondir", () => act("bounce"), options.onError);
  const explore = createButton("Incarner", () => act("explore"), options.onError);
  bounce.dataset.testid = "mascot-bounce";
  explore.dataset.testid = "mascot-explore";
  actions.append(explore, bounce);
  const add = createButton(
    "Ajouter une mascotte",
    async () => {
      if (!allowed() || mode === "explore") return;
      pending = true;
      render(app.getState());
      try {
        const result = await options.run({ type: "addBlob", mascot: true, mascotShape: addShape });
        const ids = result.ok ? (result.data as { ids?: string[] } | undefined)?.ids : undefined;
        if (ids?.length && !disposed) await options.run({ type: "select", ids });
      } finally {
        pending = false;
        if (!disposed) render(app.getState());
      }
    },
    options.onError,
  );
  add.dataset.testid = "mascot-add";
  const onChoose = () => {
    if (!allowed() || mode === "explore") return;
    if (!app.getState().document.objects.some((object) => object.mascot && object.id === choose.value)) return;
    void options.run({ type: "select", ids: [choose.value] }).catch((error) => options.onError?.(error));
  };
  choose.addEventListener("change", onChoose);
  const onShape = async () => {
    if (!allowed() || mode === "explore") return;
    const value = shape.value as MascotShape;
    addShape = value;
    const id = target();
    if (!id) return;
    pending = true;
    try {
      render(app.getState());
      const selected = await options.run({ type: "select", ids: [id] });
      if (selected.ok && !disposed) await options.run({ type: "setMascotShape", shape: value });
    } catch (error) {
      options.onError?.(error);
    } finally {
      pending = false;
      if (!disposed) render(app.getState());
    }
  };
  shape.addEventListener("change", onShape);
  // Per-viewer preference: the toggle names its state, aria-pressed carries it.
  const sound = createButton("Sons de gelée", () => setSoundEnabled(!soundEnabled()), options.onError);
  sound.dataset.testid = "mascot-sound";
  sound.classList.add("mascot-sound");
  const paintSound = (on: boolean) => {
    sound.setAttribute("aria-pressed", String(on));
    sound.textContent = on ? "Sons de gelée : activés" : "Sons de gelée : coupés";
  };
  paintSound(soundEnabled());
  const stopSound = onSoundChange(paintSound);
  const welcome = createButton("", () => setCompanionEnabled("welcome", !companionEnabled("welcome")), options.onError);
  welcome.dataset.testid = "mascot-welcome";
  welcome.classList.add("mascot-sound");
  const paintWelcome = () => {
    const on = companionEnabled("welcome");
    welcome.setAttribute("aria-pressed", String(on));
    welcome.textContent = on ? "Accueil au retour : activé" : "Accueil au retour : coupé";
  };
  paintWelcome();
  const stopWelcome = onCompanionPreferenceChange(paintWelcome);
  const reading = createButton("", () => setCompanionEnabled("reading", !companionEnabled("reading")), options.onError);
  reading.dataset.testid = "mascot-reading";
  reading.classList.add("mascot-sound");
  const paintReading = () => {
    const on = companionEnabled("reading");
    reading.setAttribute("aria-pressed", String(on));
    reading.textContent = on ? "Réactions au texte : activées" : "Réactions au texte : coupées";
  };
  paintReading();
  const stopReading = onCompanionPreferenceChange(paintReading);
  const coach = createButton("", () => setCompanionEnabled("coach", !companionEnabled("coach")), options.onError);
  coach.dataset.testid = "mascot-coach";
  coach.classList.add("mascot-sound");
  const paintCoach = () => {
    const on = companionEnabled("coach");
    coach.setAttribute("aria-pressed", String(on));
    coach.textContent = on ? "Indices : activés" : "Indices : coupés";
  };
  paintCoach();
  const stopCoach = onCompanionPreferenceChange(paintCoach);
  const expressions = el("details", "engine-advanced");
  const board = mountExpressionBoard();
  expressions.append(el("summary", undefined, "Ses expressions"), board.element);
  play.append(
    labeled("Mascotte à jouer", choose),
    labeled("Forme du personnage", shape),
    preview,
    actions,
    hint,
    add,
    sound,
    welcome,
    el("p", "control-hint", "Son humeur et ta dernière visite restent dans ce navigateur."),
    reading,
    el("p", "control-hint", "Dans le texte de scène : bonjour, dodo, miam… ou le nom de sa forme."),
    coach,
  );
  element.append(play, expressions);
  function renderReaction(state: Readonly<AppState>) {
    const id = target(state);
    const object = state.document.objects.find((object) => object.id === id);
    const situation = faces.find((face) => face.id === id)?.situation;
    const next = `${id}:${situation}:${state.simulation.paused}:${state.document.engine}:${object?.flavor}:${object?.mascotShape}`;
    if (next === reactionSignature) return;
    reactionSignature = next;
    preview.hidden = !id || state.document.engine !== "hybrid";
    paintMascotPortrait(mark, object?.mascotShape, object?.flavor, poses[situation ?? "rest"]);
    board.setCharacter(object?.mascotShape ?? "drop", object?.flavor ?? "blueberry");
    reaction.textContent = situation
      ? `${FACE_LABELS[situation]}${state.simulation.paused ? " · en pause" : ""}`
      : "Prête à jouer";
  }
  function render(state: Readonly<AppState>) {
    if (disposed) return;
    latest = state;
    const mascots = state.document.objects.filter((object) => object.mascot);
    const next = mascots.map((object) => `${object.id}:${object.recipeId}:${object.mascotShape}`).join("|");
    if (next !== signature) {
      signature = next;
      choose.replaceChildren();
      mascots.forEach((object, index) => {
        const recipe = RECIPES.find((recipe) => recipe.id === object.recipeId)?.label ?? "Sur mesure";
        const name =
          object.mascotShape && object.mascotShape !== "drop" ? mascotShapeLabel(object.mascotShape) : "Mascotte";
        const option = el("option", undefined, `${name} ${index + 1} · ${recipe}`);
        option.value = object.id;
        choose.append(option);
      });
    }
    choose.value = target(state) ?? "";
    const selected = mascots.find((object) => object.id === target(state));
    shape.value = selected?.mascotShape ?? (selected ? "drop" : addShape);
    addShape = shape.value as MascotShape;
    const available = allowed() && mode !== "explore";
    choose.disabled = !available || !mascots.length;
    shape.disabled = !available || (mascots.length > 0 && !app.getCapabilities().commands.includes("setMascotShape"));
    bounce.disabled = !available || !mascots.length || !options.onBounce;
    explore.disabled =
      mode === "explore"
        ? state.simulation.status === "busy" || !!options.extraBusy?.()
        : !available || !mascots.length || !options.onModeChange;
    explore.textContent = mode === "explore" ? "Quitter la mascotte" : "Incarner";
    add.disabled =
      !available ||
      !app.getCapabilities().commands.includes("addBlob") ||
      state.document.objects.length >= app.getCapabilities().maxObjects;
    hint.textContent =
      state.document.engine !== "hybrid"
        ? "Reviens au moteur standard dans Décor pour jouer avec une mascotte."
        : !mascots.length
          ? "Ajoute ta première mascotte pour commencer."
          : mode === "explore"
            ? "ZQSD ou flèches pour marcher, Maj pour courir, Espace pour sauter. Avance contre un meuble pour sauter dessus. Échap pour quitter."
            : "Flèches ou ZQSD pour la faire marcher tout de suite. Glisse sur son corps pour l’attraper et la lancer.";
    renderReaction(state);
  }
  return {
    element,
    render,
    setMode(next: InteractionMode) {
      mode = next;
      render(app.getState());
    },
    setFaces(next: readonly { id: string; situation: FaceSituation }[]) {
      const signature = next.map((face) => `${face.id}:${face.situation}`).join("|");
      if (signature === faceSignature || disposed) return;
      faceSignature = signature;
      faces = next;
      renderReaction(latest);
    },
    dispose() {
      disposed = true;
      stopSound();
      stopWelcome();
      stopReading();
      stopCoach();
      choose.removeEventListener("change", onChoose);
      shape.removeEventListener("change", onShape);
      board.dispose();
      element.remove();
    },
  };
}
