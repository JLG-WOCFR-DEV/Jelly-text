import { el, createButton, bindSceneIsolation } from "./controls.ts";
import type { VillageStore } from "../village/store.ts";
import type { SceneDocument } from "../app/types.ts";
import "./village.css";

export function mountVillage(root: HTMLElement, store: VillageStore) {
  const element = el("aside", "village-banner"); element.dataset.jellyUi = "true"; element.dataset.testid = "village-banner";
  const date = el("span"), nuggets = el("span"); nuggets.dataset.testid = "village-nuggets";
  const pockets = createButton("Poches", () => {}); pockets.hidden = true;
  element.append(date, nuggets, pockets); root.append(element);
  const isolate = bindSceneIsolation(element);
  return {element,
    render(doc: Readonly<SceneDocument>, live: boolean) {
      element.hidden = !live || doc.floor !== "town" || !doc.objects.some(o => o.villager);
      if (element.hidden) return;
      const s = store.snapshot, now = new Date();
      date.textContent = new Intl.DateTimeFormat("fr-FR", {weekday: "long", day: "numeric", month: "long"}).format(new Date(`${s.day}T12:00:00`)) + (s.realTime ? ` · ${new Intl.DateTimeFormat("fr-FR", {hour: "2-digit", minute: "2-digit"}).format(now)}` : "");
      nuggets.textContent = `${s.nuggets} pépites`;
      element.dataset.day = s.day;
    }, dispose() {isolate(); element.remove(); store.flush();},
  };
}
