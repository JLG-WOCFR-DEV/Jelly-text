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
  let disposed = false,
    mode: InteractionMode = "move";
  const shell = el("div", "game-shell");
  shell.dataset.testid = "game-shell";
  const announcer = mountAnnouncer();
  const status = el("p", "game-status");
  status.dataset.testid = "game-status";
  status.setAttribute("role", "status");
  // The game never leaves Incarner: the pad's way out does nothing, and the page hides it.
  const pad = mountExplorePad({
    onAction: options.onVillageAction,
    onControl: options.onExploreControl,
    onStick: options.onStick,
    onLeave: () => {},
  });
  shell.append(announcer.element, status, pad.element);
  root.append(shell);

  let progress = "";
  const render = (): void => {
    if (disposed) return;
    const state = app.getState(),
      simulation = state.simulation;
    pad.render(
      mode === "explore" && state.presentation.panel === null,
      !simulation.paused && simulation.status !== "busy" && simulation.status !== "error",
    );
    const text = simulation.status === "error" ? (simulation.error ?? progress) : progress;
    if (status.textContent !== text) status.textContent = text;
  };
  const unsubscribe = app.subscribe(render);

  // The status line sits just under the village banner, whatever its height: a longer date or a warning adds a line
  // to it on a narrow screen (relecture de Codex, A5). The banner is mounted after this shell, by the village session.
  let banner: HTMLElement | null = null;
  const place = (): void => {
    const box = banner && !banner.hidden ? banner.getBoundingClientRect() : null;
    if (box && box.height > 0) status.style.setProperty("--game-status-top", `${Math.round(box.bottom + 12)}px`);
    else status.style.removeProperty("--game-status-top");
  };
  const bannerSize = new ResizeObserver(place);
  const findBanner = (): void => {
    const found = root.querySelector<HTMLElement>(".village-banner");
    if (found === banner) return;
    if (banner) bannerSize.unobserve(banner);
    banner = found;
    if (banner) bannerSize.observe(banner, { box: "border-box" });
    place();
  };
  const bannerMount = new MutationObserver(findBanner);
  bannerMount.observe(root, { childList: true });
  window.addEventListener("resize", place);
  findBanner();

  // Installed furniture lives in the draft shared with the Studio (plan 019, phase 0): the game keeps it written.
  const draft = watchDraft(app, { storage: browserDraftStorage() });
  const flush = (): void => draft.flush();
  const onVisibility = (): void => {
    if (document.hidden) draft.flush();
  };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onVisibility);
  render();

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", place);
      bannerSize.disconnect();
      bannerMount.disconnect();
      draft.dispose();
      pad.dispose();
      announcer.dispose();
      shell.remove();
    },
    announce(text) {
      if (!disposed) announcer.say(text);
    },
    setVillageAction(label) {
      pad.setAction(label);
    },
    setProgress(text) {
      progress = text;
      render();
    },
    setToolMode(next) {
      mode = next;
      render();
    },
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
