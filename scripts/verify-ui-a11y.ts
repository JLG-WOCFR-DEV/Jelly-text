import { installMiniDom, MiniEvent, MiniWindow } from "./verify-ui-shell-dom.ts";
installMiniDom();

import * as THREE from "three/webgpu";
import { createMockApp } from "../src/app/index.ts";
import { PlayInput } from "../src/input.ts";
import { el } from "../src/ui/controls.ts";
import { mountMenu } from "../src/ui/menu.ts";
import { mountShell } from "../src/ui/shell.ts";
import { mountToolbar } from "../src/ui/toolbar.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 8): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const view = window as unknown as MiniWindow;

function resize(width: number, height: number, viewportHeight = height): void {
  view.innerWidth = width;
  view.innerHeight = height;
  view.visualViewport.width = width;
  view.visualViewport.height = viewportHeight;
  view.visualViewport.offsetTop = 0;
  view.dispatchEvent(new MiniEvent("resize"));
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
  material.append(el("button", undefined, "Dans matière"));
  const light = el("div");
  light.append(el("button", undefined, "Dans lumière"));
  const shell = mountShell(root, {
    app,
    toolbar,
    trigger,
    panels: [
      { id: "material", label: "Matière", content: material },
      { id: "light", label: "Lumière", content: light },
    ],
    reportOcclusion: () => {},
  });
  return { app, root, trigger, shell };
}

const chosen: string[] = [];
const menu = mountMenu({
  label: "Sections",
  items: () => [
    {
      id: "material",
      label: "Matière",
      current: true,
      onSelect: () => {
        chosen.push("material");
      },
    },
    {
      id: "light",
      label: "Lumière",
      onSelect: () => {
        chosen.push("light");
      },
    },
    {
      id: "export",
      label: "Export",
      disabled: true,
      hint: "Indisponible",
      onSelect: () => {
        chosen.push("export");
      },
    },
  ],
});
document.body.append(menu.trigger);
assert(menu.popup.getAttribute("role") === "menu", "Toolcraft popup exposes role=menu");
assert(menu.trigger.getAttribute("aria-haspopup") === "menu", "trigger announces a menu");
assert(
  menu.trigger.getAttribute("aria-expanded") === "false" && menu.popup.hidden && menu.popup.inert,
  "menu starts closed",
);
menu.trigger.click();
assert(menu.isOpen() && menu.trigger.getAttribute("aria-expanded") === "true", "click opens the Toolcraft menu");
assert(
  document.activeElement === menu.popup.querySelector('[data-testid="tc-menu-item-material"]'),
  "open focuses the current item",
);
menu.popup.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "ArrowDown" }) as unknown as KeyboardEvent);
assert(
  document.activeElement === menu.popup.querySelector('[data-testid="tc-menu-item-light"]'),
  "ArrowDown moves to the next enabled item",
);
menu.popup.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "ArrowDown" }) as unknown as KeyboardEvent);
assert(
  document.activeElement === menu.popup.querySelector('[data-testid="tc-menu-item-material"]'),
  "ArrowDown skips disabled items and wraps",
);
menu.popup.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
assert(!menu.isOpen() && document.activeElement === menu.trigger, "Escape closes the menu and restores the trigger");

menu.trigger.click();
(menu.popup.querySelector('[data-testid="tc-menu-item-light"]') as HTMLButtonElement).click();
await flush();
assert(chosen.includes("light") && !menu.isOpen(), "choosing an item closes the menu and runs onSelect");

menu.trigger.click();
(menu.popup.querySelector('[data-testid="tc-menu-item-export"]') as HTMLButtonElement).click();
assert(!chosen.includes("export") && menu.isOpen(), "a disabled item does not close or fire");
document.body.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
assert(!menu.isOpen(), "pointer outside the menu closes it");
menu.dispose();

const { app: toolbarApp } = createMockApp();
const toolbar = mountToolbar(toolbarApp, { run: (command) => toolbarApp.dispatch(command) });
document.body.append(toolbar.element);
toolbar.render(toolbarApp.getState());
assert(
  !toolbar.capture.hasAttribute("autofocus") && toolbar.capture.autofocus === false,
  "capture is not autofocused on load",
);
assert(document.activeElement !== toolbar.capture, "mobile load does not steal focus into the keyboard field");
assert(toolbar.capture.style.fontSize !== "12px", "capture keeps a readable size");
assert(
  toolbar.element.querySelector('[data-testid="pause"]') && toolbar.element.querySelector('[data-testid="settings"]'),
  "primary dock actions remain present",
);
toolbar.dispose();

resize(1280, 720);
const desktop = fixture();
assert(desktop.root.dataset.layout === "side", "1280 uses a side panel");
const desktopNav = desktop.root.querySelector(".panel-nav") as HTMLElement;
const desktopMenu = desktop.root.querySelector('[data-testid="panel-section-menu"]') as HTMLElement;
assert(
  !desktopNav.hidden && desktopMenu.hidden && desktopMenu.inert,
  "desktop keeps icon tabs and hides the section menu",
);
await desktop.app.dispatch({ type: "openPanel", panel: "material" });
assert(
  document.documentElement.style.getPropertyValue("--panel-width") !== "0px",
  "open side panel reserves horizontal viewport",
);
assert(
  document.documentElement.style.getPropertyValue("--panel-height") === "0px",
  "side layout does not reserve a bottom sheet",
);
assert(
  document.documentElement.style.getPropertyValue("--keyboard-inset") === "0px",
  "no virtual keyboard inset on desktop",
);
desktop.root.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
await flush();
assert(desktop.app.getState().presentation.panel === null, "Escape closes the side panel");
assert(document.activeElement === desktop.trigger, "Escape returns focus to Réglages");
desktop.shell.dispose();
desktop.root.remove();

