import {readPostcard} from "../../src/services/postcard.ts";
// The game (plan 019): the village, played as the player mascot, without the editor's tools.
// Phase 0 shares the editor's draft so installed furniture persists; phase 2 moves the world into the save.
import { startGame } from "../../src/runtime.ts";
import { mountGameChrome } from "../../src/ui/game-chrome.ts";
import type { SceneDocument } from "../../src/app/types.ts";
import { readDraft } from "../../src/services/draft.ts";
import { createVillageDocument, withAllResidents, withVillageArrival } from "../../src/app/scene.ts";
import { openVillageStore } from "../../src/services/village.ts";
import { mountArrival } from "./arrival.ts";
import { initialJourney } from "#sim/journey.ts";

const status = document.querySelector<HTMLElement>("#status");
const viewport = document.querySelector<HTMLElement>("#viewport");
const chrome = document.querySelector<HTMLElement>("#chrome");
if (!viewport || !chrome) throw new Error("Page du jeu incomplète.");
let stop: (() => void) | undefined;
let cancelled = false;
let generation = 0;
let startup: AbortController | undefined;
let unmountArrival: (() => void) | undefined;
const STARTUP_STAGE_TIMEOUT_MS = 30_000;

function showStatus(message: string, fatal = false): void {
  if (!status) return;
  status.hidden = !message;
  status.dataset.testid = fatal ? "error" : "loading";
  status.textContent = message;
  status.classList.toggle("is-fatal", fatal);
}

function fatal(error: Error, retry: () => void = () => { void launch(); }): void {
  showStatus(error.message, true);
  if (!status) return;
  const recover = window.document.createElement("button");
  recover.type = "button";
  recover.textContent = "Relancer le village";
  recover.addEventListener("click", () => { recover.disabled = true; retry(); }, { once: true });
  const help = window.document.createElement("a");
  help.href = "./aide.html";
  help.textContent = "Aide au démarrage";
  status.append(window.document.createElement("br"), recover, window.document.createTextNode(" · "), help);
}

/** The draft is the village only when it still is one; another composition from the editor is left alone. */
function villageDocument(draft: SceneDocument | undefined): SceneDocument {
  return draft?.floor === "town" && draft.objects.some(object => object.villager) ? withAllResidents(draft) : createVillageDocument();
}

async function launch(): Promise<void> {
  const current = ++generation;
  stop?.(); stop = undefined;
  unmountArrival?.(); unmountArrival = undefined;
  const attempt = new AbortController();
  startup = attempt;
  const isCurrent = () => !cancelled && current === generation;
  let deadline: number | undefined;
  const clearDeadline = () => window.clearTimeout(deadline);
  attempt.signal.addEventListener("abort", clearDeadline, { once: true });
  const reload = () => location.reload();
  const stage = (message: string) => {
      if (!isCurrent()) return;
      clearDeadline();
      showStatus(message);
      if (!message) return;
      const stage = message.replace(/…$/, "");
      const startedAt = performance.now();
      deadline = window.setTimeout(() => {
        if (!isCurrent()) return;
        const error = new Error(`${stage} n’a pas abouti en ${STARTUP_STAGE_TIMEOUT_MS / 1000} s.`);
        ++generation;
        attempt.abort(error);
        if (status) {
          status.dataset.startupStage = stage;
          status.dataset.startupElapsedMs = String(Math.round(performance.now() - startedAt));
        }
        // A native GPU request may still be pending. A new document releases its context.
        fatal(error, reload);
      }, STARTUP_STAGE_TIMEOUT_MS);
  };
  try {
    stage("Lecture de la sauvegarde…");
    const visit=location.hash.startsWith("#carte=")?await readPostcard(location.hash):undefined;
    const store=visit?.store??await openVillageStore();
    if (!isCurrent()) return;
    const draft = visit?undefined:readDraft();
    if (store.needsArrival && !(draft?.floor === "town" && draft.objects.some(object => object.villager))) {
      viewport!.hidden = true;
      stage("");
      unmountArrival = mountArrival(async arrival => {
        store.change(state => { state.arrival = arrival; state.journey = initialJourney(); });
        await store.flush();
        if (store.elsewhere) { reload(); return; }
        if (!store.available) throw new Error("La sauvegarde est indisponible. Réessaie pour garder ton arrivée.");
        void launch();
      });
      return;
    }
    viewport!.hidden = false;
    const document = withVillageArrival(villageDocument(draft), store.snapshot.arrival);
    if(visit?.framing){
      const player=document.objects.find(o=>o.mascot&&!o.villager);
      if(player)player.position=visit.framing.player;
      document.camera={position:visit.framing.camera,target:visit.framing.target};
    }
    if(visit){
      const banner=window.document.createElement("aside");banner.className="postcard-visit";
      banner.textContent=[store.snapshot.arrival?.island??"Jelly World",visit.caption,"Visite en lecture seule"].filter(Boolean).join(" · ");
      const back=window.document.createElement("a");back.href="./";back.textContent="Retour à mon île";
      banner.append(" ",back);window.document.querySelector(".postcard-visit")?.remove();window.document.body.append(banner);
    }
    const dispose = await startGame(viewport!, chrome!, stage, error => {
      if (!isCurrent()) return;
      if (startup === attempt) {
        ++generation;
        attempt.abort(error);
        fatal(error, reload);
      } else fatal(error);
    }, document, { profile: "game", store,visitor:!!visit,mountUi:(root,app,options)=>mountGameChrome(root,app,options,!!visit), startupSignal: attempt.signal });
    if (isCurrent()) stop = dispose; else dispose();
  } catch (error) {
    if (isCurrent()) fatal(error instanceof Error ? error : new Error(String(error)));
  } finally {
    clearDeadline();
    if (startup === attempt) startup = undefined;
  }
}

/** With ?diagnostics=1, a small readout lets a phone report what the village costs it, without the editor's panel. */
function mountMeasureReadout(): () => void {
  if (new URLSearchParams(location.search).get("diagnostics") !== "1") return () => {};
  const readout = document.createElement("output");
  readout.className = "game-measure"; readout.dataset.testid = "game-measure";
  document.body.append(readout);
  const timer = setInterval(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("canvas[data-engine]")?.dataset;
    if (!canvas?.p95) return;
    readout.textContent = `médiane ${canvas.median} ms · p95 ${canvas.p95} ms · ${canvas.villageOutside ?? 0} dehors · ${canvas.quality ?? ""}`;
  }, 1000);
  return () => { clearInterval(timer); readout.remove(); };
}
const unmountReadout = mountMeasureReadout();
void launch();
if (import.meta.hot) import.meta.hot.dispose(() => { cancelled = true; ++generation; startup?.abort(); stop?.(); unmountArrival?.(); unmountReadout(); });
