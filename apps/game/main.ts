// The game (plan 019): the village, played as the player mascot, without the editor's tools.
// Phase 0 shares the editor's draft so installed furniture persists; phase 2 moves the world into the save.
import { startGame } from "../../src/runtime.ts";
import { mountGameChrome } from "../../src/ui/game-chrome.ts";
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
  recover.addEventListener(
    "click",
    () => {
      recover.disabled = true;
      void launch();
    },
    { once: true },
  );
  status.append(window.document.createElement("br"), recover);
}

/** The draft is the village only when it still is one; another composition from the editor is left alone. */
function villageDocument(): SceneDocument {
  const draft = readDraft();
  return draft?.floor === "town" && draft.objects.some((object) => object.villager)
    ? withAllResidents(draft)
    : createVillageDocument();
}

async function launch(): Promise<void> {
  const current = ++generation;
  stop?.();
  stop = undefined;
  showStatus("Le village se réveille…");
  try {
    const dispose = await startGame(
      viewport!,
      chrome!,
      (message) => {
        if (!cancelled && current === generation) showStatus(message);
      },
      (error) => {
        if (!cancelled && current === generation) fatal(error);
      },
      villageDocument(),
      { profile: "game", mountUi: mountGameChrome },
    );
    if (cancelled || current !== generation) dispose();
    else stop = dispose;
  } catch (error) {
    if (!cancelled && current === generation) fatal(error instanceof Error ? error : new Error(String(error)));
  }
}

/** With ?diagnostics=1, a small readout lets a phone report what the village costs it, without the editor's panel. */
function mountMeasureReadout(): () => void {
  if (new URLSearchParams(location.search).get("diagnostics") !== "1") return () => {};
  const readout = document.createElement("output");
  readout.className = "game-measure";
  readout.dataset.testid = "game-measure";
  document.body.append(readout);
  const timer = setInterval(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-engine]")?.dataset;
    if (!canvas?.p95) return;
    readout.textContent = `médiane ${canvas.median} ms · p95 ${canvas.p95} ms · ${canvas.villageOutside ?? 0} dehors · ${canvas.quality ?? ""}`;
  }, 1000);
  return () => {
    clearInterval(timer);
    readout.remove();
  };
}
const unmountReadout = mountMeasureReadout();
void launch();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cancelled = true;
    ++generation;
    stop?.();
    unmountReadout();
  });
