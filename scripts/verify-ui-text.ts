import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { createMockApp } from "../src/app/index.ts";
import { mountTextEditor } from "../src/ui/text-editor.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 16): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const { app } = createMockApp();
const editorUi = mountTextEditor(app, { run: (command) => app.dispatch(command) });
document.body.append(editorUi.element);
editorUi.render(app.getState());

const field = editorUi.element.querySelector('[data-testid="text-editor"]') as HTMLTextAreaElement;
const hint = editorUi.element.querySelector('[data-testid="text-editor-hint"]') as HTMLElement;
const apply = editorUi.element.querySelector('[data-testid="apply-text"]') as HTMLButtonElement;
const discard = editorUi.element.querySelector('[data-testid="discard-text-draft"]') as HTMLButtonElement;

assert(field && apply && discard && hint, "studio text editor mounts its field and actions");
assert(field.getAttribute("aria-describedby") === hint.id, "the hint describes the field");
assert(hint.textContent?.includes("boules"), "idle copy says blobs stay");

const blobIds = () =>
  app
    .getState()
    .document.objects.filter((object) => object.char === "blob")
    .map((object) => object.id);
const letterChars = () =>
  app
    .getState()
    .document.objects.filter((object) => object.char !== "blob")
    .map((object) => object.char);
const initialBlobs = blobIds();
assert(initialBlobs.length === 1, "the mock scene starts with one drop");

field.value = "aaaa";
field.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(editorUi.isDirty(), "typing marks a local draft");
assert(!discard.disabled, "discard enables on the same input, without waiting for a later render");
assert(hint.textContent?.includes("AAAA"), "draft preview shows normalized capitals before apply");
assert(letterChars().join("") === "", "draft typing does not rebuild the scene");

apply.click();
await flush();
editorUi.render(app.getState());
assert(!editorUi.isDirty(), "a successful apply clears the draft");
assert(app.getState().document.text === "AAAA", "applyText stores normalized capitals");
assert(letterChars().join("") === "AAAA", "apply rebuilds one letter per character");
assert(JSON.stringify(blobIds()) === JSON.stringify(initialBlobs), "apply keeps the existing drop");
assert(app.getState().history.undoLabel === "Modifier le texte", "apply is a single history entry");
assert(app.getState().presentation.selection.length === 4, "apply selects the new letters");

field.value = "J E L L Y";
field.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
apply.click();
await flush();
assert(app.getState().document.text === "J E L L Y", "spaces in a paste are kept");
assert(
  app.getState().document.objects.some((object) => object.char === "blob"),
  "a paste still keeps the drop",
);

field.value = "";
field.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(hint.textContent?.includes("texte vide"), "empty draft is previewed as empty");
apply.click();
await flush();
assert(app.getState().document.text === "", "empty apply clears letters");
assert(
  app.getState().document.objects.every((object) => object.char === "blob"),
  "empty apply leaves only drops",
);

await app.dispatch({ type: "applyText", text: "JELLY" });
editorUi.acceptDocument();
editorUi.render(app.getState());
field.value = "JELLY€";
field.dispatchEvent(new MiniEvent("input", { bubbles: true }) as unknown as Event);
assert(field.getAttribute("aria-invalid") === "true", "unsupported characters mark the field invalid");
assert(hint.textContent?.includes("€"), "unsupported characters are named before apply");
const before = app.getState().document.text;
apply.click();
await flush();
assert(app.getState().document.text === before, "a refused apply leaves the scene");
assert(editorUi.isDirty(), "a refused apply keeps the draft");

discard.click();
await flush();
assert(!editorUi.isDirty(), "discard restores a clean draft");
assert(field.value === "JELLY", "discard restores document.text");
assert(field.getAttribute("aria-invalid") !== "true", "discard clears invalid");

field.value = "E";
field.dispatchEvent(new MiniEvent("compositionstart", { bubbles: true, isComposing: true }) as unknown as Event);
assert(apply.disabled, "apply waits until IME compositionend");
field.dispatchEvent(new MiniEvent("input", { bubbles: true, isComposing: true }) as unknown as Event);
assert(editorUi.isDirty(), "IME keeps the composition in the field");
assert(app.getState().document.text === "JELLY", "IME does not apply until the user confirms");
field.value = "É";
field.dispatchEvent(new MiniEvent("compositionend", { bubbles: true }) as unknown as Event);
assert(!apply.disabled, "apply returns after compositionend");
assert(hint.textContent?.includes("É"), "compositionend updates the capital preview");

const commands: string[] = [];
const originalDispatch = app.dispatch.bind(app);
app.dispatch = (command) => {
  commands.push(command.type);
  return originalDispatch(command);
};
field.value = "JELLYX";
field.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Backspace" }) as unknown as Event);
assert(!commands.includes("deleteSelection"), "Backspace in the draft is not a scene deletion");

editorUi.dispose();
assert(editorUi.element.childNodes.length === 0, "dispose clears the editor");
console.log(`verify-ui-text: ${assertions} assertions passed`);
