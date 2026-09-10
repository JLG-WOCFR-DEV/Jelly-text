import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { createMockApp } from "../src/app/index.ts";
import { mountToolbar } from "../src/ui/toolbar.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 16): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const { app } = createMockApp();
const commands: string[] = [];
const toolbar = mountToolbar(app, {
  run: async (command) => {
    commands.push(command.type);
    return app.dispatch(command);
  },
});
document.body.append(toolbar.element);
toolbar.render(app.getState());

async function clickAndSettle(control: HTMLButtonElement): Promise<void> {
  control.click();
  await flush();
  toolbar.render(app.getState());
}

const pause = toolbar.element.querySelector('[data-testid="pause"]') as HTMLButtonElement;
const frame = toolbar.element.querySelector('[data-testid="frame-all"]') as HTMLButtonElement;
const undo = toolbar.element.querySelector('[data-testid="undo"]') as HTMLButtonElement;
const reset = toolbar.element.querySelector('[data-testid="reset"]') as HTMLButtonElement;
const settings = toolbar.settings;
const capture = toolbar.capture;
const capabilities = app.getCapabilities();
assert(capabilities.commands.includes("setPaused") && capabilities.commands.includes("frameAll") && capabilities.commands.includes("reset"), "pause, frame and reset are advertised");
assert(pause.getAttribute("aria-label") === "Pause" && pause.getAttribute("aria-pressed") === "false", "pause starts as Pause");
assert(undo.disabled, "undo starts disabled");
assert(!capture.hasAttribute("autofocus") && capture.autofocus === false, "capture must not autofocus on load");
assert(capture.dataset.jellyTextCapture === "true", "toolbar reuses the existing text capture owner");
assert(toolbar.element.querySelector('[data-testid="color-picker"]'), "toolbar hosts the extracted color picker");
assert(pause.classList.contains("chrome-icon-button"), "scene actions use icons instead of long labels");

const objectsBefore = app.getState().document.objects.length;
await clickAndSettle(pause);
assert(app.getState().simulation.paused, "pause command pauses the simulation");
assert(pause.getAttribute("aria-label") === "Reprendre" && pause.getAttribute("aria-pressed") === "true", "label follows simulation.paused");
assert(app.getState().document.objects.length === objectsBefore, "a toolbar click does not insert a letter");
assert(!commands.includes("addText"), "pause does not dispatch addText");

await clickAndSettle(pause);
assert(!app.getState().simulation.paused && pause.getAttribute("aria-label") === "Pause", "resume restores the running label");

await clickAndSettle(frame);
assert(commands.includes("frameAll"), "frame-all uses the public frameAll command");
assert(app.getState().document.objects.length === objectsBefore, "framing does not grab or duplicate objects");

const lime = toolbar.element.querySelector('[data-testid="flavor-lime"]') as HTMLButtonElement;
await clickAndSettle(lime);
assert(commands.includes("setColor"), "color swatches dispatch setColor");
assert(!commands.includes("addText"), "a color click does not insert a letter");

let grabbed = 0;
document.body.addEventListener("pointerdown", () => {
  grabbed += 1;
});
pause.dispatchEvent(new MiniEvent("pointerdown", { bubbles: true }) as unknown as PointerEvent);
assert(grabbed === 0, "toolbar pointer activity does not reach the scene");

await app.dispatch({ type: "addText", text: "JELLY" });
const afterType = app.getState().document.text;
assert(afterType.includes("JELLY"), "text was added for reset recipe");
await clickAndSettle(reset);
assert(app.getState().document.text !== afterType, "reset restores the initial document");
assert(app.getState().document.objects.some((object) => object.id === "initial-blob"), "reset keeps the initial objects rather than emptying the scene");
assert(app.getState().history.canUndo && !undo.disabled, "undo is offered immediately after reset");

await clickAndSettle(undo);
assert(app.getState().document.text === afterType, "undo after reset restores the previous composition");

const errorObjects = app.getState().document.objects.length;
app.reportSimulation({ status: "error", error: "GPU perdu" });
toolbar.render(app.getState());
assert(app.getState().document.objects.length === errorObjects, "an error leaves objects in place");
assert(app.getState().simulation.error === "GPU perdu", "the error remains on the simulation state for the shared status zone");
app.reportSimulation({ status: "ready", error: null });

app.reportSimulation({ status: "busy" });
toolbar.render(app.getState());
assert(frame.disabled && reset.disabled && capture.disabled && pause.disabled && lime.disabled, "scene commands disable while busy");
assert(!settings.disabled, "opening the panel remains possible during a long operation");
app.reportSimulation({ status: "ready" });
toolbar.render(app.getState());

await clickAndSettle(settings);
assert(app.getState().presentation.panel === "material", "settings opens the material panel");
assert(settings.getAttribute("aria-expanded") === "true", "settings reflects the open panel");
await clickAndSettle(settings);
assert(app.getState().presentation.panel === null, "settings toggles the panel closed");

const addTextBeforeIme = commands.filter((type) => type === "addText").length;
capture.dispatchEvent(new MiniEvent("compositionstart", { bubbles: true }) as unknown as Event);
capture.value = "É";
capture.dispatchEvent(new MiniEvent("input", { bubbles: true, isComposing: true }) as unknown as Event);
await flush();
assert(commands.filter((type) => type === "addText").length === addTextBeforeIme, "IME composition stays in the capture field");
capture.dispatchEvent(new MiniEvent("compositionend", { bubbles: true }) as unknown as Event);
await flush();
assert(commands.filter((type) => type === "addText").length === addTextBeforeIme + 1, "compositionend flushes through the existing capture");

const undoBeforeShortcut = commands.filter((type) => type === "undo").length;
const objectCount = app.getState().document.objects.length;
capture.value = "AB";
const chord = new MiniEvent("keydown", { bubbles: true, key: "z", metaKey: true });
capture.dispatchEvent(chord as unknown as KeyboardEvent);
const selectAll = new MiniEvent("keydown", { bubbles: true, key: "a", metaKey: true });
capture.dispatchEvent(selectAll as unknown as KeyboardEvent);
const backspace = new MiniEvent("keydown", { bubbles: true, key: "Backspace" });
capture.dispatchEvent(backspace as unknown as KeyboardEvent);
await flush();
assert(!chord.defaultPrevented && !selectAll.defaultPrevented && !backspace.defaultPrevented, "editable shortcuts are left to the capture field");
assert(commands.filter((type) => type === "undo").length === undoBeforeShortcut, "the toolbar does not install a second undo shortcut on the capture field");
assert(app.getState().document.objects.length === objectCount, "Backspace in the capture field does not delete a scene object");

toolbar.dispose();
assert(capture.dataset.jellyTextCapture !== "true", "dispose releases the text capture owner");
console.log(`UI toolbar: ${assertions} assertions passed.`);
