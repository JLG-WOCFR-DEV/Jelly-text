import { el } from "./controls.ts";

export const HELP_STORAGE_KEY = "jelly-text-help-dismissed";

export type HelpItem = { title: string; text: string; id?: string };

export const HELP_ITEMS: readonly HelpItem[] = [
  {
    title: "Jouer au village",
    text: "E ou Entrée pendant Incarner : ramasser, parler, observer ou utiliser un outil. I : poches. Au doigt, Action affiche le geste possible. Carnet conserve les trois feuilles de l'herbier de praliné : leurs nervures indiquent où prendre le goûter. La page Givre permet de comparer les cristaux des fenêtres, puis de partager un cacao ou d’allumer une lanterne au salon de thé. Observer ne remplit pas les poches. Hors saison, le carnet permet de refaire les promenades ; Revenir à la saison du village termine la promenade souvenir du givre. Dans Aménager : flèches, R pour tourner, Entrée pour poser, Échap pour annuler. Village règle le son et Moins de réflexes. La journée change à 5 h locale ; les pépites et l’amitié restent dans ce navigateur. Le lien partage les meubles installés.",
  },
  {
    title: "Décor et heure",
    text: "Décor choisit le lieu et le moment : Matin, Midi, Soir ou Nuit. Le curseur règle l’heure finement ; elle est enregistrée dans la composition. La nuit, la statue de la Mini-ville s’allume.",
  },
  { title: "Saisir", text: "Ajouter → Texte, puis valide ton mot." },
  { title: "Sélectionner", text: "Clique une forme, Maj-clic pour en ajouter." },
  {
    title: "Clic droit",
    text: "Sur une forme : choisis sa couleur sans ouvrir les réglages. C : couleur de la forme sélectionnée",
  },
  {
    title: "Studio",
    text: "Clique le nom de la composition en haut. Recherche et sélectionne les objets, puis règle leur position en centimètres.",
  },
  {
    title: "Raccourcis",
    text: "Cmd ou Ctrl+A sélectionne tout, +D duplique, +S sauvegarde ici. Cmd ou Ctrl+Maj+E ouvre l’export. Hors des champs de saisie.",
  },
  {
    title: "Reprendre",
    text: "La composition se sauvegarde automatiquement dans ce navigateur et revient au rechargement. Les mouvements instantanés ne sont pas conservés. Export permet d’emporter un fichier.",
  },
  { title: "Toucher", text: "Glisse une forme pour l’attraper, l’étirer et la lancer, puis relâche. Échap annule." },
  {
    title: "Déplacer",
    text: "Appui long puis glisse, ou Alt + glisse, pour poser une forme précisément. En pause et pour les obstacles, glisser déplace toujours.",
  },
  {
    title: "Matière",
    text: "Dans Matière : Souplesse et Fonte. Adhérence s’y ajoute en Hybride. Elles suivent la sélection, sinon les prochaines formes.",
  },
  {
    title: "Couleur",
    text: "Yuzu, cassis, cola et tofu soyeux gardent une inclusion visible à travers la gelée : un quartier, des baies, un cube, un bloc.",
  },
  { title: "Rebondir", text: "Espace, hors d’un champ, fait rebondir la sélection." },
  {
    title: "Incarner",
    text: "Appuie sur une flèche ou ZQSD : la mascotte sélectionnée (sinon la première) prend vie. Maj pour courir, Espace pour sauter, Échap ou un toucher sur une forme pour revenir. Tu peux entrer dans les lettres.",
  },
  {
    title: "Grimper",
    text: "Avance contre un mur du salon, un bloc ou un poteau pour monter. Relâche pour rester collé, recule ou saute pour te détacher. Il faut un peu d’adhérence.",
  },
  { title: "Obstacles", text: "Ajouter → Bloc ou Rampe. Collision solide, sans gelée ni fusion." },
  {
    title: "Rivière rose",
    text: "Scènes → Rivière rose : marche dans l’eau rose, le courant t’emporte vers l’aval. Avance contre la berge pour en sortir, ou passe par le pont en réglisse.",
  },
  {
    title: "Machine à vagues",
    text: "Installe un bassin (Ajouter ou Réglages → Décor), puis Arrêt, Douce, Houle ou Tempête. Toucher le caisson change aussi le mode. En mouvement réduit, la machine est limitée à Douce.",
  },
  {
    title: "Visage",
    text: "Le visage cligne, regarde et réagit à la marche, à la prise, au saut et au rebond. Au survol, la gelée se penche vers le pointeur. Un passage léger envoie une onde. Au relâchement, elle sonne, plus aiguë si elle est ferme.",
  },
  {
    title: "Chimère",
    text: "Une lettre, ou une autre mascotte, qui reste collée à la mascotte pendant un instant devient une partie d’elle : elle la suit, saute et tourne avec elle. Tire-la fort avec Toucher pour l’arracher.",
  },
  {
    title: "Fusionner",
    text: "Rapproche deux formes, ou marche dedans avec Incarner. Deux mascottes collées deviennent une chimère à deux têtes : chaque visage reste le sien, et incarner l’une fait marcher les deux.",
  },
  {
    id: "engine",
    title: "Hybride",
    text: "Lettres souples. Cmd ou Ctrl+Z annule. La qualité Éco réduit les bulles internes.",
  },
  { id: "laboratory", title: "Laboratoire", text: "Trois formes max. Léger est le profil proposé." },
  { title: "Vidéo", text: "Export → Vidéo filme la scène en direct jusqu’à 15 s, sans l’interface." },
  {
    title: "Limites",
    text: "Vidéo en direct seulement, pas de fond transparent. Une erreur reste visible jusqu’au prochain geste.",
  },
];

