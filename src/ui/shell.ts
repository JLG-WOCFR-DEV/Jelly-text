import type { AppState, CommandResult, JellyApp, SimulationState } from "../app/index.ts";
import { bindSceneIsolation, createButton, createIconButton, el } from "./controls.ts";

export type OcclusionRect = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ReportOcclusion = (rects: readonly OcclusionRect[]) => void;

export type ShellPanelDefinition = {
  id: string;
  label: string;
  icon?: string;
  content: HTMLElement;
};

export type StatusTone = "ready" | "busy" | "error";
export type LocalStatusKind = "info" | "error";

export type StatusPresentation = {
  tone: StatusTone;
  text: string;
  quiet: boolean;
};

export type MountShellOptions = {
  app: JellyApp;
  toolbar: HTMLElement;
  panels: readonly ShellPanelDefinition[];
  reportOcclusion?: ReportOcclusion;
  trigger?: HTMLButtonElement;
  title?: string;
  onEscape?: (event: KeyboardEvent) => boolean;
  onState?: (state: Readonly<AppState>) => void;
};

export type ShellHandle = {
  root: HTMLElement;
  dock: HTMLElement;
  status: HTMLElement;
  panel: HTMLElement;
  close: HTMLButtonElement;
  occlusionCallbackMissing: boolean;
  dispose(): void;
  setLocalMessage(text: string, kind?: LocalStatusKind): void;
  occlusionRects(): OcclusionRect[];
};

const BOTTOM_SHEET_MAX = 800;
let occlusionWarningShown = false;

export function presentStatus(
  simulation: Pick<SimulationState, "status" | "error">,
  local?: { text: string; kind: LocalStatusKind } | null,
): StatusPresentation {
  if (simulation.status === "error") {
    const text = simulation.error?.trim() || local?.text.trim() || "Une erreur est survenue.";
    return { tone: "error", text, quiet: false };
  }
  if (simulation.status === "busy") {
    const text = local?.text.trim() || "Opération en cours…";
    return { tone: "busy", text, quiet: false };
  }
  const text = local?.text.trim() ?? "";
  if (!text) return { tone: "ready", text: "", quiet: true };
  return { tone: local?.kind === "error" ? "error" : "ready", text, quiet: false };
}

export function occlusionRectFromElement(id: string, element: HTMLElement): OcclusionRect | null {
  if (!element.isConnected || element.hidden || element.closest("[hidden]")) return null;
  const box = element.getBoundingClientRect();
  if (box.width < 1 || box.height < 1) return null;
  return { id, x: box.left, y: box.top, width: box.width, height: box.height };
}

