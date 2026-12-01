import { craft, DECOR_IDS, decorSpec, decorId } from "#sim/catalogue.ts";
import { FurnishingLedger } from "#sim/furnishing.ts";
import { initialVillage } from "#sim/store.ts";
import { createVillageDocument, encodeScene, decodeScene } from "../src/app/scene.ts";
import { countItem } from "#sim/items.ts";
let assertions = 0;
const assert = (v: unknown, m: string) => {
  assertions++;
  if (!v) throw Error(m);
};
const s = initialVillage(new Date(2026, 9, 22, 10));
s.pockets = [
  { item: "sugar", quantity: 3 },
  { item: "dragee", quantity: 1 },
];
assert(craft(s, "bench") && countItem(s, "bench") === 1 && !countItem(s, "sugar"), "craft consumes exact ingredients");
const before = JSON.stringify(s);
assert(!craft(s, "lamp") && JSON.stringify(s) === before, "unknown or missing recipe is atomic");
s.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
s.pockets[0] = { item: "sugar", quantity: 10 };
s.pockets[1] = { item: "dragee", quantity: 10 };
const full = JSON.stringify(s);
assert(!craft(s, "bench") && JSON.stringify(s) === full, "full pockets never consume ingredients");
const empty = createVillageDocument(),
  doc = structuredClone(empty),
  spec = decorSpec("bench");
doc.objects.push({
  ...doc.objects[0]!,
  id: "furniture-test",
  mascot: undefined,
  mascotShape: undefined,
  companionId: undefined,
  prop: spec.prop,
  decorItem: decorId("bench", 1),
  geometry: { ...doc.defaults.geometry, size: spec.size },
  position: [0, 0.17, 0.5],
});
assert(
  decodeScene(encodeScene(doc)).objects.at(-1)?.decorItem === "bench:1",
  "share scene round trip preserves furniture and quarter turn",
);
const bag = initialVillage(new Date(2026, 9, 22, 10));
bag.pockets = [{ item: "bench", quantity: 1 }];
const ledger = new FurnishingLedger(empty);
let p = ledger.plan(doc, bag, true);
p.commit();
assert(!countItem(p.state, "bench"), "install charges one object");
p = ledger.plan(empty, p.state);
p.commit();
assert(countItem(p.state, "bench") === 1, "undo refunds");
p = ledger.plan(doc, p.state);
p.commit();
assert(!countItem(p.state, "bench"), "redo charges again");
p = ledger.plan(empty, p.state);
p.commit();
p.state.pockets = [];
let rejected = false;
try {
  ledger.plan(doc, p.state);
} catch {
  rejected = true;
}
assert(
  rejected && ledger.plan(empty, p.state).state.pockets.length === 0,
  "spent object blocks redo without changing ledger",
);
const external = new FurnishingLedger(doc),
  crowded = initialVillage(new Date());
crowded.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
const stored = external.plan(empty, crowded);
assert(stored.state.pending[0]?.item === "bench", "ranging with full pockets keeps furniture at mailbox");
assert(
  DECOR_IDS.length === 18 &&
    DECOR_IDS.slice(-2).join(",") === "leafstamp,frostlantern" &&
    DECOR_IDS.every((id) => ["block", "ramp", "post"].includes(decorSpec(id).prop)),
  "original items and both seasonal souvenirs use existing collider shapes",
);
console.log(`verify-village-crafting: ${assertions} assertions passed`);
