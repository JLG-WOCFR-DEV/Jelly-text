import { LibraryError, type AppState, type JellyApp, type SceneLibrary } from "../app/index.ts";
import { createButton, el, labeled } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type StudioStorageLock = {
  busy(): boolean;
  run<T>(work: () => Promise<T>): Promise<T | undefined>;
  subscribe(listener: () => void): () => void;
};

export function createStudioStorageLock(): StudioStorageLock {
  let pending = false;
  const listeners = new Set<() => void>();
  const notify = (): void => {
    for (const listener of listeners) listener();
  };
  return {
    busy: () => pending,
    async run(work) {
      if (pending) return undefined;
      pending = true;
      notify();
      try {
        return await work();
      } finally {
        pending = false;
        notify();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type SaveDialogOptions = {
  library: SceneLibrary;
  lock: StudioStorageLock;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  onSaved?: () => void | Promise<void>;
  onExportJson?: () => void | Promise<void>;
};

export type SaveDialogHandle = {
  element: HTMLElement;
  name: HTMLInputElement;
  acceptDocument(): void;
  dispose(): void;
  render(state: Readonly<AppState>): void;
};

const IDLE_HINT = "Le JSON v1 ne conserve pas toutes les vitesses physiques instantanées.";

export function mountSaveDialog(app: JellyApp, options: SaveDialogOptions): SaveDialogHandle {
  const { library, lock, onError, extraBusy, onSaved, onExportJson } = options;
  const element = el("div", "save-dialog");
  element.dataset.testid = "save-dialog";

  const name = el("input");
  name.type = "text";
  name.maxLength = 120;
  name.value = app.getState().document.name;
  name.dataset.testid = "save-name";
  name.setAttribute("autocomplete", "off");

  const status = el("p", "control-hint", IDLE_HINT);
  status.dataset.testid = "save-status";
  status.setAttribute("role", "status");

  const exportFallback = createButton(
    "Exporter la composition",
    () => {
      void Promise.resolve(onExportJson?.()).catch((error) => onError?.(error));
    },
    onError,
  );
  exportFallback.dataset.testid = "save-export-fallback";
  exportFallback.hidden = true;

  let nameDirty = false;
  let disposed = false;
  let stopLock: (() => void) | undefined;

  const paintError = (error: unknown): void => {
    const libraryError = error instanceof LibraryError ? error : null;
    status.textContent = libraryError?.message ?? (error instanceof Error ? error.message : String(error));
    const offerExport = libraryError?.code === "quota" || libraryError?.code === "storage-unavailable";
    exportFallback.hidden = !offerExport;
    if (offerExport) {
      status.textContent = `${status.textContent} Tu peux exporter un fichier JSON.`;
    }
  };

  const save = createButton(
    "Enregistrer une copie",
    () => {
      if (lock.busy() || extraBusy?.()) return;
      exportFallback.hidden = true;
      void lock.run(async () => {
        try {
          await library.save({ name: name.value, document: app.getState().document });
          if (disposed) return;
          status.textContent = "Composition enregistrée dans ce navigateur.";
          exportFallback.hidden = true;
          await onSaved?.();
        } catch (error) {
          if (disposed) return;
          paintError(error);
          if (!(error instanceof LibraryError)) onError?.(error);
        }
      });
    },
    onError,
  );
  save.dataset.testid = "save-copy";

  name.addEventListener("input", () => {
    nameDirty = true;
  });

  element.append(labeled("Nom", name), save, status, exportFallback);

  const render = (state: Readonly<AppState>): void => {
    if (disposed) return;
    if (!nameDirty && document.activeElement !== name) name.value = state.document.name;
    const busy = state.simulation.status === "busy" || !!extraBusy?.() || lock.busy();
    updateControlAvailability(name, !busy);
    updateControlAvailability(save, !busy);
    updateControlAvailability(exportFallback, !lock.busy());
  };

  stopLock = lock.subscribe(() => render(app.getState()));

  return {
    element,
    name,
    acceptDocument() {
      if (disposed) return;
      nameDirty = false;
      name.value = app.getState().document.name;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopLock?.();
      element.replaceChildren();
    },
    render,
  };
}
