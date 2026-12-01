import { browserDraftStorage } from "./draft.ts";
import { indexedDbSaveBackend } from "./save-backend.ts";
import { VillageStore } from "#save/store.ts";
let opening: Promise<VillageStore> | undefined;
let store: VillageStore | undefined;
/** Opens the save once per page: IndexedDB, with a one-time migration from the first localStorage format. */
export function openVillageStore(): Promise<VillageStore> {
  return (opening ??= VillageStore.open(indexedDbSaveBackend(), () => new Date(), browserDraftStorage()).then(
    (opened) => (store = opened),
  ));
}
/** The opened save. `startGame` awaits `openVillageStore()` before any interface reads it. */
export function villageStore(): VillageStore {
  if (!store) throw new Error("La sauvegarde du village n'est pas encore ouverte.");
  return store;
}
