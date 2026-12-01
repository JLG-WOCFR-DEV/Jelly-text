import { initialVillage, validateVillage } from "#sim/store.ts";
import { memoryBackend, VillageStore } from "#save/store.ts";
import {
  PRALINE_LEAVES,
  observeLeaf,
  gatherLeaf,
  serveHerbariumTea,
  receiveHerbariumGift,
  herbariumComplete,
  pralineWalkAvailable,
  validateHerbarium,
  villageSeason,
  leafComment,
  HERBARIUM_GIFT,
} from "#sim/herbarium.ts";
import { herbariumLeaves, HerbariumPlacement, HERBARIUM_TEA } from "#world/herbarium-placement.ts";
import { countItem, dryPoint } from "#sim/items.ts";
import { claimReward } from "#sim/rewards.ts";
import { createVillageDocument, encodeScene, decodeScene } from "../src/app/scene.ts";
import { decorId, decorSpec } from "#sim/catalogue.ts";
import { FurnishingLedger } from "#sim/furnishing.ts";
import { NavGrid } from "#world/navgrid.ts";
import { dayKey } from "#sim/clock.ts";

let assertions = 0;
function assert(v: unknown, message: string): asserts v {
  assertions++;
  if (!v) throw Error(message);
}
const date = new Date(2026, 9, 23, 10),
  fresh = () => initialVillage(date),
  ids = PRALINE_LEAVES.map((l) => l.id);
for (const order of [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
]) {
  const s = fresh();
  assert(!serveHerbariumTea(s, "cocoa") && !receiveHerbariumGift(s), "tea and gift require actual observations");
  for (const i of order) {
    assert(observeLeaf(s, ids[i]!), "any leaf order");
    assert(!observeLeaf(s, ids[i]!), "observation recorded once");
  }
  assert(herbariumComplete(s.herbarium) && !s.pockets.length, "looking completes the book without pocket items");
  assert(serveHerbariumTea(s, "hazelnut") && !s.herbarium.souvenir, "tea is persisted separately from gift");
  assert(!serveHerbariumTea(s, "cocoa") && s.herbarium.tea?.flavor === "hazelnut", "repeated ritual keeps first tea");
  assert(receiveHerbariumGift(s) && countItem(s, HERBARIUM_GIFT) === 1, "one installable stamp");
  assert(!receiveHerbariumGift(s) && countItem(s, HERBARIUM_GIFT) === 1, "repeat does not duplicate gift");
}
const full = fresh();
full.pockets = Array.from({ length: 20 }, () => ({ item: "sugar", quantity: 10 }));
assert(
  observeLeaf(full, "tree") && !gatherLeaf(full, "tree") && !!full.herbarium.observations.tree,
  "full bag never blocks observation",
);
full.pockets.pop();
assert(
  gatherLeaf(full, "tree") && !gatherLeaf(full, "tree") && countItem(full, "biscuit-leaf") === 1,
  "one optional specimen per leaf",
);
full.pockets = Array.from({ length: 20 }, () => ({ item: "sugar", quantity: 10 }));
ids.forEach((id) => observeLeaf(full, id));
serveHerbariumTea(full, "cocoa");
assert(receiveHerbariumGift(full) && full.pending[0]?.item === HERBARIUM_GIFT, "gift waits at mailbox");
assert(!claimReward(full, 0), "full pockets keep pending gift");
full.pockets.pop();
assert(claimReward(full, 0) && !claimReward(full, 0), "claim exactly once");

