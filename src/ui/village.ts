import { el, createButton, bindSceneIsolation } from "./controls.ts";
import type { VillageStore } from "#save/store.ts";
import type { SceneDocument } from "../app/types.ts";
import { ITEMS, itemName } from "#sim/items.ts";
import { CRITTERS } from "#sim/critters.ts";
import { plantOf, PLANT_IDS, FLOWERS } from "#sim/plants.ts";
import { MUSEUM_ROOMS, exhibited, type MuseumKind } from "#sim/museum.ts";
import { pocketsPage, pocketNext, panelGamepad, type PocketPorts } from "./pockets.ts";
import { conversationLine } from "./conversation.ts";
import "./conversation.css";
import { toolWheel, wheelNext, wheelGamepad } from "./tool-wheel.ts";
import { heldTool, ownedTools } from "#sim/tools.ts";
import "./tool-wheel.css";
import "./village.css";
import { herbariumPage, leafDrawing } from "./herbarium.ts";
import { itemPortrait } from "./item-icons.ts";
import type { PralineLeafId } from "#sim/herbarium.ts";
import { villageSeason } from "#sim/herbarium.ts";
import { frostPage, crystalDrawing } from "./frost.ts";
import { matchFrost, type FrostPattern } from "#sim/frost.ts";

export type VillageChoice = {
  label: string;
  run: () => void | Promise<unknown>;
  disabled?: boolean;
  item?: string;
  testid?: string;
};
export type VillageUiPorts = PocketPorts & {
  importSave?: (text: string) => Promise<boolean>;
  action?: () => void;
  mail?: () => void;
  onClose?: () => void;
  onOpen?: () => void;
  installed?: () => { id: string; name: string }[];
  range?: (id: string) => void;
  exploring?: () => boolean;
  key?: (e: KeyboardEvent) => boolean;
};
export function mountVillage(root: HTMLElement, store: VillageStore, ports: VillageUiPorts = {}) {
  let snapshot = store.snapshot;
  const dayFormat = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }),
    timeFormat = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const portrait = itemPortrait;
  const element = el("aside", "village-banner");
  element.dataset.jellyUi = "true";
  element.dataset.testid = "village-banner";
  const date = el("span"),
    nuggets = el("span");
  nuggets.dataset.testid = "village-nuggets";
  // The save cannot be written (unreadable, blocked, from a newer build or changed by another page): play goes on, the banner says so.
  const unsaved = el("span", "village-unsaved");
  unsaved.dataset.testid = "village-unsaved";
  unsaved.textContent = "Non sauvegardé";
  unsaved.setAttribute("role", "status");
  unsaved.hidden = true;
  const pockets = createButton("Poches", () => open("pockets"));
  pockets.dataset.testid = "village-pockets";
  const tools = createButton("Outils", () => open("tools"));
  tools.dataset.testid = "village-tools";
  tools.title = "O : outils · LB à la manette";
  const book = createButton("Bonbonthèque", () => open("collection"));
  book.dataset.testid = "village-collection";
  const mail = createButton("Courrier", () => ports.mail?.());
  mail.dataset.testid = "village-mail";
  const notebook = createButton("Carnet", () => open(villageSeason(snapshot.day) === "frost" ? "frost" : "herbarium"));
  notebook.dataset.testid = "village-herbarium";
  element.append(date, nuggets, unsaved, pockets, tools, notebook, book, mail);
  root.append(element);
  const preferences = () => {
    const volume = snapshot.ambience ?? (matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.05);
    custom = {
      title: "Mon village",
      text:
        (store.elsewhere
          ? "Ton village a changé dans un autre onglet. Recharge cette page pour le retrouver : ce que tu fais ici n’est plus enregistré.\n\n"
          : store.available
            ? ""
            : "Ton village n’est pas enregistré dans ce navigateur pour l’instant. Exporte ta sauvegarde pour garder cette partie.\n\n") +
        "E ou Entrée : Action · I : Poches · R : tourner pendant la pose. L’heure réelle se règle dans Décor.",
      choices: [
        { label: "Bonbonthèque", run: () => open("collection") },
        { label: "Lire le courrier", run: () => ports.mail?.() },
        {
          label: `Moins de réflexes : ${snapshot.lessReflex ? "oui" : "non"}`,
          run: () => {
            store.change((s) => {
              s.lessReflex = !s.lessReflex;
            });
            preferences();
          },
        },
        {
          label: `Ambiance : ${volume === 0 ? "muet" : volume === 0.05 ? "doux" : "présent"}`,
          run: () => {
            store.change((s) => {
              s.ambience = volume === 0 ? 0.05 : volume === 0.05 ? 0.12 : 0;
            });
            preferences();
          },
        },
        { label: "Exporter ma sauvegarde", testid: "village-export", run: exportSave },
        { label: "Importer une sauvegarde…", testid: "village-import", run: importSave },
      ],
    };
    open("custom");
  };
  /** The save as a file: to keep, or to carry the village to another browser. */
  const exportSave = () => {
    const url = URL.createObjectURL(new Blob([store.exportText()], { type: "application/json" })),
      link = el("a");
    link.href = url;
    link.download = `village-bonbon-${snapshot.day}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    custom = {
      title: "Sauvegarde exportée",
      text: `Le fichier village-bonbon-${snapshot.day}.json contient tout ton village. Importe-le ici ou dans un autre navigateur pour le retrouver.`,
      choices: [{ label: "Retour", run: preferences }],
    };
    open("custom");
  };
  const importSave = () => {
    const input = el("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      const text = await file.text();
      custom = {
        title: "Remplacer ton village ?",
        text: "Pépites, poches, amitiés, carnet et courrier seront remplacés par ceux du fichier. Exporte d'abord ta sauvegarde si tu veux la garder.",
        choices: [
          {
            label: "Remplacer",
            testid: "village-import-confirm",
            run: async () => {
              custom = { title: "Import en cours…", text: "Ton village arrive depuis le fichier.", choices: [] };
              open("custom");
              try {
                const saved = ports.importSave ? await ports.importSave(text) : (store.importText(text), true);
                custom = saved
                  ? {
                      title: "Village importé",
                      text: "Ton village est revenu tel qu'il était dans le fichier.",
                      choices: [{ label: "Retour", run: preferences }],
                    }
                  : {
                      title: "Village importé, non enregistré",
                      text: "Ton village est en place, mais ce navigateur n'a pas pu l'enregistrer. Exporte ta sauvegarde pour la garder.",
                      choices: [{ label: "Retour", run: preferences }],
                    };
              } catch (error) {
                custom = {
                  title: "Import impossible",
                  text: `${error instanceof Error ? error.message : String(error)} Ton village n'a pas changé.`,
                  choices: [{ label: "Retour", run: preferences }],
                };
              }
              open("custom");
            },
          },
          { label: "Annuler", run: preferences },
        ],
      };
      open("custom");
    });
    input.click();
  };

  const options = createButton("Village", preferences);
  options.dataset.testid = "village-options";
  element.append(options);
  const panel = el("section", "village-panel");
  panel.dataset.jellyUi = "true";
  panel.dataset.testid = "village-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-label", "Poches");
  panel.hidden = true;
  root.append(panel);
  const prompt = el("div", "village-target");
  prompt.dataset.testid = "village-target";
  prompt.hidden = true;
  root.append(prompt);
  let tab: "pockets" | "collection" | "custom" | "herbarium" | "frost" | "tools" = "pockets",
    returnFocus: HTMLElement | null = null,
    frostMessage = "";
  let selectedPocket = 0,
    pocketView: ReturnType<typeof pocketsPage> | null = null;
  const menuPad = panelGamepad();
  let wheelFocus = "empty";
  const shoulder = wheelGamepad();
  const focusWheel = () =>
    panel.querySelector<HTMLButtonElement>(`[data-wheel-tool="${wheelFocus}"]`)?.focus({ preventScroll: true });
  const tabButtons = () => [
    ...panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled):not([hidden]):not([tabindex="-1"])'),
  ];
  const focusPocket = (index: number, actions = false) => {
    const slot = panel.querySelector<HTMLButtonElement>(`.pocket-slot[data-slot="${index}"]`),
      target =
        (actions ? panel.querySelector<HTMLButtonElement>(".pocket-actions button:not(:disabled)") : null) ?? slot;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  /** The Bonbonthèque's rooms: found items, the museum's three families, and the shells, which are only noted. */
  let room: "items" | MuseumKind | "shell" | "plants" = "items";
  let custom: {
    title: string;
    text: string;
    choices: VillageChoice[];
    leaf?: PralineLeafId;
    crystal?: FrostPattern;
    conversation?: boolean;
    voice?: (from: number, to: number) => void;
  } = { title: "", text: "", choices: [] };
  let conversationView: ReturnType<typeof conversationLine> | null = null,
    conversationFor: object | null = null;
  const clearConversation = () => {
    conversationView?.dispose();
    conversationView = null;
    conversationFor = null;
  };
  let bubbleWidth = 0,
    bubbleHeight = 0,
    anchorX: number | undefined,
    anchorY: number | undefined;
  const placeConversation = () => {
    if (!panel.classList.contains("village-conversation")) return;
    const width = bubbleWidth || Math.min(420, innerWidth - 24),
      height = bubbleHeight || 300,
      x = anchorX ?? innerWidth / 2,
      y = anchorY ?? innerHeight * 0.65;
    const above = y - 24,
      below = innerHeight - y - 24,
      under = above < 200 && below > above;
    panel.classList.toggle("conversation-below", under);
    panel.style.setProperty(
      "--conversation-room",
      `${Math.max(144, Math.min(innerHeight - 24, under ? below : above))}px`,
    );
    const left = Math.max(12, Math.min(innerWidth - width - 12, x - width / 2)),
      top = Math.max(12, Math.min(innerHeight - height - 12, under ? y + 12 : y - height - 12));
    panel.style.setProperty("--conversation-x", `${left}px`);
    panel.style.setProperty("--conversation-y", `${top}px`);
    panel.style.setProperty("--conversation-tail", `${Math.max(20, Math.min(width - 20, x - left))}px`);
  };
  const panelLayout = new ResizeObserver(() => {
    const box = panel.getBoundingClientRect();
    bubbleWidth = box.width;
    bubbleHeight = box.height;
    placeConversation();
  });
  panelLayout.observe(panel);
  const inert = new Map<HTMLElement, boolean>();
  function restoreInert() {
    for (const [node, value] of inert) node.inert = value;
    inert.clear();
  }
  function paint(keepFocus = true) {
    if (panel.hidden) return;
    pocketView = null;
    const s = snapshot,
      focused =
        keepFocus && panel.contains(document.activeElement)
          ? (document.activeElement as HTMLElement).dataset.testid
          : null;
    const talking = tab === "custom" && !!custom.conversation;
    panel.classList.toggle("village-conversation", talking);
    panel.classList.remove("village-anchored");
    if (!talking) {
      clearConversation();
      panel.removeAttribute("tabindex");
    }
    const close = createButton("Fermer", () => shut());
    close.dataset.testid = "village-close";
    const restoreFocus = () => {
      if (!keepFocus) return;
      if (focused)
        panel.querySelector<HTMLElement>(`[data-testid="${focused}"]:not(:disabled)`)?.focus({ preventScroll: true });
      if (!panel.contains(document.activeElement)) {
        if (tab === "pockets") focusPocket(selectedPocket);
        else if (tab === "tools") focusWheel();
        else close.focus({ preventScroll: true });
      }
    };
    if (tab === "herbarium" || tab === "frost") {
      const nav = el("nav", "notebook-nav");
      nav.setAttribute("aria-label", "Promenades du carnet");
      for (const [id, label, target] of [
        ["praline", "Praliné", "herbarium"],
        ["frost", "Givre", "frost"],
      ] as const) {
        const b = createButton(label, () => open(target));
        b.dataset.testid = `notebook-${id}`;
        b.setAttribute("aria-pressed", String(tab === target));
        nav.append(b);
      }
      const page =
        tab === "herbarium"
          ? herbariumPage(s, () => {
              store.change((s) => {
                s.herbarium.started = true;
              });
              store.flush();
            })
          : frostPage(
              s,
              (active) => {
                frostMessage = "";
                store.change((s) => {
                  s.frost.replay = active;
                });
                store.flush();
              },
              (a, b) => {
                let matched = false;
                store.change((s) => {
                  matched = matchFrost(s, a, b);
                });
                frostMessage = matched
                  ? "Les deux étoiles correspondent. Retrouve leur lumière au salon de thé."
                  : "Regarde les branches : l'une a quatre branches et un losange, l'autre en a six. Essaie une autre fenêtre, tes observations sont conservées.";
                store.flush();
                paint();
              },
              frostMessage,
            );
      panel.replaceChildren(
        el("h2", undefined, tab === "frost" ? "Promenade du givre" : "Herbier de praliné"),
        close,
        nav,
        page,
      );
      restoreFocus();
      return;
    }
    if (tab === "custom") {
      if (custom.conversation) {
        if (conversationFor !== custom) {
          clearConversation();
          conversationFor = custom;
          conversationView = conversationLine(
            custom.text,
            custom.choices,
            () => panel.focus({ preventScroll: true }),
            custom.voice,
          );
        }
        const header = el("div", "conversation-header");
        header.append(el("h2", undefined, custom.title), close);
        panel.replaceChildren(header, conversationView!.element);
        restoreFocus();
        placeConversation();
        return;
      }
      panel.replaceChildren(el("h2", undefined, custom.title), close, el("p", "village-dialogue", custom.text));
      if (custom.leaf) panel.append(leafDrawing([custom.leaf]));
      if (custom.crystal) panel.append(crystalDrawing(custom.crystal));
      custom.choices.forEach((choice, i) => {
        const b = createButton(choice.label, choice.run);
        b.dataset.testid = choice.testid ?? `village-choice-${i}`;
        b.disabled = !!choice.disabled;
        const image = choice.item ? portrait(choice.item) : null;
        if (image) b.prepend(image);
        panel.append(b);
      });
      restoreFocus();
      return;
    }
    if (tab === "collection") {
      const hall = MUSEUM_ROOMS.find((r) => r.kind === room),
        species = room === "items" ? [] : CRITTERS.filter((c) => c.kind === room);
      const count =
        room === "items"
          ? `${ITEMS.filter((i) => s.collection[i.id]).length} / ${ITEMS.length}`
          : room === "plants"
            ? `${PLANT_IDS.filter((id) => s.collection[id]).length} / ${PLANT_IDS.length}`
            : hall
              ? `${exhibited(s, hall.kind)} exposé${exhibited(s, hall.kind) > 1 ? "s" : ""} / ${species.length}`
              : `${species.filter((c) => s.collection[c.id]).length} / ${species.length}`;
      const nav = el("nav", "notebook-nav");
      nav.setAttribute("aria-label", "Salles de la Bonbonthèque");
      for (const [id, label] of [
        ["items", "Objets"],
        ["fish", "Poissons"],
        ["bug", "Insectes"],
        ["fossil", "Fossiles"],
        ["shell", "Coquillages"],
        ["plants", "Plantes"],
      ] as const) {
        const b = createButton(label, () => {
          room = id;
          paint();
        });
        b.dataset.testid = `collection-${id}`;
        b.setAttribute("aria-pressed", String(room === id));
        nav.append(b);
      }
      panel.replaceChildren(
        el(
          "h2",
          undefined,
          `Bonbonthèque · ${hall?.name ?? (room === "items" ? "Objets" : room === "plants" ? "Plantes" : "Coquillages")} · ${count}`,
        ),
        close,
        nav,
      );
      if (hall) panel.append(el("p", "village-dialogue", hall.description));
      const list = el("div", "village-grid");
      list.dataset.testid = "collection-room";
      if (room === "items" || room === "plants")
        for (const { id, name, description } of room === "items"
          ? ITEMS
          : PLANT_IDS.map((id) => ({
              id,
              name: itemName(id),
              description: FLOWERS.species.find((p) => p.id === plantOf(id)!.species)!.description,
            }))) {
          const row = el("article", "village-item");
          row.dataset.item = id;
          const image = s.collection[id] ? portrait(id) : null;
          if (image) row.append(image);
          row.append(
            el("strong", undefined, s.collection[id] ? name : "À découvrir"),
            el("p", undefined, s.collection[id] ? description : ""),
          );
          if (s.collection[id]) row.append(el("small", undefined, `Trouvé le ${s.collection[id]}`));
          list.append(row);
        }
      else
        for (const { id, name, description } of species) {
          const found = s.collection[id],
            given = s.museum.donated[id],
            row = el("article", "village-item");
          row.dataset.species = id;
          if (given) row.dataset.exhibited = given;
          const image = found ? portrait(id) : null;
          if (image) row.append(image);
          row.append(
            el("strong", undefined, found ? name : "À découvrir"),
            el("p", undefined, found ? description : ""),
          );
          if (found) row.append(el("small", undefined, `Trouvé le ${found}`));
          if (given) row.append(el("small", undefined, `Exposé depuis le ${given}`));
          list.append(row);
        }
      panel.append(list);
      restoreFocus();
      return;
    }
    if (tab === "tools") {
      if (!["empty", ...ownedTools(s)].includes(wheelFocus)) wheelFocus = "empty";
      const header = el("div", "pocket-header");
      header.append(el("h2", undefined, "Outils"), close);
      panel.replaceChildren(
        header,
        toolWheel(s, wheelFocus, (tool) => ports.hold?.(tool)),
        el(
          "p",
          "pocket-key-hint",
          "Flèches : choisir · Entrée ou A : tenir · Échap ou B : fermer. O ou LB : ouvrir les outils.",
        ),
      );
      if (!ownedTools(s).length)
        panel.append(el("p", undefined, "Tes outils apparaîtront ici quand tu en garderas dans tes poches."));
      restoreFocus();
      return;
    }
    const title = el("h2", undefined, `Poches · ${s.pockets.length} / 20`),
      header = el("div", "pocket-header");
    header.append(title, close);
    pocketView = pocketsPage(s, selectedPocket, ports, (index, actions) => {
      selectedPocket = index;
      paint(false);
      focusPocket(index, actions);
    });
    panel.replaceChildren(header, pocketView.element);
    for (const installed of ports.installed?.() ?? [])
      panel.append(createButton(`Ranger · ${installed.name}`, () => ports.range?.(installed.id)));
    restoreFocus();
  }

  function open(which: typeof tab) {
    const opening = panel.hidden,
      changed = tab !== which;
    if (opening) {
      returnFocus =
        document.activeElement instanceof HTMLElement && document.activeElement !== document.body
          ? document.activeElement
          : which === "pockets"
            ? pockets
            : which === "tools"
              ? tools
              : options;
      ports.onOpen?.();
      for (const node of [...root.children, document.querySelector("#viewport")])
        if (node instanceof HTMLElement && node !== panel) {
          inert.set(node, node.inert);
          node.inert = true;
        }
    }
    if (which === "tools") wheelFocus = heldTool(snapshot) ?? "empty";
    tab = which;
    panel.hidden = false;
    panel.setAttribute(
      "aria-label",
      which === "custom"
        ? custom.title
        : which === "pockets"
          ? "Poches"
          : which === "tools"
            ? "Outils"
            : which === "herbarium"
              ? "Herbier de praliné"
              : which === "frost"
                ? "Promenade du givre"
                : "Bonbonthèque",
    );
    if (opening || changed) panel.scrollTop = 0;
    paint(!opening && !changed && which !== "pockets" && !custom.conversation);
    if (conversationView) {
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
    } else if (which === "tools") focusWheel();
    else if (which === "pockets" && opening) focusPocket(selectedPocket);
    else if (!panel.contains(document.activeElement)) panel.querySelector<HTMLButtonElement>("button")?.focus();
  }

  function shut() {
    panel.hidden = true;
    clearConversation();
    restoreInert();
    ports.onClose?.();
    returnFocus?.focus({ preventScroll: true });
  }
  const stopPanel = bindSceneIsolation(panel),
    unsubscribe = store.subscribe(() => {
      snapshot = store.snapshot;
      paint();
    });
  const keys = (e: KeyboardEvent) => {
    if (element.hidden || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!panel.hidden && e.repeat && ["Enter", "e", "E", " "].includes(e.key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (ports.key?.(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (!panel.hidden) {
      if (conversationView?.writing && ["Enter", "e", "E", " "].includes(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        conversationView.finish();
        return;
      }
      const active = document.activeElement;
      if (conversationView && active === panel) {
        const choices = [
            ...panel.querySelectorAll<HTMLButtonElement>(".conversation-choices button:not(:disabled):not([hidden])"),
          ],
          first = choices[0] ?? panel.querySelector<HTMLButtonElement>("[data-testid=conversation-skip]:not([hidden])");
        if (["e", "E", "Enter", " "].includes(e.key)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          first?.click();
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          e.stopImmediatePropagation();
          (e.key === "ArrowUp" ? (choices.at(-1) ?? first) : first)?.focus();
          return;
        }
      }
      if (tab === "tools" && active instanceof HTMLButtonElement && active.dataset.wheelTool) {
        const next = wheelNext(active.dataset.wheelTool, e.key, ownedTools(snapshot));
        if (next !== null) {
          e.preventDefault();
          e.stopImmediatePropagation();
          wheelFocus = next;
          paint(false);
          focusWheel();
          return;
        }
      }
      if (
        conversationView &&
        active instanceof HTMLButtonElement &&
        active.parentElement?.classList.contains("conversation-choices") &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)
      ) {
        const buttons = [
            ...panel.querySelectorAll<HTMLButtonElement>(".conversation-choices button:not(:disabled):not([hidden])"),
          ],
          i = buttons.indexOf(active),
          last = buttons.length - 1;
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : e.key === "ArrowLeft"
                ? Math.max(i - (i % 2), i - 1)
                : e.key === "ArrowRight"
                  ? Math.min(last, i - (i % 2) + 1, i + 1)
                  : Math.max(0, Math.min(last, i + (e.key === "ArrowUp" ? -2 : 2)));
        e.preventDefault();
        e.stopImmediatePropagation();
        buttons[next]?.focus();
        return;
      }
      if (tab === "pockets" && active instanceof HTMLButtonElement && active.classList.contains("pocket-slot")) {
        const next = pocketNext(Number(active.dataset.slot), e.key);
        if (next !== null) {
          e.preventDefault();
          e.stopImmediatePropagation();
          selectedPocket = next;
          paint(false);
          focusPocket(next);
          return;
        }
      }
      if (e.key.toLowerCase() === "e" && active instanceof HTMLButtonElement && panel.contains(active)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) active.click();
        return;
      }
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        const buttons = tabButtons();
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? buttons.length - 1
              : (i + (e.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length;
        e.preventDefault();
        e.stopImmediatePropagation();
        buttons[next]?.focus();
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        shut();
      }
      if (e.key === "Tab") {
        const buttons = tabButtons(),
          n = buttons.indexOf(document.activeElement as HTMLButtonElement),
          next =
            n < 0
              ? e.shiftKey
                ? buttons.length - 1
                : 0
              : (n + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        e.preventDefault();
        e.stopImmediatePropagation();
        buttons[next]?.focus();
      }
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest("input,textarea,select,[contenteditable=true],[role=dialog]")) return;
    // Returning from the notebook focuses its banner button. E and I still belong to play;
    // Enter keeps the native button action, and other panels keep their own shortcuts.
    const button = target.closest("button");
    if (button && (!element.contains(button) || e.key === "Enter")) return;
    if (e.key.toLowerCase() === "i") {
      e.preventDefault();
      e.stopImmediatePropagation();
      open("pockets");
    } else if (e.key.toLowerCase() === "o" && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      open("tools");
    } else if ((e.key.toLowerCase() === "e" || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      ports.action?.();
    }
  };
  window.addEventListener("keydown", keys, true);
  const isolate = bindSceneIsolation(element);
  const toolbar = root.querySelector<HTMLElement>("[data-testid=chrome-toolbar]");
  const placeBanner = () => {
    if (toolbar) element.style.top = `${Math.ceil(toolbar.getBoundingClientRect().bottom) + 8}px`;
  };
  const resizeObserver = new ResizeObserver(placeBanner);
  if (toolbar) resizeObserver.observe(toolbar);
  window.addEventListener("resize", placeBanner);
  placeBanner();
  let promptKey = "";
  let previousNuggets = store.snapshot.nuggets;
  let dateStamp = "";
  return {
    element,
    render(doc: Readonly<SceneDocument>, live: boolean) {
      element.hidden = !live || doc.floor !== "town" || !doc.objects.some((o) => o.villager);
      if (element.hidden) {
        shoulder();
        menuPad(false);
        if (!panel.hidden) shut();
        prompt.hidden = true;
        return;
      }
      if (shoulder() && ports.exploring?.()) {
        if (panel.hidden) open("tools");
        else if (tab === "tools") shut();
      }
      const direction = menuPad(!panel.hidden);
      if (direction)
        (document.activeElement ?? document.body).dispatchEvent(
          new KeyboardEvent("keydown", { key: direction, bubbles: true, cancelable: true }),
        );
      if (!panel.hidden && tab === "pockets") pocketView?.refresh();
      const s = snapshot,
        now = new Date(),
        stamp = `${s.day}:${s.realTime}:${now.getHours()}:${now.getMinutes()}`;
      if (stamp !== dateStamp) {
        dateStamp = stamp;
        date.textContent =
          dayFormat.format(new Date(`${s.day}T12:00:00`)) + (s.realTime ? ` · ${timeFormat.format(now)}` : "");
      }
      if (nuggets.textContent !== `${s.nuggets} pépites`) nuggets.textContent = `${s.nuggets} pépites`;
      if (s.nuggets !== previousNuggets) {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
          nuggets.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], {
            duration: 180,
          });
        previousNuggets = s.nuggets;
      }
      if (unsaved.hidden !== store.available) unsaved.hidden = store.available;
      const unsavedText = store.elsewhere ? "Modifié dans un autre onglet" : "Non sauvegardé";
      if (unsaved.textContent !== unsavedText) unsaved.textContent = unsavedText;
      element.dataset.day = s.day;
    },
    target(label: string | null, x = 0, y = 0, tool?: string) {
      prompt.hidden = !label;
      const key = `${label ?? ""}:${tool ?? ""}`;
      if (key !== promptKey) {
        promptKey = key;
        const caption = el("span", undefined, label ?? ""),
          image = tool ? itemPortrait(tool) : null;
        prompt.replaceChildren(...(image ? [image, caption] : [caption]));
      }
      prompt.style.left = `${x}px`;
      prompt.style.top = `${y}px`;
    },
    isOpen: () => !panel.hidden,
    isNotebook: () => tab === "herbarium" || tab === "frost",
    notebook: (walk: "praline" | "frost" = "praline") => open(walk === "frost" ? "frost" : "herbarium"),
    /** The Bonbonthèque open on one of its rooms, as the museum's keeper shows it. */
    collection: (which: typeof room = room) => {
      room = which;
      open("collection");
    },
    show(title: string, text: string, choices: VillageChoice[], leaf?: PralineLeafId, crystal?: FrostPattern) {
      custom = { title, text, choices, leaf, crystal };
      open("custom");
    },
    /** `voice` follows the line as it writes itself, for the speaker's babble. */
    talk(title: string, text: string, choices: VillageChoice[], voice?: (from: number, to: number) => void) {
      custom = { title, text, choices, conversation: true, voice };
      open("custom");
    },
    anchor(x?: number, y?: number) {
      anchorX = x;
      anchorY = y;
      placeConversation();
    },
    close() {
      if (panel.hidden) return false;
      shut();
      return true;
    },
    dispose() {
      clearConversation();
      panelLayout.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", placeBanner);
      restoreInert();
      unsubscribe();
      window.removeEventListener("keydown", keys, true);
      stopPanel();
      isolate();
      element.remove();
      panel.remove();
      prompt.remove();
      store.flush();
    },
  };
}
