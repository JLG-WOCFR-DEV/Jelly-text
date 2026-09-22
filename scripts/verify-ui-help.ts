import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { HELP_ITEMS, HELP_STORAGE_KEY, helpItems, mountHelp } from "../src/ui/help.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

const memory = new Map<string, string>();
const storage = {
  getItem(key: string) { return memory.get(key) ?? null; },
  setItem(key: string, value: string) { memory.set(key, value); },
};

const first = mountHelp({ storage, isMobile: () => false });
document.body.append(first.element);
first.attach();
assert(first.isOpen() && !first.element.hidden, "first launch shows the short help");
assert(first.element.getAttribute("role") === "note", "help does not block the scene as a modal");
assert(HELP_ITEMS.length >= 5, "help covers the first gestures and engine limits");
assert(HELP_ITEMS.some((item) => item.text.includes("Pas de vidéo")), "limits mention the missing video export");
assert(HELP_ITEMS.some((item) => item.title === "Obstacles" && item.text.includes("rampe")), "help names solid obstacles");
assert(HELP_ITEMS.some((item) => item.text.includes("doigt")), "help describes edit touch");
assert(HELP_ITEMS.some((item) => item.text.includes("erreur récupérable")), "help keeps a recoverable error on the scene");
assert(HELP_ITEMS.some((item) => item.text.includes("Ajouter") && item.text.includes("Texte")), "help describes explicit text insertion");
assert(HELP_ITEMS.some((item) => item.title === "Explorer" && item.text.includes("ZQSD")), "help documents AZERTY exploration");
assert(HELP_ITEMS.some((item) => item.title === "Explorer" && item.text.includes("entrer dans les lettres")), "help mentions walking into letters");
assert(HELP_ITEMS.some((item) => item.title === "Explorer" && item.text.includes("focus")), "help says locomotion works while Explorer keeps focus");
assert(HELP_ITEMS.some((item) => item.title === "Fusionner" && item.text.includes("Deux visages")), "help keeps two faces distinct");
assert(HELP_ITEMS.some((item) => item.title === "Rebondir" && item.text.includes("Espace")), "help documents bounce on Space");
assert(HELP_ITEMS.some((item) => item.title === "Visage" && item.text.includes("cligne") && item.text.includes("marche")), "help mentions the reacting face");
assert(HELP_ITEMS.some((item) => item.title === "Hybride" && item.text.includes("bulles")), "help mentions quality dropping bubbles");
assert(helpItems(true).some((item) => item.id === "laboratory"), "laboratory copy exists when the engine is advertised");
assert(helpItems(false).every((item) => item.id !== "laboratory"), "laboratory copy is omitted when the engine is absent");
assert(first.element.querySelector('[data-testid="help-laboratory"]'), "hybrid vs laboratory is explained");
assert(document.activeElement === first.element.querySelector('[data-testid="help-dismiss"]'), "desktop open focuses dismiss, not the typing field");
first.setLaboratory(false);
assert((first.element.querySelector('[data-testid="help-laboratory"]') as HTMLElement).hidden, "unavailable laboratory is hidden");
first.setLaboratory(true);
assert(!(first.element.querySelector('[data-testid="help-laboratory"]') as HTMLElement).hidden, "laboratory returns when advertised");

first.element.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
assert(!first.isOpen() && first.element.hidden && first.element.inert, "Escape dismisses help");
assert(storage.getItem(HELP_STORAGE_KEY) === "1", "dismiss is remembered");
first.dispose();

const returning = mountHelp({ storage, isMobile: () => true });
document.body.append(returning.element);
assert(!returning.isOpen() && returning.element.hidden, "a returning visit stays on the scene");
const activeBeforeOpen = document.activeElement;
returning.open();
assert(returning.isOpen(), "Aide reopens the same card");
assert(document.activeElement === activeBeforeOpen, "mobile reopen does not autofocus");
(returning.element.querySelector('[data-testid="help-dismiss"]') as HTMLButtonElement).click();
assert(!returning.isOpen(), "Compris closes the card");
returning.dispose();

console.log(`verify-ui-help: ${assertions} assertions passed`);
