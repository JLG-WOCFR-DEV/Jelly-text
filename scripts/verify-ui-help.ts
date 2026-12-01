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
  getItem(key: string) {
    return memory.get(key) ?? null;
  },
  setItem(key: string, value: string) {
    memory.set(key, value);
  },
};

let resizes = 0;
window.addEventListener("resize", () => {
  resizes += 1;
});
const beforeFocus = document.activeElement;
const toggles: boolean[] = [];
const first = mountHelp({
  storage,
  isMobile: () => false,
  developer: true,
  onDeveloperToggle: (on) => {
    toggles.push(on);
    return true;
  },
});
document.body.append(first.element);
first.attach();
assert(
  first.isOpen() && !first.element.hidden && first.element.dataset.mode === "compact",
  "first launch shows the compact welcome",
);
assert(document.activeElement === beforeFocus, "the welcome does not take focus");
assert(first.element.getAttribute("role") === "note", "help does not block the scene as a modal");
assert(
  (first.element.querySelector('[data-testid="help-compact"]') as HTMLElement).querySelectorAll("li").length === 3,
  "the welcome keeps three hints",
);
const welcomeTitles = [
  ...(first.element.querySelector('[data-testid="help-compact"]') as HTMLElement).querySelectorAll("strong"),
].map((node) => node.textContent);
assert(welcomeTitles.join() === "Jouer,Toucher,Ajouter", "the welcome leads with playing, touching and adding");
assert(
  (first.element.querySelector('[data-testid="help-full"]') as HTMLElement).hidden,
  "the full gesture list stays out of the welcome",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Clic droit" && item.text.includes("C : couleur de la forme sélectionnée")),
  "help includes keyboard colours",
);
assert(HELP_ITEMS.length >= 5, "help covers the first gestures and engine limits");
assert(
  HELP_ITEMS.some((item) => item.title === "Vidéo" && item.text.includes("15 s")) &&
    HELP_ITEMS.some((item) => item.title === "Limites" && item.text.includes("en direct")),
  "help offers the live video and its limit",
);
assert(
  HELP_ITEMS.some((item) => item.text.includes("Ajouter") && item.text.includes("Texte")),
  "help describes explicit text insertion",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Incarner" && item.text.includes("ZQSD")),
  "help documents AZERTY exploration",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Incarner" && item.text.includes("entrer dans les lettres")),
  "help mentions walking into letters",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Obstacles" && item.text.includes("Bloc") && item.text.includes("Rampe")),
  "help documents solid obstacles",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Limites" && item.text.includes("erreur")),
  "help mentions recoverable errors",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Incarner" && item.text.includes("flèche") && item.text.includes("toucher")),
  "help says a key embodies and a touch returns",
);
assert(
  HELP_ITEMS.some(
    (item) => item.title === "Fusionner" && item.text.includes("deux têtes") && item.text.includes("chaque visage"),
  ),
  "help explains the two-faced chimera",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Rebondir" && item.text.includes("Espace")),
  "help documents bounce on Space",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Visage" && item.text.includes("cligne") && item.text.includes("marche")),
  "help mentions the reacting face",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Visage" && item.text.includes("se penche") && item.text.includes("sonne")),
  "help mentions the lean and the ring",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Visage" && item.text.includes("onde")),
  "help mentions the caress wave",
);
assert(
  HELP_ITEMS.some(
    (item) =>
      item.title === "Couleur" &&
      item.text.includes("Yuzu") &&
      item.text.includes("inclusion") &&
      item.text.includes("tofu"),
  ),
  "help names the inclusions",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Hybride" && item.text.includes("bulles")),
  "help mentions quality dropping bubbles",
);
assert(
  HELP_ITEMS.some(
    (item) =>
      item.title === "Matière" &&
      item.text.includes("Souplesse") &&
      item.text.includes("Fonte") &&
      item.text.includes("Adhérence"),
  ),
  "help names the three primary material controls",
);
assert(
  HELP_ITEMS.some(
    (item) => item.title === "Toucher" && item.text.includes("attraper") && item.text.includes("relâche"),
  ),
  "help names grab, stretch and release",
);
assert(
  HELP_ITEMS.some((item) => item.title === "Déplacer" && item.text.includes("Appui long") && item.text.includes("Alt")),
  "help explains precise placement",
);
assert(
  !HELP_ITEMS.some((item) => /coupe|police|marbrure/i.test(`${item.title} ${item.text}`)),
  "help does not announce undelivered cuts, fonts or marbling",
);
assert(
  helpItems(true).some((item) => item.id === "laboratory"),
  "laboratory copy exists when the engine is advertised",
);
assert(
  helpItems(false).every((item) => item.id !== "laboratory"),
  "laboratory copy is omitted when the engine is absent",
);
assert(first.element.querySelector('[data-testid="help-laboratory"]'), "hybrid vs laboratory is explained");
assert(
  document.activeElement !== first.element.querySelector('[data-testid="help-dismiss"]'),
  "the automatic welcome does not focus Fermer",
);
(first.element.querySelector('[data-testid="help-expand"]') as HTMLButtonElement).click();
assert(
  first.element.dataset.mode === "full" &&
    !(first.element.querySelector('[data-testid="help-full"]') as HTMLElement).hidden,
  "Aide complète reveals every gesture",
);
assert(
  (first.element.querySelector('[data-testid="help-compact"]') as HTMLElement).hidden,
  "the welcome hints leave the tab order",
);
assert(
  document.activeElement === first.element.querySelector('[data-testid="help-dismiss"]'),
  "opening the full help from the welcome focuses Fermer",
);
assert(resizes > 0, "compact and full publish a resize so occlusion can follow the card");
first.setLaboratory(false);
assert(
  (first.element.querySelector('[data-testid="help-laboratory"]') as HTMLElement).hidden,
  "unavailable laboratory is hidden",
);
first.setLaboratory(true);
assert(
  !(first.element.querySelector('[data-testid="help-laboratory"]') as HTMLElement).hidden,
  "laboratory returns when advertised",
);
const devSwitch = first.element.querySelector('[data-testid="dev-mode-toggle"]') as HTMLButtonElement;
assert(
  !(first.element.querySelector('[data-testid="help-dev"]') as HTMLElement).hidden &&
    devSwitch.getAttribute("aria-checked") === "true",
  "the full help offers the developer switch, on in developer mode",
);
devSwitch.click();
assert(toggles.join() === "false", "the switch asks to turn developer tools off");

