// The editor (Jelly Text studio, plan 019): every tool, every decor, share links and drafts.
import { startGame } from "../../src/runtime.ts";
import { mountChrome } from "../../src/ui/chrome.ts";
import type { SceneDocument } from "../../src/app/types.ts";
import { prepareIncomingShare } from "../../src/services/share-link.ts";
import { readDraft } from "../../src/services/draft.ts";
import { createWelcomeDocument, WELCOME_FLOORS, withAllResidents } from "../../src/app/scene.ts";

const status = document.querySelector<HTMLElement>("#status");
const viewport = document.querySelector<HTMLElement>("#viewport");
const chrome = document.querySelector<HTMLElement>("#chrome");
if (!viewport || !chrome) throw new Error("Shell HTML incomplet.");
let stop: (() => void) | undefined;
let cancelled = false;
let generation = 0;

function showStatus(message: string, fatal = false): void {
  if (!status) return;
  status.hidden = !message;
  status.dataset.testid = fatal ? "error" : "loading";
  status.textContent = message;
  status.classList.toggle("is-fatal", fatal);
}

function fatal(error: Error, document?: SceneDocument): void {
  showStatus(error.message, true);
  if (!status) return;
  const recover = window.document.createElement("button");
  recover.type = "button";
  recover.textContent = "Relancer depuis la composition";
  recover.addEventListener(
    "click",
    () => {
      recover.disabled = true;
      void launch(document);
    },
    { once: true },
  );
  status.append(window.document.createElement("br"), recover);
}

async function launch(document?: SceneDocument): Promise<void> {
  const current = ++generation;
  stop?.();
  stop = undefined;
  showStatus("Préparation de la gelée…");
  try {
    const dispose = await startGame(
      viewport!,
      chrome!,
      (message) => {
        if (!cancelled && current === generation) showStatus(message);
      },
      (error, scene) => {
        if (!cancelled && current === generation) fatal(error, scene);
      },
      document,
      { profile: "studio", mountUi: mountChrome },
    );
    if (cancelled || current !== generation) dispose();
    else stop = dispose;
  } catch (error) {
    if (!cancelled && current === generation)
      fatal(error instanceof Error ? error : new Error(String(error)), document);
  }
}
prepareIncomingShare(location.hash);
// The demo opens in the mini-town; `?decor=salon` (or any decor) opens a fresh visit elsewhere.
const asked = new URLSearchParams(location.search).get("decor");
const decor = WELCOME_FLOORS.find((floor) => floor === asked);
const draft = readDraft();
void launch(draft ? withAllResidents(draft) : decor ? createWelcomeDocument(decor) : undefined);
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cancelled = true;
    ++generation;
    stop?.();
  });
