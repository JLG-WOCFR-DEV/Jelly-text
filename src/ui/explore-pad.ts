import type { ExploreControl } from "../explore.ts";
import { bindSceneIsolation, createButton, el } from "./controls.ts";

/** A short cue only for live touch play; unsupported vibration is a silent no-op. */
export function vibrateExplore(live: boolean): void {
  if (
    live &&
    typeof matchMedia === "function" &&
    matchMedia("(any-pointer: coarse)").matches &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    navigator.vibrate?.(12);
}

/** Hold controls: pointer capture, keyboard activation, and assistive click share the same admission. */
export function mountExplorePad(options: {
  onControl?: (action: ExploreControl, pressed: boolean) => void;
  onStick?: (x: number, y: number) => void;
  onLeave: () => void;
  onAction?: () => void;
}) {
  const element = el("section", "explore-pad");
  element.dataset.testid = "explore-pad";
  element.setAttribute("aria-label", "Commandes de la mascotte");
  element.hidden = element.inert = true;
  const head = el("div", "explore-pad-head");
  // A touch screen gets touch wording; keyboard shortcuts are noise on a phone.
  const coarse = typeof matchMedia === "function" && matchMedia("(any-pointer: coarse)").matches;
  const instructions = coarse
    ? "Pousse le stick pour marcher · au bord pour courir"
    : "ZQSD ou flèches · Maj courir · Espace sauter" +
      (document.documentElement.dataset.profile === "game" ? " · E agir · I poches" : " · Échap");
  const hint = el("p", "control-hint", instructions);
  hint.id = "explore-pad-hint";
  const leave = createButton("Terminer", options.onLeave);
  leave.dataset.testid = "explore-leave";
  head.append(hint, leave);
  const controls = el("div", "explore-pad-controls");
  const directions = el("div", "explore-directions");
  directions.setAttribute("role", "group");
  directions.setAttribute("aria-label", "Marcher");
  if (coarse) directions.classList.add("visually-hidden");
  const stick = el("div", "explore-stick");
  stick.dataset.testid = "explore-stick";
  stick.setAttribute("aria-hidden", "true");
  stick.hidden = !coarse;
  const thumb = el("span", "explore-stick-thumb");
  stick.append(thumb);
  controls.append(directions, stick);
  const actions = el("div", "explore-pad-actions");
  const actionButton = createButton("Action", () => options.onAction?.());
  actionButton.dataset.testid = "village-action";
  actionButton.hidden = true;
  actions.append(actionButton);
  controls.append(actions);
  const nodes = new Map<ExploreControl, HTMLButtonElement>();
  const owners = new Map<ExploreControl, Set<string>>();
  const captures = new Map<number, HTMLButtonElement>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const cleanups: (() => void)[] = [bindSceneIsolation(element)];
  let enabled = false;
  let disposed = false;
  const hold = (action: ExploreControl, owner: string, pressed: boolean) => {
    const held = owners.get(action)!;
    const was = held.size > 0;
    if (pressed) {
      if (!enabled || disposed) return;
      held.add(owner);
    } else held.delete(owner);
    const active = held.size > 0;
    nodes.get(action)!.setAttribute("aria-pressed", String(active));
    if (was !== active) options.onControl?.(action, active);
  };
  let stickPointer: number | null = null;
  const centreStick = () => {
    const id = stickPointer;
    stickPointer = null;
    thumb.style.transform = "translate(0px, 0px)";
    options.onStick?.(0, 0);
    try {
      if (id !== null && stick.hasPointerCapture?.(id)) stick.releasePointerCapture(id);
    } catch {
      /* already cancelled */
    }
  };
  const moveStick = (event: PointerEvent) => {
    if (event.pointerId !== stickPointer) return;
    event.preventDefault();
    const rect = stick.getBoundingClientRect(),
      radius = rect.width / 2;
    const x = (event.clientX - rect.left - radius) / radius,
      y = (event.clientY - rect.top - radius) / radius;
    const length = Math.max(1, Math.hypot(x, y));
    thumb.style.transform = `translate(${(x / length) * 34}px, ${(y / length) * 34}px)`;
    options.onStick?.(x / length, y / length);
  };
  const startStick = (event: PointerEvent) => {
    if (!enabled || !coarse || event.button !== 0 || stickPointer !== null) return;
    stickPointer = event.pointerId;
    try {
      stick.setPointerCapture?.(event.pointerId);
    } catch {
      /* window release fallback */
    }
    moveStick(event);
  };
  const endStick = (event: PointerEvent) => {
    if (event.pointerId === stickPointer) centreStick();
  };
  stick.addEventListener("pointerdown", startStick);
  stick.addEventListener("pointermove", moveStick);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    stick.addEventListener(type, endStick as EventListener);
  window.addEventListener("pointerup", endStick);
  window.addEventListener("pointercancel", endStick);
  cleanups.push(() => {
    stick.removeEventListener("pointerdown", startStick);
    stick.removeEventListener("pointermove", moveStick);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
      stick.removeEventListener(type, endStick as EventListener);
    window.removeEventListener("pointerup", endStick);
    window.removeEventListener("pointercancel", endStick);
  });
  const clear = () => {
    centreStick();
    for (const [action, held] of owners) for (const owner of [...held]) hold(action, owner, false);
    for (const [id, node] of captures) {
      try {
        if (node.hasPointerCapture?.(id)) node.releasePointerCapture(id);
      } catch {
        /* cancelled by browser */
      }
    }
    captures.clear();
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  };
  const names: Record<ExploreControl, string> = {
    forward: "Avancer",
    back: "Reculer",
    left: "Aller à gauche",
    right: "Aller à droite",
    jump: "Faire sauter la mascotte",
    run: "Maintenir pour courir",
  };
  for (const action of ["forward", "left", "back", "right", "run", "jump"] as const) {
    const auxiliary = action === "jump" || action === "run";
    const node = el("button", auxiliary ? `chrome-button explore-${action}` : "chrome-button explore-direction");
    if (coarse && action === "run") node.hidden = true;
    node.type = "button";
    node.dataset.testid = `explore-${action}`;
    node.dataset.direction = action;
    node.setAttribute("aria-label", names[action]);
    node.setAttribute("aria-pressed", "false");
    node.setAttribute("aria-describedby", hint.id);
    if (auxiliary) node.textContent = action === "jump" ? "Sauter" : "Courir";
    else {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      svg.innerHTML =
        '<path d="M12 19V5m-5 5 5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
      node.append(svg);
    }
    nodes.set(action, node);
    owners.set(action, new Set());
    const down = (event: PointerEvent) => {
      if (!enabled || node.disabled || event.button !== 0) return;
      event.preventDefault();
      captures.set(event.pointerId, node);
      try {
        node.setPointerCapture?.(event.pointerId);
      } catch {
        /* window pointerup remains a fallback */
      }
      hold(action, `pointer-${event.pointerId}`, true);
    };
    const up = (event: PointerEvent) => {
      hold(action, `pointer-${event.pointerId}`, false);
      if (captures.get(event.pointerId) === node) captures.delete(event.pointerId);
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) hold(action, `key-${event.key}`, true);
    };
    const keyUp = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      event.stopPropagation();
      hold(action, `key-${event.key}`, false);
    };
    const click = (event: MouseEvent) => {
      if (event.detail !== 0 || !enabled || node.disabled) return;
      // Screen-reader activation has no held pointer: one short, cancellable step.
      hold(action, "activation", true);
      const timer = setTimeout(() => {
        timers.delete(timer);
        hold(action, "activation", false);
      }, 240);
      timers.add(timer);
    };
    const blur = () => {
      for (const owner of [...owners.get(action)!]) if (owner.startsWith("key-")) hold(action, owner, false);
    };
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
    node.addEventListener("lostpointercapture", up);
    node.addEventListener("keydown", keyDown);
    node.addEventListener("keyup", keyUp);
    node.addEventListener("click", click);
    node.addEventListener("blur", blur);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    cleanups.push(() => {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("lostpointercapture", up);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", up);
      node.removeEventListener("keydown", keyDown);
      node.removeEventListener("keyup", keyUp);
      node.removeEventListener("click", click);
      node.removeEventListener("blur", blur);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    });
    if (auxiliary) actions.append(node);
    else directions.append(node);
  }
  element.append(
    head,
    controls,
    el(
      "p",
      "control-hint explore-climb-hint",
      "Contre un meuble : un saut. Contre un mur : on grimpe. Dans l’eau : nage vers le bord.",
    ),
  );
  const visibility = () => {
    if (document.hidden) clear();
  };
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", visibility);
  return {
    element,
    setAction(label: string | null) {
      actionButton.hidden = label === null;
      actionButton.textContent = label ?? "Action";
      actionButton.disabled = !enabled;
    },
    render(active: boolean, available: boolean) {
      if (disposed) return;
      const next = active && available && !!options.onControl;
      stick.setAttribute("data-disabled", String(!next));
      if (!next) clear();
      enabled = next;
      element.hidden = element.inert = !active;
      for (const node of nodes.values()) node.disabled = !enabled;
      hint.textContent = available ? instructions : "Commandes suspendues · reprends pour jouer.";
    },
    dispose() {
      clear();
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", visibility);
      element.remove();
    },
  };
}
