import { startGame } from "./runtime.ts";

const status = document.querySelector<HTMLElement>("#status");
const viewport = document.querySelector<HTMLElement>("#viewport");
const chrome = document.querySelector<HTMLElement>("#chrome");

function showStatus(message: string, fatal = false): void {
  if (!status) {
    return;
  }
  if (!message) {
    status.hidden = true;
    status.textContent = "";
    return;
  }
  status.hidden = false;
  status.dataset.testid = fatal ? "error" : "loading";
  status.textContent = message;
  status.classList.toggle("is-fatal", fatal);
}

function fatal(error: Error): void {
  const detail = [
    error.message,
    `viewport ${window.innerWidth}×${window.innerHeight}`,
    `dpr ${window.devicePixelRatio}`,
    navigator.userAgent,
  ].join("\n");
  showStatus(detail, true);
}

if (!viewport || !chrome) {
  throw new Error("Shell HTML incomplet.");
}

showStatus("Préparation du jello…");

let stop: (() => void) | undefined;
void startGame(viewport, chrome, (message) => showStatus(message), fatal)
  .then((dispose) => {
    stop = dispose;
  })
  .catch((error: unknown) => {
    fatal(error instanceof Error ? error : new Error(String(error)));
  });

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    stop?.();
  });
}
