import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { createMockApp } from "../src/app/index.ts";
import { mountComposer, nextSelection, tokenLabel } from "../src/ui/composer.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

assert(tokenLabel({ char: "J", flavor: "lime" }) === "Lettre J, citron vert", "letter tokens name the glyph and flavor");
assert(tokenLabel({ char: "blob", flavor: "strawberry" }) === "Goutte, fraise", "drop tokens are named as drops, not letters");
assert(nextSelection([], "a", false).join() === "a", "a click selects a lone token");
assert(nextSelection(["a"], "a", false).length === 0, "a second click deselects");
assert(nextSelection(["a"], "b", true).join() === "a,b", "shift adds to the selection");
assert(nextSelection(["a", "b"], "a", true).join() === "b", "shift on a selected token removes it");

const { app } = createMockApp();
const commands: string[] = [];
const composer = mountComposer(app, {
  run: async (command) => {
    commands.push(command.type);
    return app.dispatch(command);
  },
});
document.body.append(composer.element);
composer.render(app.getState());

const initial = composer.element.querySelector('[data-testid="composer-token-initial-blob"]') as HTMLButtonElement;
assert(initial && initial.dataset.kind === "blob", "the strip starts with the initial drop");
assert(composer.element.getAttribute("role") === "listbox", "the strip is a listbox of posed shapes");
initial.click();
for (let index = 0; index < 16; index++) await Promise.resolve();
composer.render(app.getState());
assert(commands.includes("select"), "a token click selects in the document");
assert(app.getState().presentation.selection.includes("initial-blob"), "the drop becomes the selection");
assert(initial.getAttribute("aria-selected") === "true", "the selected drop is announced");

await app.dispatch({ type: "addText", text: "JO" });
composer.render(app.getState());
assert(composer.element.dataset.count === "3", "letters join the drop in the same strip");
assert(composer.element.dataset.blobs === "1", "the mix keeps the drop count explicit");
assert((composer.element.querySelector('[data-testid="composer-token-initial-blob"]') as HTMLElement).dataset.kind === "blob", "the drop stays a drop after letters arrive");
const letter = [...composer.element.querySelectorAll(".composer-token")].find((node) => (node as HTMLElement).dataset.kind === "letter") as HTMLButtonElement;
assert(letter?.querySelector(".composer-token-glyph")?.textContent === "J", "letter tokens show their glyph");

initial.focus();
initial.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "ArrowRight" }) as unknown as KeyboardEvent);
assert(document.activeElement === letter, "ArrowRight focuses the next token");
assert(letter.tabIndex === 0 && initial.tabIndex === -1, "the tab stop follows keyboard focus");
composer.render(app.getState());
assert(letter.tabIndex === 0, "simulation updates preserve the keyboard tab stop");
assert([...composer.element.querySelectorAll("button")].filter((node) => (node as HTMLButtonElement).tabIndex === 0).length === 1, "the composer has exactly one tab stop");

letter.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "End" }) as unknown as KeyboardEvent);
const last = composer.element.childNodes[2] as HTMLButtonElement;
assert(document.activeElement === last && last.tabIndex === 0, "End moves focus and the tab stop to the last token");
await app.dispatch({ type: "select", ids: [last.dataset.testid!.replace("composer-token-", "")] });
await app.dispatch({ type: "deleteSelection" });
composer.render(app.getState());
assert(document.activeElement === letter && letter.tabIndex === 0, "removing a focused token restores focus to its nearest neighbor");

composer.dispose();
assert(composer.element.childNodes.length === 0, "dispose clears tokens");
console.log(`UI composer: ${assertions} assertions passed.`);
