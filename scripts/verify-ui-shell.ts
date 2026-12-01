import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { createMockApp } from "../src/app/index.ts";
import { el } from "../src/ui/controls.ts";
import { mountShell, presentStatus } from "../src/ui/shell.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

const quiet = presentStatus({ status: "ready", error: null });
assert(quiet.tone === "ready" && quiet.quiet, "ready without message stays quiet");
const busy = presentStatus({ status: "busy", error: null });
assert(busy.tone === "busy" && busy.text === "Opération en cours…", "busy uses a shared status label");
const simError = presentStatus({ status: "error", error: "GPU perdu" });
assert(simError.tone === "error" && simError.text === "GPU perdu", "simulation error occupies the shared status zone");
const commandError = presentStatus({ status: "running", error: null }, { text: "Panneau invalide.", kind: "error" });
assert(commandError.tone === "error" && !commandError.quiet, "command failure is shown in the same status zone");

function tabbable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll("button,input,select,textarea,[tabindex]")].filter((node) => {
    const element = node as HTMLElement & { disabled?: boolean; inert?: boolean };
    if (element.disabled) return false;
    if (element.hidden || element.inert) return false;
    if (element.closest("[hidden]") || element.closest("[inert]")) return false;
    return true;
  }) as HTMLElement[];
}

function fixture() {
  const { app } = createMockApp();
  const root = el("div");
  document.body.append(root);
  const toolbar = el("div");
  const trigger = el("button", undefined, "Réglages");
  trigger.type = "button";
  toolbar.append(trigger);
  const material = el("div");
  const insideMaterial = el("button", undefined, "Dans matière");
  insideMaterial.type = "button";
  material.append(insideMaterial);
  const light = el("div");
  const insideLight = el("button", undefined, "Dans lumière");
  insideLight.type = "button";
  light.append(insideLight);
  const occlusions: { id: string }[][] = [];
  const shell = mountShell(root, {
    app,
    toolbar,
    trigger,
    panels: [
      { id: "material", label: "Matière", content: material },
      { id: "light", label: "Lumière", content: light },
    ],
    reportOcclusion: (rects) => {
      occlusions.push(rects.map((rect) => ({ id: rect.id })));
    },
  });
  return { app, root, trigger, shell, insideMaterial, insideLight, occlusions };
}

const first = fixture();
assert(first.app.getState().presentation.panel === null, "no panel is open at start");
assert(first.shell.panel.hidden && first.shell.panel.inert, "closed panel is hidden and inert");
assert(first.shell.status.hidden, "ready status does not occupy the canvas");
assert(first.root.style.pointerEvents === "none", "shell overlay is transparent to canvas events");
assert(
  first.shell.dock.style.pointerEvents === "auto" && first.shell.panel.style.pointerEvents === "auto",
  "interactive surfaces keep pointer events",
);
assert(!tabbable(first.shell.panel).length, "closed panel is absent from tab order");
assert(first.root.dataset.occlusion === "bound", "provided occlusion callback is recorded as bound");
assert(
  document.documentElement.style.getPropertyValue("--panel-width") === "0px",
  "closed panel does not reserve horizontal viewport",
);

await first.app.dispatch({ type: "select", ids: ["initial-blob"] });
const selected = [...first.app.getState().presentation.selection];
const objectCount = first.app.getState().document.objects.length;
const revision = first.app.getState().revision;

await first.app.dispatch({ type: "openPanel", panel: "material" });
assert(first.app.getState().presentation.panel === "material", "openPanel material is stored on presentation");
assert(!first.shell.panel.hidden, "open panel is visible");
assert(
  !first.insideMaterial.hidden && !first.insideMaterial.closest("[hidden]"),
  "active panel content remains in the tree without hidden",
);
assert(!!first.insideLight.closest("[hidden]"), "inactive panel content is hidden");
assert(tabbable(first.insideLight.parentElement!).length === 0, "inactive panel content is out of tab order");
assert(
  tabbable(first.shell.panel).some(
    (node) =>
      node === first.insideMaterial || node.textContent === "Dans matière" || node.dataset.testid === "chrome-close",
  ),
  "open panel keeps interactive controls tabbable",
);

await first.app.dispatch({ type: "openPanel", panel: "light" });
assert(first.app.getState().presentation.panel === "light", "only the requested panel stays open");
assert(!!first.insideMaterial.closest("[hidden]"), "previous panel content is hidden after switching");
assert(!first.insideLight.closest("[hidden]"), "second panel content is shown");
assert(
  first.app.getState().presentation.selection.join() === selected.join(),
  "opening panels does not change selection",
);
assert(first.app.getState().document.objects.length === objectCount, "opening panels does not reset the scene");
assert(first.app.getState().revision === revision, "openPanel does not bump the document revision");

const lightTab = first.root.querySelector('[data-testid="panel-tab-material"]') as HTMLButtonElement;
lightTab.click();
await Promise.resolve();
assert(first.app.getState().presentation.panel === "material", "activating a tab through click opens that panel");

first.insideMaterial.dispatchEvent(
  new MiniEvent("keydown", { bubbles: true, key: "Enter" }) as unknown as KeyboardEvent,
);
assert(first.app.getState().presentation.panel === "material", "Enter on a panel control does not close or reset");

let leakedToDocument = 0;
const leak = (): void => {
  leakedToDocument += 1;
};
document.body.addEventListener("pointerdown", leak);
first.shell.panel.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
assert(leakedToDocument === 0, "interactive panel surfaces stop pointer propagation before the scene");
document.body.removeEventListener("pointerdown", leak);

