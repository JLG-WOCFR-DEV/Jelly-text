import { el } from "./controls.ts";

export const HELP_STORAGE_KEY = "jelly-text-help-dismissed";

export type HelpItem = { title: string; text: string; id?: string };

export const HELP_ITEMS: readonly HelpItem[] = [
  { title: "Saisir", text: "Ajouter → Texte, puis valide ton mot." },
  { title: "Sélectionner", text: "Clique une forme, Maj-clic pour en ajouter." },
  { title: "Déplacer", text: "L’outil flèches déplace une forme, même en pause. Un doigt fait le même geste." },
  { title: "Malaxer", text: "L’outil main étire la gelée en lecture. Échap annule." },
  { title: "Obstacles", text: "Ajouter → Objets pose un bloc ou une rampe. Ils portent et bloquent, sans fusion." },
  { title: "Rebondir", text: "Espace, hors d’un champ, fait rebondir la sélection." },
  { title: "Explorer", text: "ZQSD ou flèches pour marcher, Espace saute, Échap quitte. Le clavier marche même si Explorer a encore le focus. Tu peux entrer dans les lettres." },
  { title: "Visage", text: "Le visage cligne, regarde et réagit à la marche, à la prise, au saut et au rebond." },
  { title: "Fusionner", text: "Rapproche deux formes, ou marche dedans en Explorer. Deux visages restent distincts." },
  { title: "Hybride", text: "Lettres souples. Cmd ou Ctrl+Z annule. La qualité Éco réduit les bulles internes." },
  { id: "laboratory", title: "Laboratoire", text: "Trois formes max. Léger est le profil proposé." },
  { title: "Limites", text: "Pas de vidéo, pas de fond transparent. L’extrait muet est une suite d’images. Promenade tactile plus tard. Une erreur récupérable laisse la scène en place." },
];

export function helpItems(laboratory: boolean): readonly HelpItem[] {
  return laboratory ? HELP_ITEMS : HELP_ITEMS.filter((item) => item.id !== "laboratory");
}

export type HelpStorage = Pick<Storage, "getItem" | "setItem">;

export type HelpOptions = {
  storage?: HelpStorage | null;
  isMobile?: () => boolean;
  laboratory?: boolean;
};

export type HelpHandle = {
  element: HTMLElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
  attach(): void;
  setLaboratory(available: boolean): void;
  dispose(): void;
};

function remember(storage: HelpStorage | null | undefined): boolean {
  try {
    return storage?.getItem(HELP_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function persist(storage: HelpStorage | null | undefined): void {
  try {
    storage?.setItem(HELP_STORAGE_KEY, "1");
  } catch {
    /* private mode */
  }
}

export function mountHelp(options: HelpOptions = {}): HelpHandle {
  const storage = options.storage;
  const isMobile = options.isMobile ?? (() => window.matchMedia("(max-width: 800px)").matches);

  const element = el("aside", "help-card");
  element.dataset.testid = "help-card";
  element.setAttribute("role", "note");
  element.setAttribute("aria-labelledby", "jelly-help-title");
  element.style.pointerEvents = "auto";

  const title = el("h2", undefined, "Premiers gestes");
  title.id = "jelly-help-title";

  const list = el("ul", "help-list");
  const rows = new Map<string, HTMLLIElement>();
  for (const item of HELP_ITEMS) {
    const row = el("li");
    if (item.id) {
      row.dataset.testid = `help-${item.id}`;
      rows.set(item.id, row);
    }
    row.append(el("strong", undefined, item.title), el("span", undefined, ` · ${item.text}`));
    list.append(row);
  }

  const dismiss = el("button", "chrome-button help-dismiss", "Compris");
  dismiss.type = "button";
  dismiss.dataset.testid = "help-dismiss";

  element.append(title, list, dismiss);

  let open = false;
  let disposed = false;
  let laboratory = options.laboratory ?? true;

  function paintLaboratory(): void {
    const lab = rows.get("laboratory");
    if (!lab) return;
    lab.hidden = !laboratory;
  }

  function setOpen(next: boolean, persistDismiss = false): void {
    if (disposed) return;
    open = next;
    element.hidden = !next;
    element.inert = !next;
    if (next) focusDismiss();
    else if (persistDismiss) persist(storage);
  }

  function focusDismiss(): void {
    if (!open || disposed || !element.isConnected || isMobile()) return;
    dismiss.focus({ preventScroll: true });
  }

  const onDismiss = (): void => { setOpen(false, true); };
  dismiss.addEventListener("click", onDismiss);

  const onKey = (event: KeyboardEvent): void => {
    if (!open || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false, true);
  };
  element.addEventListener("keydown", onKey);

  paintLaboratory();
  setOpen(!remember(storage), false);

  return {
    element,
    open() { setOpen(true); },
    close() { setOpen(false, true); },
    isOpen() { return open; },
    attach() { focusDismiss(); },
    setLaboratory(available: boolean) {
      laboratory = available;
      paintLaboratory();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      dismiss.removeEventListener("click", onDismiss);
      element.removeEventListener("keydown", onKey);
      element.remove();
    },
  };
}
