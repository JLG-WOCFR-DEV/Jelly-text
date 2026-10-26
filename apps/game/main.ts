// The game (plan 019): the village, played as the player mascot, without the editor's tools.
// Phase 0 shares the editor's draft so installed furniture persists; phase 2 moves the world into the save.
import { startGame } from "../../src/runtime.ts";
import type { SceneDocument } from "../../src/app/types.ts";
import { readDraft } from "../../src/services/draft.ts";
import { createVillageDocument, withAllResidents } from "../../src/app/scene.ts";

const status = document.querySelector<HTMLElement>("#status");
const viewport = document.querySelector<HTMLElement>("#viewport");
const chrome = document.querySelector<HTMLElement>("#chrome");
if (!viewport || !chrome) throw new Error("Page du jeu incomplète.");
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

function fatal(error: Error): void {
  showStatus(error.message, true);
  if (!status) return;
  const recover = window.document.createElement("button");
  recover.type = "button";
  recover.textContent = "Relancer le village";
  recover.addEventListener("click", () => { recover.disabled = true; void launch(); }, { once: true });
  status.append(window.document.createElement("br"), recover);
}

/** The draft is the village only when it still is one; another composition from the editor is left alone. */
function villageDocument(): SceneDocument {
  const draft = readDraft();
  return draft?.floor === "town" && draft.objects.some(object => object.villager) ? withAllResidents(draft) : createVillageDocument();
}

async function launch(): Promise<void> {
  const current = ++generation;
  stop?.(); stop = undefined;
  showStatus("Le village se réveille…");
  try {
    const dispose = await startGame(viewport!, chrome!, message => {
      if (!cancelled && current === generation) showStatus(message);
    }, error => {
      if (!cancelled && current === generation) fatal(error);
    }, villageDocument(), { profile: "game" });
    if (cancelled || current !== generation) dispose(); else stop = dispose;
  } catch (error) {
    if (!cancelled && current === generation) fatal(error instanceof Error ? error : new Error(String(error)));
  }
}
void launch();
if (import.meta.hot) import.meta.hot.dispose(() => { cancelled = true; ++generation; stop?.(); });