function sameRects(a: readonly OcclusionRect[], b: readonly OcclusionRect[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function hideFromTabOrder(element: HTMLElement, hidden: boolean): void {
  element.hidden = hidden;
  element.inert = hidden;
}

function commandFailed(result: CommandResult): result is Extract<CommandResult, { ok: false }> {
  return !result.ok;
}

export function mountShell(root: HTMLElement, options: MountShellOptions): ShellHandle {
  const { app, toolbar, panels, reportOcclusion, trigger, onEscape, onState } = options;
  const occlusionCallbackMissing = !reportOcclusion;
  if (occlusionCallbackMissing && !occlusionWarningShown) {
    occlusionWarningShown = true;
    console.info(
      "[jelly-ui] reportOcclusion absent. Codex : passer à mountChrome un callback (rects CSS viewport : x, y, width, height, id) pour cadrer autour des surfaces visibles. Le shell ne déplace pas la caméra.",
    );
  }

  root.replaceChildren();
  root.className = "shell";
  root.dataset.testid = "chrome-shell";
  root.dataset.jellyUi = "true";
  root.dataset.occlusion = reportOcclusion ? "bound" : "missing";
  root.style.pointerEvents = "none";

  const dock = el("div", "shell-dock");
  dock.dataset.testid = "chrome-dock";
  dock.style.pointerEvents = "auto";
  toolbar.classList.add("shell-toolbar");
  toolbar.dataset.testid ??= "chrome-toolbar";
  toolbar.style.pointerEvents = "auto";

  const status = el("p", "shell-status");
  status.id = "chrome-message";
  status.dataset.testid = "chrome-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  hideFromTabOrder(status, true);

  dock.append(status, toolbar);

  const panel = el("aside", "shell-panel settings-panel");
  panel.id = "jelly-settings";
  panel.dataset.testid = "chrome-panel";
  panel.setAttribute("aria-label", options.title ?? "Réglages et studio");
  panel.style.pointerEvents = "auto";
  hideFromTabOrder(panel, true);

  const panelHead = el("div", "panel-head");
  panelHead.append(el("h2", undefined, options.title ?? "Jelly Text"));
  const close = createIconButton("Fermer", "close", async () => {
    const result = await app.dispatch({ type: "openPanel", panel: null });
    if (commandFailed(result)) setLocalMessage(result.message, "error");
    else trigger?.focus({ preventScroll: true });
  });
  close.dataset.testid = "chrome-close";
  panelHead.append(close);

  const nav = el("nav", "panel-nav");
  nav.setAttribute("aria-label", "Sections des réglages");
  const tabs = new Map<string, HTMLButtonElement>();
  const contents = new Map<string, HTMLElement>();
  for (const definition of panels) {
    const tab = definition.icon
      ? createIconButton(definition.label, definition.icon, async () => {
        const result = await app.dispatch({ type: "openPanel", panel: definition.id });
        if (commandFailed(result)) setLocalMessage(result.message, "error");
      })
      : createButton(definition.label, async () => {
        const result = await app.dispatch({ type: "openPanel", panel: definition.id });
        if (commandFailed(result)) setLocalMessage(result.message, "error");
      });
    tab.dataset.testid = `panel-tab-${definition.id}`;
    tab.setAttribute("aria-controls", `jelly-panel-${definition.id}`);
    nav.append(tab);
    tabs.set(definition.id, tab);
    const content = definition.content;
    content.classList.add("panel-content");
    content.id = `jelly-panel-${definition.id}`;
    content.dataset.testid ??= `panel-${definition.id}`;
    hideFromTabOrder(content, true);
    contents.set(definition.id, content);
  }
  panel.append(panelHead, nav, ...contents.values());
  root.append(dock, panel);

  if (trigger) {
    trigger.setAttribute("aria-controls", panel.id);
    trigger.setAttribute("aria-expanded", "false");
  }

  let disposed = false;
  let local: { text: string; kind: LocalStatusKind } | null = null;
  let previousPanel: string | null = null;
  let lastRects: OcclusionRect[] = [];
  const isolations = [bindSceneIsolation(dock), bindSceneIsolation(panel)];

  function setLocalMessage(text: string, kind: LocalStatusKind = "error"): void {
    if (disposed) return;
    const trimmed = text.trim();
    local = trimmed ? { text: trimmed, kind } : null;
    applyStatus(app.getState());
    publishOcclusion();
  }

  function applyStatus(state: Readonly<AppState>): void {
    const presented = presentStatus(state.simulation, local);
    status.dataset.status = presented.tone;
    status.textContent = presented.text;
    status.setAttribute("aria-live", presented.tone === "error" ? "assertive" : "polite");
    hideFromTabOrder(status, presented.quiet);
    panel.setAttribute("aria-busy", String(presented.tone === "busy"));
  }

  function applyPanel(state: Readonly<AppState>): void {
    const open = state.presentation.panel;
    hideFromTabOrder(panel, !open);
    trigger?.setAttribute("aria-expanded", String(!!open));
    for (const [id, content] of contents) {
      const active = id === open;
      hideFromTabOrder(content, !active);
      const tab = tabs.get(id);
      if (active) tab?.setAttribute("aria-current", "page");
      else tab?.removeAttribute("aria-current");
    }
    if (open && !previousPanel) close.focus({ preventScroll: true });
    previousPanel = open;
  }

  function occlusionRects(): OcclusionRect[] {
    const rects: OcclusionRect[] = [];
    const dockRect = occlusionRectFromElement("toolbar", dock);
    if (dockRect) rects.push(dockRect);
    if (!panel.hidden) {
      const panelRect = occlusionRectFromElement("panel", panel);
      if (panelRect) rects.push(panelRect);
    }
    return rects;
  }

  function publishCssReserve(): void {
    const style = document.documentElement.style;
    const dockBox = dock.getBoundingClientRect();
    style.setProperty("--chrome-height", `${Math.max(0, Math.ceil(window.innerHeight - dockBox.top))}px`);
    const sheet = window.innerWidth <= BOTTOM_SHEET_MAX;
    const panelBox = panel.getBoundingClientRect();
    const open = !panel.hidden;
    style.setProperty("--panel-width", open && !sheet ? `${Math.ceil(panelBox.width + 24)}px` : "0px");
    style.setProperty("--panel-height", open && sheet ? `${Math.ceil(panelBox.height)}px` : "0px");
  }

  function publishOcclusion(): void {
    if (disposed) return;
    publishCssReserve();
    const rects = occlusionRects();
    if (sameRects(rects, lastRects)) return;
    lastRects = rects;
    reportOcclusion?.(rects);
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    if (onEscape?.(event)) return;
    if (!app.getState().presentation.panel) return;
    event.preventDefault();
    event.stopPropagation();
    void app.dispatch({ type: "openPanel", panel: null }).then((result) => {
      if (commandFailed(result)) setLocalMessage(result.message, "error");
      else trigger?.focus({ preventScroll: true });
    });
  };
  root.addEventListener("keydown", onKey);

  const observer = new ResizeObserver(() => {
    publishOcclusion();
  });
  observer.observe(dock);
  observer.observe(status);
  observer.observe(panel);
  const onWindowResize = (): void => {
    publishOcclusion();
  };
  window.addEventListener("resize", onWindowResize);

  const unsubscribe = app.subscribe((state) => {
    if (disposed) return;
    applyStatus(state);
    applyPanel(state);
    onState?.(state);
    publishOcclusion();
  });

  return {
    root,
    dock,
    status,
    panel,
    close,
    occlusionCallbackMissing,
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      observer.disconnect();
      window.removeEventListener("resize", onWindowResize);
      root.removeEventListener("keydown", onKey);
      isolations.forEach((cleanup) => {
        cleanup();
      });
      document.documentElement.style.removeProperty("--chrome-height");
      document.documentElement.style.removeProperty("--panel-width");
      document.documentElement.style.removeProperty("--panel-height");
      root.replaceChildren();
    },
    setLocalMessage,
    occlusionRects,
  };
}
