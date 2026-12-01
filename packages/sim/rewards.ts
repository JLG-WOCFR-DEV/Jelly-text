import { putItem } from "./items.ts";
import type { VillageState } from "./store.ts";
/** Overflow rewards wait at the mailbox; ordinary pickups still refuse full pockets. */
export function grantReward(s: VillageState, item: string, quantity = 1): void {
  const bag = putItem(s.pockets, item, quantity);
  if (bag) s.pockets = bag;
  else {
    const pending = putItem(s.pending, item, quantity, 200);
    if (!pending) throw Error("Récupère quelques cadeaux dans ton courrier avant de continuer.");
    s.pending = pending;
  }
  s.collection[item] ??= s.day;
}
export function claimReward(s: VillageState, index: number): boolean {
  const reward = s.pending[index];
  if (!reward) return false;
  const bag = putItem(s.pockets, reward.item, reward.quantity);
  if (!bag) return false;
  s.pockets = bag;
  s.pending.splice(index, 1);
  return true;
}
