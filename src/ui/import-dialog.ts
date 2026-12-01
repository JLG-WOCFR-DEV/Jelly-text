import { decodeScene, type AppCommand, type AppState, type CommandResult, type JellyApp } from "../app/index.ts";
import { createButton, el } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";
import type { StudioStorageLock } from "./save-dialog.ts";

export type ImportDialogOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  lock: StudioStorageLock;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  onLoaded?: () => void;
};

export type ImportDialogHandle = {
  element: HTMLElement;
  importText(text: string): Promise<boolean>;
  dispose(): void;
  render(state: Readonly<AppState>): void;
};

const IDLE_HINT = "Un fichier invalide laisse la composition courante intacte.";

export function mountImportDialog(app: JellyApp, options: ImportDialogOptions): ImportDialogHandle {
  const { run, lock, onError, extraBusy, onLoaded } = options;
  const element = el("div", "import-dialog");
  element.dataset.testid = "import-dialog";

  const status = el("p", "control-hint", IDLE_HINT);
  status.dataset.testid = "import-status";
  status.setAttribute("role", "status");

  const file = el("input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.hidden = true;
  file.dataset.testid = "import-file";

  let disposed = false;
  let stopLock: (() => void) | undefined;

  const importText = async (text: string): Promise<boolean> => {
    if (disposed) return false;
    let document;
    try {
      document = decodeScene(text);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : String(error);
      return false;
    }
    const before = app.getState().revision;
    const result = await run({ type: "loadScene", scene: document });
    if (disposed) return false;
    if (!result.ok) {
      status.textContent = result.message;
      return false;
    }
    status.textContent = "Composition chargée depuis le fichier.";
    onLoaded?.();
    return app.getState().revision !== before || result.ok;
  };

  const pick = createButton(
    "Importer un fichier",
    () => {
      if (lock.busy() || extraBusy?.()) return;
      file.click();
    },
    onError,
  );
  pick.dataset.testid = "import-json";

  file.addEventListener("change", () => {
    const chosen = file.files?.[0];
    file.value = "";
    if (!chosen || lock.busy() || extraBusy?.()) return;
    void lock.run(async () => {
      try {
        const text = await chosen.text();
        await importText(text);
      } catch (error) {
        if (!disposed) status.textContent = error instanceof Error ? error.message : String(error);
        onError?.(error);
      }
    });
  });

  element.append(pick, status, file);

  const render = (state: Readonly<AppState>): void => {
    if (disposed) return;
    const busy = state.simulation.status === "busy" || !!extraBusy?.() || lock.busy();
    const canLoad = app.getCapabilities().commands.includes("loadScene");
    updateControlAvailability(pick, !busy && canLoad);
  };

  stopLock = lock.subscribe(() => render(app.getState()));

  return {
    element,
    importText: (text) => {
      if (lock.busy() || extraBusy?.()) return Promise.resolve(false);
      return lock.run(async () => importText(text)).then((ok) => ok === true);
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