let now = date;
const backend = memoryBackend();
const store = await VillageStore.open(backend, () => now);
store.change((s) => {
  s.nuggets = 91;
  observeLeaf(s, "tea");
});
await store.flush();
const reload = await VillageStore.open(backend, () => now);
assert(
  !!reload.snapshot.herbarium.observations.tea && reload.snapshot.nuggets === 91,
  "partial book reloads without losing previous progress",
);
now = new Date(2026, 10, 30, 4, 59);
reload.rollover();
assert(villageSeason(dayKey(now)) === "praline", "season uses the village day");
now = new Date(2026, 11, 1, 4, 59);
reload.rollover();
assert(reload.snapshot.day === "2026-11-30" && pralineWalkAvailable(reload.snapshot), "autumn lasts until five");
now = new Date(2026, 11, 1, 5);
reload.rollover();
assert(
  villageSeason(reload.snapshot.day) === "frost" &&
    pralineWalkAvailable(reload.snapshot) &&
    !!reload.snapshot.herbarium.observations.tea,
  "started walk and observations survive season rollover",
);
reload.change((s) => {
  observeLeaf(s, "river");
  observeLeaf(s, "tree");
  serveHerbariumTea(s, "cocoa");
});
await reload.flush();
const afterTea = await VillageStore.open(backend, () => now);
assert(
  afterTea.snapshot.herbarium.tea?.flavor === "cocoa" && !afterTea.snapshot.herbarium.souvenir,
  "unfinished gift survives reload after tea",
);
afterTea.change((s) => {
  receiveHerbariumGift(s);
});
await afterTea.flush();
const afterGift = await VillageStore.open(backend, () => now);
afterGift.change((s) => {
  receiveHerbariumGift(s);
});
assert(countItem(afterGift.snapshot, HERBARIUM_GIFT) === 1, "gift guard survives reload and date change");
const legacy = fresh() as Partial<ReturnType<typeof fresh>>;
delete legacy.herbarium;
legacy.nuggets = 77;
legacy.pockets = [{ item: "bench", quantity: 1 }];
const migrated = validateVillage(legacy, date);
assert(
  migrated.nuggets === 77 && countItem(migrated, "bench") === 1 && !migrated.herbarium.started,
  "version-one saves gain an empty book without losing inventory",
);
for (const invalid of [
  { ...fresh().herbarium, version: 2 },
  { ...fresh().herbarium, observations: { river: "2026-02-30" } },
  { ...fresh().herbarium, gathered: ["river"] },
  { ...fresh().herbarium, souvenir: "2026-10-23" },
  { ...fresh().herbarium, observations: { other: "2026-10-23" } },
]) {
  let rejected = false;
  try {
    validateHerbarium(invalid);
  } catch {
    rejected = true;
  }
  assert(rejected, "reject invalid or inconsistent herbarium data");
}
const forward = JSON.stringify({ ...fresh(), version: 2 });
let protectedValue = forward;
const futureBackend = memoryBackend();
const protectedStore = await VillageStore.open(futureBackend, () => date, { getItem: () => protectedValue });
protectedStore.change((s) => {
  observeLeaf(s, "river");
});
await protectedStore.flush();
assert(
  protectedValue === forward && !protectedStore.available && futureBackend.writes === 0,
  "unknown future save is not overwritten",
);
const winter = initialVillage(new Date(2026, 0, 3, 12));
assert(!pralineWalkAvailable(winter) && !observeLeaf(winter, "river"), "fresh winter waits for explicit souvenir walk");
winter.herbarium.started = true;
assert(observeLeaf(winter, "river"), "souvenir walk needs no clock manipulation");
assert(
  ["2026-03-01", "2026-06-01", "2026-09-01", "2026-12-01"].map(villageSeason).join(",") ===
    "strawberry,lemon,praline,frost",
  "four calendar seasons",
);
assert(leafComment("2026-10-23", "river") === leafComment("2026-10-23", "river"), "daily detail deterministic");
assert(
  leafComment("2026-10-23", "river") !== leafComment("2026-10-24", "river"),
  "next day brings a new comment without resetting observations",
);
const overflow = fresh();
ids.forEach((id) => observeLeaf(overflow, id));
serveHerbariumTea(overflow, "cocoa");
overflow.pockets = Array.from({ length: 20 }, () => ({ item: "sugar", quantity: 10 }));
overflow.pending = Array.from({ length: 200 }, () => ({ item: "sugar", quantity: 10 }));
const unchanged = JSON.stringify(overflow);
let queueRejected = false;
try {
  receiveHerbariumGift(overflow);
} catch {
  queueRejected = true;
}
assert(
  queueRejected && JSON.stringify(overflow) === unchanged,
  "even a full mailbox leaves gift unclaimed and all progress intact",
);