const canvasHits = { count: 0 };
const canvas = el("div");
canvas.addEventListener("pointerdown", () => {
  canvasHits.count += 1;
});
document.body.append(canvas);
canvas.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
assert(canvasHits.count === 1, "clicks outside the panel still reach a sibling canvas surface");

first.app.reportSimulation({ status: "busy", error: null });
assert(first.shell.status.dataset.status === "busy" && !first.shell.status.hidden, "busy uses the shared status zone");
first.app.reportSimulation({ status: "error", error: "Échec de simulation." });
assert(
  first.shell.status.dataset.status === "error" && first.shell.status.textContent === "Échec de simulation.",
  "error uses the shared status zone",
);
first.app.reportSimulation({ status: "ready", error: null });

const creation = el("section");
creation.dataset.testid = "add-panel";
first.shell.dock.querySelector("div")!.append(creation);
assert(
  first.shell.occlusionRects().some((rect) => rect.id === "add"),
  "the creation popover reserves space so companions remain visible while typing",
);
creation.hidden = true;
assert(
  !first.shell.occlusionRects().some((rect) => rect.id === "add"),
  "closing creation releases the viewport reservation",
);
const afterFirst = first.occlusions.length;
const liveApp = first.app;
first.shell.dispose();
await liveApp.dispatch({ type: "openPanel", panel: "light" });
assert(first.occlusions.length === afterFirst, "disposed shell does not keep a second subscription");
assert(first.root.childNodes.length === 0, "dispose removes mounted nodes");

const remountRoot = el("div");
document.body.append(remountRoot);
const remountToolbar = el("div");
const remountTrigger = el("button", undefined, "Réglages");
remountTrigger.type = "button";
remountToolbar.append(remountTrigger);
const remountMaterial = el("div");
const remountLight = el("div");
const remount = mountShell(remountRoot, {
  app: liveApp,
  toolbar: remountToolbar,
  trigger: remountTrigger,
  panels: [
    { id: "material", label: "Matière", content: remountMaterial },
    { id: "light", label: "Lumière", content: remountLight },
  ],
});
assert(liveApp.getState().presentation.panel === "light", "remount reads the live presentation panel");
assert(!remount.panel.hidden, "remount shows the still-open panel");
await liveApp.dispatch({ type: "openPanel", panel: null });
assert(remount.panel.hidden, "closing the panel hides it again");
assert(liveApp.getState().presentation.selection.join() === selected.join(), "closing panels does not drop selection");
remount.dispose();
remountRoot.remove();
first.root.remove();

const missing = (() => {
  const { app } = createMockApp();
  const root = el("div");
  document.body.append(root);
  const toolbar = el("div");
  const content = el("div");
  const shell = mountShell(root, { app, toolbar, panels: [{ id: "material", label: "Matière", content }] });
  const missingCallback = shell.occlusionCallbackMissing && root.dataset.occlusion === "missing";
  shell.dispose();
  root.remove();
  return missingCallback;
})();
assert(missing, "missing reportOcclusion is explicit for Codex");

const focusRoot = el("div");
document.body.append(focusRoot);
const focusToolbar = el("div");
const settingsButton = el("button", undefined, "Réglages");
settingsButton.type = "button";
const exportButton = el("button", undefined, "Exporter");
exportButton.type = "button";
exportButton.dataset.testid = "open-export";
const moveButton = el("button", undefined, "Déplacer");
moveButton.type = "button";
focusToolbar.append(settingsButton, exportButton, moveButton);
const exportContent = el("div");
const insideExport = el("button", undefined, "Dans export");
insideExport.type = "button";
exportContent.append(insideExport);
const { app: focusApp } = createMockApp();
await focusApp.dispatch({ type: "select", ids: ["initial-blob"] });
const focusSelection = [...focusApp.getState().presentation.selection];
const focusShell = mountShell(focusRoot, {
  app: focusApp,
  toolbar: focusToolbar,
  trigger: settingsButton,
  panels: [
    { id: "material", label: "Matière", content: el("div") },
    { id: "export", label: "Export", content: exportContent },
  ],
});
exportButton.focus();
await focusApp.dispatch({ type: "openPanel", panel: "export" });
assert(document.activeElement === focusShell.close, "opening from Exporter moves focus into the panel");
assert(focusShell.panel.getAttribute("aria-label") === "Export", "the open panel is named for its section");
insideExport.focus();
await focusApp.dispatch({ type: "openPanel", panel: null });
assert(focusShell.panel.hidden, "an external close hides the panel without the shell key handler");
assert(
  document.activeElement === exportButton,
  "an external close restores the second toolbar button that opened the panel",
);
assert(
  document.activeElement !== settingsButton,
  "an external close does not fall back to Réglages when Exporter opened the panel",
);
assert(
  focusApp.getState().presentation.selection.join() === focusSelection.join(),
  "an external close keeps the selection",
);
exportButton.focus();
await focusApp.dispatch({ type: "openPanel", panel: "export" });
moveButton.focus();
await focusApp.dispatch({ type: "openPanel", panel: null });
assert(document.activeElement === moveButton, "closing does not steal focus from another toolbar button");
assert(
  focusApp.getState().presentation.selection.join() === focusSelection.join(),
  "a toolbar-focused close keeps the selection",
);
focusShell.dispose();
focusRoot.remove();

console.log(`UI shell: ${assertions} assertions passed.`);
