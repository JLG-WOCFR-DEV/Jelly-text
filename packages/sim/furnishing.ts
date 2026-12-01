import type { SceneDocument } from "../../src/app/types.ts";
import type { VillageState } from "./store.ts";
import { decorBase } from "./catalogue.ts";
import { takeItem } from "./items.ts";
import { grantReward } from "./rewards.ts";
/** Session-only ledger reconciles document history with pockets; saves own no scene IDs. */
export class FurnishingLedger {
  private entries = new Map<string, { item: string; present: boolean }>();
  constructor(doc: Readonly<SceneDocument>) {
    this.adopt(doc);
  }
  adopt(doc: Readonly<SceneDocument>) {
    this.entries = new Map(
      doc.objects.filter((o) => o.decorItem).map((o) => [o.id, { item: decorBase(o.decorItem!), present: true }]),
    );
  }
  plan(doc: Readonly<SceneDocument>, state: VillageState, chargeNew = false) {
    const entries = new Map([...this.entries].map(([id, v]) => [id, { ...v }])),
      next = structuredClone(state),
      objects = new Map(doc.objects.filter((o) => o.decorItem).map((o) => [o.id, decorBase(o.decorItem!)]));
    const pay = (item: string) => {
      const bag = takeItem(next.pockets, item);
      if (bag) {
        next.pockets = bag;
        return;
      }
      const pending = takeItem(next.pending, item);
      if (pending) {
        next.pending = pending;
        return;
      }
      throw Error("Cet objet n’est plus dans tes poches. Récupère-le avant de refaire la pose.");
    };
    for (const [id, entry] of entries) {
      const present = objects.has(id);
      if (entry.present && !present) grantReward(next, entry.item);
      if (!entry.present && present) pay(entry.item);
      entry.present = present;
    }
    for (const [id, item] of objects)
      if (!entries.has(id)) {
        if (chargeNew) pay(item);
        entries.set(id, { item, present: true });
      }
    return {
      state: next,
      commit: () => {
        this.entries = entries;
      },
    };
  }
}
