import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { createMockApp } from "../src/app/index.ts";
import { mountColorPicker } from "../src/ui/color-picker.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 16): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const { app } = createMockApp();
const picker = mountColorPicker(app, { run: (command) => app.dispatch(command) });
document.body.append(picker.element);
picker.render(app.getState());

assert(
  picker.element.getAttribute("aria-label") === "Couleur des prochains objets",
  "without selection the picker targets future objects",
);
assert(
  picker.element.querySelector('[data-testid="flavor-blueberry"]')?.getAttribute("aria-checked") === "true",
  "blueberry is the default future color",
);

const lime = picker.element.querySelector('[data-testid="flavor-lime"]') as HTMLButtonElement;
const strawberry = picker.element.querySelector('[data-testid="flavor-strawberry"]') as HTMLButtonElement;
assert(lime && strawberry, "each swatch is present");

await app.dispatch({ type: "addText", text: "AB" });
const ids = app
  .getState()
  .document.objects.filter((object) => object.char !== "blob")
  .map((object) => object.id);
await app.dispatch({ type: "select", ids: [ids[0]!] });
picker.render(app.getState());
assert(picker.element.getAttribute("aria-label") === "Couleur de 1 objet", "a single selected object is named");

const selection = [...app.getState().presentation.selection];
strawberry.click();
await flush();
picker.render(app.getState());
assert(
  app.getState().document.objects.find((object) => object.id === ids[0])!.flavor === "strawberry",
  "setColor paints the selection",
);
assert(
  JSON.stringify(app.getState().presentation.selection) === JSON.stringify(selection),
  "coloring keeps the current selection",
);
assert(strawberry.getAttribute("aria-checked") === "true", "the chosen swatch stays selected");

await app.dispatch({ type: "select", ids: [ids[1]!] });
await app.dispatch({ type: "setColor", flavor: "blueberry" });
await app.dispatch({ type: "select", ids });
picker.render(app.getState());
assert(picker.element.getAttribute("aria-label") === "Plusieurs couleurs", "mixed selection is announced");
assert(
  [...picker.element.querySelectorAll('[role="radio"]')].every(
    (swatch) => swatch.getAttribute("aria-checked") !== "true",
  ),
  "mixed selection checks no swatch",
);

strawberry.focus();
const flavorBeforeArrow = app.getState().document.objects.find((object) => object.id === ids[0])!.flavor;
const blueberry = picker.element.querySelector('[data-testid="flavor-blueberry"]') as HTMLButtonElement;
const arrow = new MiniEvent("keydown", { bubbles: true, key: "ArrowRight" });
picker.element.dispatchEvent(arrow as unknown as KeyboardEvent);
await flush();
assert(arrow.defaultPrevented, "arrow keys stay inside the color group");
assert(document.activeElement === blueberry, "ArrowRight moves focus to the next swatch");
assert(
  app.getState().document.objects.find((object) => object.id === ids[0])!.flavor === flavorBeforeArrow,
  "arrows do not apply color",
);
const enter = new MiniEvent("keydown", { bubbles: true, key: "Enter" });
picker.element.dispatchEvent(enter as unknown as KeyboardEvent);
await flush();
assert(
  app.getState().document.objects.find((object) => object.id === ids[0])!.flavor === "blueberry",
  "Enter applies the focused color",
);

picker.dispose();

console.log(`verify-ui-color: ${assertions} assertions passed`);
