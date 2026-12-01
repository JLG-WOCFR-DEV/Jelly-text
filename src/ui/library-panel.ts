import {
  LibraryError,
  type AppCommand,
  type AppState,
  type CommandResult,
  type JellyApp,
  type SceneLibrary,
  type SceneSummary,
} from "../app/index.ts";
import { createButton, el, labeled } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";
import type { StudioStorageLock } from "./save-dialog.ts";

export type LibraryPanelOptions = {
  library: SceneLibrary;
  lock: StudioStorageLock;
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  onLoaded?: () => void;
  onSaveRequest?: () => void;
};

export type LibraryPanelHandle = {
  element: HTMLElement;
  refresh(): Promise<void>;
  dispose(): void;
  render(state: Readonly<AppState>): void;
};

type Recovery = { recoveryId: string; name: string };

function formatModified(value: number): string {
  try {
    return new Date(value).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return String(value);
  }
}

function matchesName(name: string, query: string): boolean {
  if (!query) return true;
  return name.toLocaleLowerCase("fr-FR").includes(query);
}

export function mountLibraryPanel(app: JellyApp, options: LibraryPanelOptions): LibraryPanelHandle {
  const { library, lock, run, onError, extraBusy, onLoaded, onSaveRequest } = options;

  const element = el("div", "library-panel");
  element.dataset.testid = "library-panel";

  const filter = el("input");
  filter.type = "search";
  filter.dataset.testid = "library-filter";
  filter.setAttribute("autocomplete", "off");
  filter.setAttribute("aria-controls", "jelly-library-list");
  const filterField = labeled("Filtrer par nom", filter);

  const status = el("p", "control-hint");
  status.dataset.testid = "library-status";
  status.id = "jelly-library-status";
  status.setAttribute("role", "status");
  filter.setAttribute("aria-describedby", status.id);

  const warnings = el("ul", "library-warnings");
  warnings.dataset.testid = "library-warnings";
  warnings.hidden = true;

  const empty = el("div", "library-empty");
  empty.dataset.testid = "library-empty";
  const saveEmpty = createButton("Enregistrer cette composition", () => onSaveRequest?.(), onError);
  saveEmpty.dataset.testid = "library-save-empty";
  empty.append(saveEmpty);

  const noMatch = el("p", "control-hint library-nomatch", "Aucune composition ne correspond à ce filtre.");
  noMatch.dataset.testid = "library-nomatch";
  noMatch.hidden = true;

  const recover = el("div", "library-recover");
  recover.dataset.testid = "library-recover";
  recover.hidden = true;

  const list = el("ul", "library-list");
  list.id = "jelly-library-list";
  list.dataset.testid = "library-list";

  element.append(filterField, status, warnings, empty, noMatch, recover, list);

  const thumbnailUrls = new Set<string>();
  const recoveries: Recovery[] = [];
  let items: SceneSummary[] = [];
  let listingWarnings: { id: string; message: string }[] = [];
  let listError: string | null = null;
  let disposed = false;
  let listingBusy = false;
  let stopLock: (() => void) | undefined;
  let focusAfterLock: HTMLElement | null | undefined;

  const revokeThumbnails = (): void => {
    for (const url of thumbnailUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore missing URL API */
      }
    }
    thumbnailUrls.clear();
  };

  const thumbnailSrc = (blob: Blob): string | null => {
    if (typeof URL.createObjectURL !== "function") return null;
    try {
      const url = URL.createObjectURL(blob);
      thumbnailUrls.add(url);
      return url;
    } catch {
      return null;
    }
  };

  const isBusy = (state = app.getState()): boolean =>
    state.simulation.status === "busy" || !!extraBusy?.() || lock.busy() || listingBusy;

  const paintAvailability = (state = app.getState()): void => {
    if (disposed) return;
    const busy = isBusy(state);
    const canLoad = app.getCapabilities().commands.includes("loadScene");
    updateControlAvailability(saveEmpty, !busy);
    for (const open of list.querySelectorAll<HTMLButtonElement>('[data-testid="library-open"]')) {
      open.title = canLoad ? "Ouvrir cette composition." : "Le moteur ne peut pas charger une scène.";
      updateControlAvailability(open, !busy && canLoad);
    }
    for (const control of list.querySelectorAll<HTMLButtonElement | HTMLInputElement>(
      '[data-testid="library-rename"], [data-testid="library-rename-submit"], [data-testid="library-duplicate"], [data-testid="library-remove"]',
    )) {
      updateControlAvailability(control, !busy);
    }
    for (const undo of recover.querySelectorAll<HTMLButtonElement>('[data-testid="library-undo"]')) {
      updateControlAvailability(undo, !busy);
    }
  };

  const paintRecover = (): void => {
    recover.replaceChildren();
    for (const recovery of recoveries) {
      const row = el("div", "library-recover-row");
      row.append(el("p", "control-hint", `« ${recovery.name} » a été retirée de la bibliothèque.`));
      const undo = createButton(
        "Annuler la suppression",
        () => {
          void undoRemove(undo.dataset.recoveryId ?? recovery.recoveryId);
        },
        onError,
      );
      undo.dataset.testid = "library-undo";
      undo.dataset.recoveryId = recovery.recoveryId;
      undo.setAttribute("aria-label", `Annuler la suppression de ${recovery.name}`);
      row.append(undo);
      recover.append(row);
    }
    recover.hidden = recoveries.length === 0;
  };

  const paintRows = (): void => {
    revokeThumbnails();
    list.replaceChildren();
    const query = filter.value.trim().toLocaleLowerCase("fr-FR");
    const visible = items.filter((item) => matchesName(item.name, query));
    for (const item of visible) {
      const row = el("li", "library-row");
      row.dataset.testid = "library-row";
      row.dataset.id = item.id;

      const media = el("div", "library-media");
      const src = item.thumbnail ? thumbnailSrc(item.thumbnail) : null;
      if (src) {
        const image = el("img", "library-thumb");
        image.src = src;
        image.alt = "";
        image.setAttribute("alt", "");
        image.dataset.testid = "library-thumb";
        media.append(image);
      } else {
        const placeholder = el("span", "library-thumb-placeholder");
        placeholder.dataset.testid = "library-thumb-placeholder";
        placeholder.setAttribute("aria-hidden", "true");
        media.append(placeholder);
      }

      const body = el("div", "library-row-body");
      const open = createButton(
        item.name,
        () => {
          void openItem(item.id);
        },
        onError,
      );
      open.classList.add("library-open");
      open.dataset.testid = "library-open";
      const meta = el("small", "control-hint", `${formatModified(item.modifiedAt)} · ${item.engine}`);
      const rename = el("input");
      rename.type = "text";
      rename.value = item.name;
      rename.maxLength = 120;
      rename.dataset.testid = "library-rename";
      rename.setAttribute("autocomplete", "off");
      rename.setAttribute("aria-label", `Nouveau nom de ${item.name}`);
      const actions = el("div", "library-row-actions");
      const renameButton = createButton(
        "Renommer",
        () => {
          void renameItem(item.id, rename.value);
        },
        onError,
      );
      renameButton.dataset.testid = "library-rename-submit";
      const duplicateButton = createButton(
        "Dupliquer",
        () => {
          void duplicateItem(item.id);
        },
        onError,
      );
      duplicateButton.dataset.testid = "library-duplicate";
      const removeButton = createButton(
        "Supprimer",
        () => {
          void removeItem(item.id, item.name);
        },
        onError,
      );
      removeButton.dataset.testid = "library-remove";
      actions.append(renameButton, duplicateButton, removeButton);
      body.append(open, meta, rename, actions);
      row.append(media, body);
      list.append(row);
    }

    const hasItems = items.length > 0;
    filterField.hidden = !hasItems;
    empty.hidden = hasItems || listError !== null;
    noMatch.hidden = !hasItems || visible.length > 0;
    list.hidden = visible.length === 0;

    if (listError) {
      status.textContent = listError;
    } else if (!hasItems) {
      status.textContent = "Aucune composition enregistrée.";
    } else {
      const count = `${items.length} composition${items.length > 1 ? "s" : ""}`;
      const shown =
        query && visible.length !== items.length ? ` · ${visible.length} affichée${visible.length > 1 ? "s" : ""}` : "";
      const broken = listingWarnings.length ? ` · ${listingWarnings.length} fichier(s) invalide(s)` : "";
      status.textContent = `${count}${shown}${broken}`;
    }
  };

  const paintWarnings = (): void => {
    warnings.replaceChildren();
    for (const warning of listingWarnings) {
      const item = el("li");
      item.dataset.testid = "library-warning";
      item.dataset.id = warning.id;
      item.textContent = warning.message;
      warnings.append(item);
    }
    warnings.hidden = listingWarnings.length === 0;
  };

  const paint = (): void => {
    if (disposed) return;
    paintWarnings();
    paintRows();
    paintRecover();
    paintAvailability();
  };

  const runLocked = (work: () => Promise<void>): void => {
    if (disposed || lock.busy() || extraBusy?.()) return;
    void lock
      .run(async () => {
        try {
          await work();
        } catch (error) {
          if (disposed) return;
          status.textContent =
            error instanceof LibraryError ? error.message : error instanceof Error ? error.message : String(error);
          if (!(error instanceof LibraryError)) onError?.(error);
        }
      })
      .then(() => {
        if (disposed) return;
        paintAvailability();
        if (focusAfterLock === undefined) return;
        const target = focusAfterLock;
        focusAfterLock = undefined;
        focusControl(target);
      });
  };

  const loadListing = async (): Promise<void> => {
    listingBusy = true;
    paintAvailability();
    try {
      const listing = await library.list();
      if (disposed) return;
      items = listing.items;
      listingWarnings = listing.warnings;
      listError = null;
      paint();
    } catch (error) {
      if (disposed) return;
      items = [];
      listingWarnings = [];
      listError =
        error instanceof LibraryError ? error.message : error instanceof Error ? error.message : String(error);
      paint();
    } finally {
      listingBusy = false;
      if (!disposed) paintAvailability();
    }
  };

  const focusControl = (node: HTMLElement | null | undefined): void => {
    if (disposed) return;
    if (node && !node.closest("[hidden]")) {
      node.focus({ focusVisible: true } as FocusOptions);
      return;
    }
    if (!filterField.hidden) {
      filter.focus({ focusVisible: true } as FocusOptions);
      return;
    }
    if (!empty.hidden) saveEmpty.focus({ focusVisible: true } as FocusOptions);
  };

  const refresh = async (): Promise<void> => {
    if (disposed) return;
    await loadListing();
  };

  const openItem = (id: string): void => {
    runLocked(async () => {
      const scene = await library.load(id);
      const result = await run({ type: "loadScene", scene });
      if (disposed) return;
      if (!result.ok) {
        status.textContent = result.message;
        return;
      }
      status.textContent = "Composition ouverte.";
      onLoaded?.();
    });
  };

  const renameItem = (id: string, name: string): void => {
    runLocked(async () => {
      await library.rename(id, name);
      await loadListing();
    });
  };

  const duplicateItem = (id: string): void => {
    runLocked(async () => {
      await library.duplicate(id);
      await loadListing();
    });
  };

  const removeItem = (id: string, name: string): void => {
    runLocked(async () => {
      const removed = await library.remove(id);
      recoveries.unshift({ recoveryId: removed.recoveryId, name });
      if (recoveries.length > 5) recoveries.pop();
      await loadListing();
      focusAfterLock =
        [...recover.querySelectorAll<HTMLButtonElement>('[data-testid="library-undo"]')].find(
          (button) => button.dataset.recoveryId === removed.recoveryId,
        ) ?? null;
    });
  };

  const undoRemove = (recoveryId: string): void => {
    runLocked(async () => {
      let error: unknown;
      let restored: SceneSummary | null = null;
      try {
        restored = await library.undoRemove(recoveryId);
      } catch (caught) {
        error = caught;
      }
      const index = recoveries.findIndex((item) => item.recoveryId === recoveryId);
      if (index >= 0) recoveries.splice(index, 1);
      await loadListing();
      if (error) {
        status.textContent =
          error instanceof LibraryError ? error.message : error instanceof Error ? error.message : String(error);
        if (!(error instanceof LibraryError)) onError?.(error);
        focusAfterLock = null;
        return;
      }
      focusAfterLock =
        [...list.querySelectorAll<HTMLButtonElement>('[data-testid="library-open"]')].find(
          (button) => button.closest<HTMLElement>("[data-id]")?.dataset.id === restored?.id,
        ) ?? null;
    });
  };

  filter.addEventListener("input", () => paint());
  stopLock = lock.subscribe(() => paintAvailability());
  void refresh();

  return {
    element,
    refresh,
    dispose() {
      if (disposed) return;
      disposed = true;
      stopLock?.();
      revokeThumbnails();
      recoveries.length = 0;
      items = [];
      listingWarnings = [];
      element.replaceChildren();
    },
    render(state) {
      if (disposed) return;
      paintAvailability(state);
    },
  };
}