const doc = createVillageDocument(),
  points = herbariumLeaves(doc),
  nav = new NavGrid(doc, { clearance: 0.035 });
assert(
  points.length === 3 && JSON.stringify(points) === JSON.stringify(herbariumLeaves(doc)),
  "three stable leaf locations",
);
for (const leaf of points) {
  assert(dryPoint(doc, leaf.x, leaf.z, 0.035), "leaf and approach are dry and outside solids");
  assert(nav.path(points[0]!, leaf).length > 0, "all leaves are connected by walking");
}
assert(nav.path(points[0]!, HERBARIUM_TEA).length > 0, "tea can be reached from leaves");
const furnished = structuredClone(doc);
for (const [i, p] of points.entries())
  furnished.objects.push({
    ...doc.objects[0]!,
    id: `leaf-blocker-${i}`,
    mascot: undefined,
    mascotShape: undefined,
    villager: undefined,
    companionId: undefined,
    prop: "block",
    position: [p.x, 0.18, p.z],
    geometry: { ...doc.defaults.geometry, size: 0.65 },
  });
const moved = herbariumLeaves(furnished),
  newNav = new NavGrid(furnished, { clearance: 0.035 });
assert(moved.length === 3, "all leaves relocate around furniture");
for (const leaf of moved) {
  assert(
    dryPoint(furnished, leaf.x, leaf.z, 0.035) && newNav.path(moved[0]!, leaf).length > 0,
    "relocated leaf is on reachable dry land",
  );
  assert(!points.some((p) => p.x === leaf.x && p.z === leaf.z), "occupied locations are not reused");
}
const cached = new HerbariumPlacement();
cached.resolve(doc);
assert(
  JSON.stringify(cached.resolve(furnished)) === JSON.stringify(moved),
  "corridor cache replans when furniture covers leaves",
);
const reopened = cached.resolve(doc);
assert(
  reopened.every((p) => dryPoint(doc, p.x, p.z, 0.035)) && JSON.stringify(reopened) === JSON.stringify(moved),
  "removing furniture retains valid leaf positions without resetting observations",
);

const decorated = structuredClone(doc),
  spec = decorSpec("leafstamp");
decorated.objects.push({
  ...doc.objects[0]!,
  id: "stamp-test",
  mascot: undefined,
  mascotShape: undefined,
  companionId: undefined,
  prop: spec.prop,
  decorItem: decorId("leafstamp", 2),
  position: [-0.7, 0.18, 0.5],
  geometry: { ...doc.defaults.geometry, size: spec.size },
});
assert(
  decodeScene(encodeScene(decorated)).objects.at(-1)?.decorItem === "leafstamp:2",
  "stamp and rotation survive share encoding",
);
const inventory = fresh();
inventory.pockets = [{ item: HERBARIUM_GIFT, quantity: 1 }];
const ledger = new FurnishingLedger(doc);
let plan = ledger.plan(decorated, inventory, true);
plan.commit();
assert(!countItem(plan.state, HERBARIUM_GIFT), "install consumes stamp");
plan = ledger.plan(doc, plan.state);
plan.commit();
assert(countItem(plan.state, HERBARIUM_GIFT) === 1, "undo returns stamp");
plan = ledger.plan(decorated, plan.state);
plan.commit();
assert(!countItem(plan.state, HERBARIUM_GIFT), "redo consumes stamp again");
for (const owner of [store, reload, afterTea, afterGift, protectedStore]) owner.dispose();
console.log(
  `verify-village-herbarium: ${assertions} assertions passed; ${points.length} reachable leaves, including furnished relocation`,
);
