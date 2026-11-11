// The game's interface around the scene (plan 020, A5): a voice for assistive technology, a status line and the
// pad of the embodied mascot. Nothing of the Studio is built here: no toolbar, no panels, no help, no coach.
// The village's own banner and panels are mounted beside it by the village session.
import type { JellyApp } from "../app/index.ts";
import type { InteractionMode } from "../app/types.ts";
import { browserDraftStorage, watchDraft } from "../services/draft.ts";
import { mountAnnouncer } from "./announcer.ts";
import { el } from "./controls.ts";
import { mountExplorePad } from "./explore-pad.ts";
import type { RuntimeUi, RuntimeUiOptions } from "./runtime-ui.ts";

export function mountGameChrome(root: HTMLElement, app: JellyApp, options: RuntimeUiOptions = {}): RuntimeUi {
  let disposed = false, mode: InteractionMode = "move";
  const shell = el("div", "game-shell"); shell.dataset.testid = "game-shell";
  const announcer = mountAnnouncer();
  const status = el("p", "game-status"); status.dataset.testid = "game-status"; status.setAttribute("role", "status");
  // The game never leaves Incarner: the pad's way out does nothing, and the page hides it.
  const pad = mountExplorePad({ onAction: options.onVillageAction, onControl: options.onExploreControl, onStick: options.onStick, onLeave: () => {} });
  shell.append(announcer.element, status, pad.element); root.append(shell);

  let progress = "";
  const render = (): void => {
    if (disposed) return;
    const state = app.getState(), simulation = state.simulation;
    pad.render(mode === "explore" && state.presentation.panel === null, !simulation.paused && simulation.status !== "busy" && simulation.status !== "error");
    const text = simulation.status === "error" ? simulation.error ?? progress : progress;
    if (status.textContent !== text) status.textContent = text;
  };
  const unsubscribe = app.subscribe(render);

  // Installed furniture lives in the draft shared with the Studio (plan 019, phase 0): the game keeps it written.
  const draft = watchDraft(app, { storage: browserDraftStorage() });
  const flush = (): void => draft.flush();
  const onVisibility = (): void => { if (document.hidden) draft.flush(); };
  window.addEventListener("pagehide", flush); document.addEventListener("visibilitychange", onVisibility);
  render();

  return {
    dispose() {
      if (disposed) return;
      disposed = true; unsubscribe();
      window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", onVisibility);
      draft.dispose(); pad.dispose(); announcer.dispose(); shell.remove();
    },
    announce(text) { if (!disposed) announcer.say(text); },
    setVillageAction(label) { pad.setAction(label); },
    setProgress(text) { progress = text; render(); },
    setToolMode(next) { mode = next; render(); },
    // The Studio's panels, colour menu, coach and challenges have no place in the game.
    setDiagnostics() {},
    closeHelp: () => false,
    closeDecor: () => false,
    setMascotFaces() {},
    openColorMenu() {},
    closeColorMenu() {},
    completeChallenge: () => false,
    cue() {},
  };
}