first.element.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
assert(!first.isOpen() && first.element.hidden && first.element.inert, "Escape dismisses help");
assert(storage.getItem(HELP_STORAGE_KEY) === "1", "dismiss is remembered");
first.dispose();

const player = mountHelp({ storage: null, isMobile: () => false, onDeveloperToggle: () => false });
assert(
  !player.element.querySelector('[data-testid="help-laboratory"]') &&
    ![...player.element.querySelectorAll("strong")].some((node) => node.textContent === "Hybride"),
  "players never read engine help",
);
assert(
  (player.element.querySelector('[data-testid="help-dev"]') as HTMLElement).hidden,
  "the developer switch stays out of the welcome",
);
player.open();
const refused = player.element.querySelector('[data-testid="dev-mode-toggle"]') as HTMLButtonElement;
refused.click();
assert(
  refused.disabled &&
    player.element.querySelector('[data-testid="help-dev-text"]')!.textContent!.includes("indisponible"),
  "a window that cannot remember says so instead of reloading",
);
player.dispose();

const returning = mountHelp({ storage, isMobile: () => true });
document.body.append(returning.element);
assert(!returning.isOpen() && returning.element.hidden, "a returning visit stays on the scene");
const aide = document.createElement("button");
aide.type = "button";
document.body.append(aide);
aide.focus();
const activeBeforeOpen = document.activeElement;
returning.open(aide);
assert(returning.isOpen() && returning.element.dataset.mode === "full", "Aide opens the full card");
assert(document.activeElement === activeBeforeOpen, "mobile reopen does not autofocus");
(returning.element.querySelector('[data-testid="help-dismiss"]') as HTMLButtonElement).click();
assert(!returning.isOpen() && document.activeElement === aide, "Fermer returns focus to Aide");
returning.dispose();
aide.remove();

const broken = {
  getItem(): string | null {
    throw new Error("stockage illisible");
  },
  setItem(): void {
    throw new Error("stockage refusé");
  },
};
const failed = mountHelp({ storage: broken, isMobile: () => false });
document.body.append(failed.element);
assert(failed.isOpen() && failed.element.dataset.mode === "compact", "a broken read still shows the welcome");
failed.element.dispatchEvent(new MiniEvent("keydown", { bubbles: true, key: "Escape" }) as unknown as KeyboardEvent);
assert(!failed.isOpen(), "a broken write still closes the card");
failed.dispose();

console.log(`verify-ui-help: ${assertions} assertions passed`);