resize(390, 844);
const phone = fixture();
assert(phone.root.dataset.layout === "sheet", "390 uses a bottom sheet");
const phoneNav = phone.root.querySelector(".panel-nav") as HTMLElement;
const phoneMenu = phone.root.querySelector('[data-testid="panel-section-menu"]') as HTMLElement;
assert(phoneNav.hidden && phoneNav.inert, "sheet hides cramped icon tabs");
assert(!phoneMenu.hidden && !phoneMenu.inert, "sheet uses the Toolcraft section menu");
await phone.app.dispatch({ type: "openPanel", panel: "material" });
assert(
  document.documentElement.style.getPropertyValue("--panel-width") === "0px",
  "sheet does not reserve a side column",
);
assert(
  document.documentElement.style.getPropertyValue("--panel-height") !== "0px",
  "open sheet reserves bottom viewport",
);
const sectionTrigger = phone.root.querySelector('[data-testid="tc-menu-trigger"]') as HTMLButtonElement;
assert(sectionTrigger.textContent === "Matière", "menu trigger names the current section");
sectionTrigger.click();
const popup = document.querySelector('[data-testid="tc-menu-popup"]') as HTMLElement;
assert(!popup.hidden, "section menu opens above the sheet");
popup.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
assert(popup.hidden, "Escape closes the menu first");
assert(phone.app.getState().presentation.panel === "material", "Escape on the menu does not close the panel");
assert(document.activeElement === sectionTrigger, "menu Escape restores the section trigger");
sectionTrigger.click();
(document.querySelector('[data-testid="tc-menu-item-light"]') as HTMLButtonElement).click();
await flush();
assert(phone.app.getState().presentation.panel === "light", "a menu item switches the visible section");
phone.shell.dispose();
phone.root.remove();

resize(768, 1024);
const tablet = fixture();
assert(tablet.root.dataset.layout === "sheet", "768 keeps the bottom sheet below the 800 px break");
tablet.shell.dispose();
tablet.root.remove();

resize(390, 844, 500);
const keyboard = fixture();
await keyboard.app.dispatch({ type: "openPanel", panel: "material" });
keyboard.shell.panel.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
view.visualViewport.dispatchEvent(new MiniEvent("resize"));
assert(
  document.documentElement.style.getPropertyValue("--keyboard-inset") === "344px",
  "visualViewport publishes the virtual keyboard inset",
);
assert(
  document.documentElement.style.getPropertyValue("--panel-height") === "704px",
  "sheet reserve includes panel height plus keyboard",
);
keyboard.shell.dispose();
keyboard.root.remove();

resize(390, 844);
const escapeSheet = fixture();
escapeSheet.trigger.focus();
await escapeSheet.app.dispatch({ type: "openPanel", panel: "material" });
const selectedIds = [...escapeSheet.app.getState().presentation.selection];
const objectCount = escapeSheet.app.getState().document.objects.length;
const canvas = el("canvas");
document.body.append(canvas);
const camera = new THREE.PerspectiveCamera(36, 390 / 844, 0.01, 10);
const play = new PlayInput(camera, canvas as unknown as HTMLCanvasElement);
let sceneEscapes = 0;
play.onEscape = () => {
  sceneEscapes += 1;
  void escapeSheet.app.dispatch({ type: "openPanel", panel: null });
};
const sheetTrigger = escapeSheet.root.querySelector('[data-testid="tc-menu-trigger"]') as HTMLButtonElement;
sheetTrigger.click();
const menuItem = document.activeElement as HTMLElement;
assert(
  escapeSheet.root.querySelector('[data-testid="tc-menu-popup"]') === null,
  "section menu popup is portalled out of the sheet",
);
assert(
  !(document.querySelector('[data-testid="tc-menu-popup"]') as HTMLElement).hidden,
  "section menu is open on the sheet",
);
menuItem.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
assert(sceneEscapes === 0, "PlayInput does not take Escape from the open section menu");
assert(
  (document.querySelector('[data-testid="tc-menu-popup"]') as HTMLElement).hidden,
  "Escape closes only the section menu",
);
assert(escapeSheet.app.getState().presentation.panel === "material", "the sheet stays open after the menu Escape");
assert(document.activeElement === sheetTrigger, "menu Escape restores the section trigger");
document.body.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
await flush();
assert(sceneEscapes === 1, "the next Escape reaches the scene handler");
assert(escapeSheet.app.getState().presentation.panel === null, "the second Escape closes the sheet");
assert(document.activeElement === escapeSheet.trigger, "the second Escape returns to the toolbar initiator");
assert(
  escapeSheet.app.getState().presentation.selection.join() === selectedIds.join(),
  "menu Escape keeps the selection",
);
assert(escapeSheet.app.getState().document.objects.length === objectCount, "menu Escape keeps the document");
play.setMode("explore");
canvas.focus();
const duringExplore = sceneEscapes;
canvas.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
assert(sceneEscapes === duringExplore + 1, "Escape still leaves explore while the canvas keeps focus");
play.dispose();
canvas.remove();
escapeSheet.shell.dispose();
escapeSheet.root.remove();

resize(1280, 720);
console.log(`UI a11y: ${assertions} assertions passed.`);
