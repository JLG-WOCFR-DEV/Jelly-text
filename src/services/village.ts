import { browserDraftStorage } from "./draft.ts";
import { VillageStore } from "#sim/store.ts";
let store: VillageStore | undefined;
export function villageStore(): VillageStore { return store ??= new VillageStore(browserDraftStorage(), () => new Date()); }