export function helpItems(laboratory: boolean): readonly HelpItem[] {
  return laboratory ? HELP_ITEMS : HELP_ITEMS.filter((item) => item.id !== "laboratory");
}

export type HelpStorage = Pick<Storage, "getItem" | "setItem">;

export type HelpOptions = {
  storage?: HelpStorage | null;
  isMobile?: () => boolean;
  laboratory?: boolean;
  /** Developer tools are on: engine help is listed and the switch reads "on". */
  developer?: boolean;
  /** Persists the choice and reloads; false when this window cannot remember it. */
  onDeveloperToggle?: (on: boolean) => boolean;
};

export type HelpHandle = {
  element: HTMLElement;
  open(trigger?: HTMLElement): void;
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

const WELCOME: readonly HelpItem[] = [
  { title: "Jouer", text: "Flèches ou ZQSD : la mascotte marche tout de suite." },
  { title: "Toucher", text: "Glisse une forme pour l’attraper et la lancer. Appui long pour la poser." },
  { title: "Ajouter", text: "Un mot, une goutte ou une mascotte. Décor choisit le lieu et l’heure." },
];
const WELCOME_TOUCH: readonly HelpItem[] = [
  { title: "Jouer", text: "Touche Incarner, puis maintiens une flèche." },
  { title: "Toucher", text: "Glisse une forme pour l’attraper et la lancer. Appui long pour la poser." },
  { title: "Ajouter", text: "Un mot, une goutte ou une mascotte. Plus → Décor choisit le lieu et l’heure." },
];

type HelpMode = "closed" | "compact" | "full";

export function mountHelp(options: HelpOptions = {}): HelpHandle {
  const storage = options.storage;
  const isMobile = options.isMobile ?? (() => window.matchMedia("(max-width: 800px)").matches);

  const element = el("aside", "help-card");
  element.dataset.testid = "help-card";
  element.dataset.mode = "closed";
  element.setAttribute("role", "note");
  element.setAttribute("aria-labelledby", "jelly-help-title");
  element.style.pointerEvents = "auto";

  const title = el("h2", undefined, "Pour commencer");
  title.id = "jelly-help-title";

  const compact = el("ul", "help-list help-compact");
  compact.dataset.testid = "help-compact";
  for (const item of isMobile() ? WELCOME_TOUCH : WELCOME) {
    const row = el("li");
    row.append(el("strong", undefined, item.title), el("span", undefined, ` · ${item.text}`));
    compact.append(row);
  }

  const list = el("ul", "help-list help-full");
  list.dataset.testid = "help-full";
  const rows = new Map<string, HTMLLIElement>();
  const developer = options.developer === true;
  for (const item of HELP_ITEMS) {
    // Engine wording is a developer tool; players keep the gestures and the limits.
    if (!developer && (item.id === "engine" || item.id === "laboratory")) continue;
    const row = el("li");
    if (item.id) {
      row.dataset.testid = `help-${item.id}`;
      rows.set(item.id, row);
    }
    row.append(el("strong", undefined, item.title), el("span", undefined, ` · ${item.text}`));
    list.append(row);
  }

  const actions = el("div", "help-actions");
  const expand = el("button", "chrome-button help-expand", "Aide complète");
  expand.type = "button";
  expand.dataset.testid = "help-expand";
  const dismiss = el("button", "chrome-button help-dismiss", "Fermer");
  dismiss.type = "button";
  dismiss.dataset.testid = "help-dismiss";
  actions.append(expand, dismiss);
  const devRow = el("label", "help-dev");
  devRow.dataset.testid = "help-dev";
  const devSwitch = el("button", "help-dev-switch");
  devSwitch.type = "button";
  devSwitch.dataset.testid = "dev-mode-toggle";
  devSwitch.setAttribute("role", "switch");
  devSwitch.setAttribute("aria-checked", String(developer));
  devSwitch.setAttribute("aria-label", "Outils de développement");
  const devText = el("span", "control-hint", "Outils de développement");
  devText.dataset.testid = "help-dev-text";
  devRow.append(devText, devSwitch);
  devSwitch.addEventListener("click", () => {
    if (!options.onDeveloperToggle) return;
    if (!options.onDeveloperToggle(!developer)) {
      devText.textContent = "Outils de développement · indisponible dans cette fenêtre";
      devSwitch.disabled = true;
    }
  });
  element.append(title, compact, list, devRow, actions);

  let mode: HelpMode = "closed";
  let disposed = false;
  let laboratory = options.laboratory ?? true;
  let returnFocus: HTMLElement | null = null;

  function paintLaboratory(): void {
    const lab = rows.get("laboratory");
    if (!lab) return;
    lab.hidden = !laboratory;
    lab.inert = !laboratory;
  }

  function hideBlock(node: HTMLElement, hidden: boolean): void {
    node.hidden = hidden;
    node.inert = hidden;
  }

  function publishFrame(): void {
    window.dispatchEvent(new Event("resize"));
  }

  function focusDismiss(): void {
    if (mode === "closed" || disposed || !element.isConnected || isMobile()) return;
    dismiss.focus({ preventScroll: true });
  }

  function present(next: HelpMode, persistDismiss = false, focus = false): void {
    if (disposed) return;
    mode = next;
    const open = next !== "closed";
    element.hidden = !open;
    element.inert = !open;
    element.dataset.mode = next;
    title.textContent = next === "full" ? "Gestes et limites" : "Pour commencer";
    hideBlock(compact, next !== "compact");
    hideBlock(list, next !== "full");
    hideBlock(devRow, next !== "full" || !options.onDeveloperToggle);
    hideBlock(expand, next !== "compact");
    if (!open && persistDismiss) persist(storage);
    if (open && focus) focusDismiss();
    else if (!open) {
      const back = returnFocus;
      returnFocus = null;
      const active = document.activeElement;
      if (back?.isConnected && !element.contains(back)) back.focus({ preventScroll: true });
      else if (active instanceof HTMLElement && element.contains(active)) active.blur();
    }
    publishFrame();
  }

  const onDismiss = (): void => {
    present("closed", true);
  };
  dismiss.addEventListener("click", onDismiss);
  expand.addEventListener("click", () => {
    present("full", false, true);
  });

  const onKey = (event: KeyboardEvent): void => {
    if (mode === "closed" || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    present("closed", true);
  };
  element.addEventListener("keydown", onKey);

  paintLaboratory();
  present(remember(storage) ? "closed" : "compact");

  return {
    element,
    open(trigger?: HTMLElement) {
      if (trigger && !element.contains(trigger)) returnFocus = trigger;
      present("full", false, true);
    },
    close() {
      present("closed", true);
    },
    isOpen() {
      return mode !== "closed";
    },
    attach() {
      /* L’accueil compact ne prend pas le focus. */
    },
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
