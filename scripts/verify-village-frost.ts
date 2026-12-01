import { initialVillage, validateVillage } from "#sim/store.ts";
import { memoryBackend, VillageStore } from "#save/store.ts";
import {
  FROST_SITES,
  FROST_APPROACHES,
  observeFrost,
  matchFrost,
  frostRitual,
  receiveFrostGift,
  frostWalkAvailable,
  validateFrost,
  crystalLines,
  frostFacade,
} from "#sim/frost.ts";
import { WalkPlacement, HERBARIUM_TEA } from "#world/herbarium-placement.ts";
import { countItem, dryPoint } from "#sim/items.ts";
import { claimReward } from "#sim/rewards.ts";
import { createVillageDocument, decodeScene, encodeScene } from "../src/app/scene.ts";
import { NavGrid } from "#world/navgrid.ts";
import { decorSpec, decorId } from "#sim/catalogue.ts";
import { FurnishingLedger } from "#sim/furnishing.ts";
import { FrostWalk } from "../src/graphics/frost-walk.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";
import * as THREE from "three/webgpu";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw Error(message);
}
const date = new Date(2026, 11, 2, 10),
  fresh = () => initialVillage(date),
  ids = FROST_SITES.map((s) => s.id);
for (const order of [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
])
  for (const kind of ["cocoa", "light"] as const) {
    const s = fresh();
    assert(
      !matchFrost(s, "bakery", "tea") && !frostRitual(s, kind) && !receiveFrostGift(s),
      "no ritual or gift before actual matching observations",
    );
    for (const i of order) {
      assert(observeFrost(s, ids[i]!), "any facade can be observed first");
      assert(!observeFrost(s, ids[i]!), "repeat observation keeps its date");
    }
    const before = JSON.stringify(s);
    assert(
      !matchFrost(s, "bakery", "patisserie") && JSON.stringify(s) === before,
      "different patterns give no match, consume nothing and erase nothing",
    );
    assert(
      !matchFrost(s, "tea", "tea") && matchFrost(s, "tea", "bakery"),
      "matching requires two distinct facades and works in either order",
    );
    assert(!matchFrost(s, "bakery", "tea") && !s.pockets.length, "one match and no pocket requirement");
    assert(
      frostRitual(s, kind) && s.frost.ritual?.kind === kind && !s.frost.souvenir,
      "first ritual is persisted separately from the souvenir",
    );
    assert(
      !frostRitual(s, kind === "cocoa" ? "light" : "cocoa") && s.frost.ritual?.kind === kind,
      "repeat pause keeps the first ritual",
    );
    assert(
      receiveFrostGift(s) && countItem(s, "frostlantern") === 1 && !receiveFrostGift(s),
      "one installable souvenir regardless of ritual choice",
    );
    assert(
      !Object.keys(s.daily).length && s.nuggets === 0 && Object.values(s.friendship).every((n) => n === 0),
      "seasonal rituals add no daily currency or friendship credit",
    );
  }
const full = fresh();
full.pockets = Array.from({ length: 20 }, () => ({ item: "sugar", quantity: 10 }));
observeFrost(full, "bakery");
observeFrost(full, "tea");
assert(
  matchFrost(full, "bakery", "tea") && !full.frost.observations.patisserie,
  "the different crystal is optional; recognizing two identical windows suffices",
);
frostRitual(full, "light");
assert(
  receiveFrostGift(full) && full.pending[0]?.item === "frostlantern" && full.pockets.length === 20,
  "full pockets never block the walk; lantern waits in the mail",
);
assert(!claimReward(full, 0), "full pockets leave the gift waiting");
full.pockets.pop();
assert(
  claimReward(full, 0) && !claimReward(full, 0) && countItem(full, "frostlantern") === 1,
  "mail recovers the lantern once",
);
const overflow = fresh();
observeFrost(overflow, "bakery");
observeFrost(overflow, "tea");
matchFrost(overflow, "bakery", "tea");
frostRitual(overflow, "cocoa");
overflow.pockets = Array.from({ length: 20 }, () => ({ item: "sugar", quantity: 10 }));
overflow.pending = Array.from({ length: 200 }, () => ({ item: "sugar", quantity: 10 }));
const unchanged = JSON.stringify(overflow);
let rejected = false;
try {
  receiveFrostGift(overflow);
} catch {
  rejected = true;
}
assert(
  rejected && JSON.stringify(overflow) === unchanged,
  "even a saturated mailbox leaves the gift unclaimed without losing the ritual",
);

let now = new Date(2026, 10, 30, 10);
const backend = memoryBackend();
const store = await VillageStore.open(backend, () => now);
assert(!frostWalkAvailable(store.snapshot), "November is not winter");
now = new Date(2026, 11, 1, 4, 59);
store.rollover();
assert(!frostWalkAvailable(store.snapshot), "village winter waits for the five o'clock boundary");
now = new Date(2026, 11, 1, 5);
store.rollover();
store.change((s) => {
  s.nuggets = 91;
  observeFrost(s, "bakery");
});
await store.flush();
const partial = await VillageStore.open(backend, () => now);
assert(
  partial.snapshot.frost.observations.bakery === "2026-12-01" && partial.snapshot.nuggets === 91,
  "partial crystal page survives reload with the rest of the village",
);
now = new Date(2027, 2, 1, 4, 59);
partial.rollover();
assert(
  partial.snapshot.day === "2027-02-28" && frostWalkAvailable(partial.snapshot),
  "February remains winter until five",
);
now = new Date(2027, 2, 1, 5);
partial.rollover();
assert(
  partial.snapshot.day === "2027-03-01" && frostWalkAvailable(partial.snapshot),
  "an observed walk remains available after the season changes",
);
partial.change((s) => {
  observeFrost(s, "tea");
  matchFrost(s, "bakery", "tea");
});
await partial.flush();
const matched = await VillageStore.open(backend, () => now);
assert(!!matched.snapshot.frost.matched && !matched.snapshot.frost.ritual, "matched crystal is a distinct saved stage");
matched.change((s) => {
  frostRitual(s, "light");
});
await matched.flush();
const pause = await VillageStore.open(backend, () => now);
assert(
  pause.snapshot.frost.ritual?.kind === "light" && !pause.snapshot.frost.souvenir,
  "pause reloads before claiming its gift",
);
pause.change((s) => {
  receiveFrostGift(s);
  s.frost.replay = false;
});
await pause.flush();
const finished = await VillageStore.open(backend, () => now);
assert(
  !frostWalkAvailable(finished.snapshot) &&
    !!finished.snapshot.frost.souvenir &&
    countItem(finished.snapshot, "frostlantern") === 1,
  "explicit return restores the calendar without discarding memories or inventory",
);
finished.change((s) => {
  s.frost.replay = true;
});
assert(!receiveFrostGift(finished.snapshot), "replaying in spring cannot give another lantern");
const legacy = fresh() as Partial<ReturnType<typeof fresh>>;
delete legacy.frost;
legacy.nuggets = 45;
legacy.pockets = [{ item: "leafstamp", quantity: 1 }];
legacy.herbarium!.started = true;
legacy.herbarium!.observations.river = "2026-10-24";
const migrated = validateVillage(legacy, date);
assert(
  migrated.nuggets === 45 &&
    migrated.herbarium.observations.river === "2026-10-24" &&
    countItem(migrated, "leafstamp") === 1 &&
    !Object.keys(migrated.frost.observations).length,
  "pre-givre saves preserve herbarium, money and inventory",
);
for (const raw of [
  null,
  { ...fresh().frost, version: 2 },
  { ...fresh().frost, observations: { bakery: "2026-02-30" } },
  { ...fresh().frost, observations: { unknown: "2026-12-02" } },
  { ...fresh().frost, matched: "2026-12-02" },
  { ...fresh().frost, ritual: { kind: "cocoa", day: "2026-12-02" } },
  { ...fresh().frost, souvenir: "2026-12-02" },
]) {
  let bad = false;
  try {
    validateFrost(raw);
  } catch {
    bad = true;
  }
  assert(bad, "invalid and inconsistent frost state is rejected");
}
const future = JSON.stringify({ ...fresh(), frost: { ...fresh().frost, version: 2 } });
let bytes = future;
const futureBackend = memoryBackend();
const protectedStore = await VillageStore.open(futureBackend, () => date, { getItem: () => bytes });
protectedStore.change((s) => {
  observeFrost(s, "tea");
});
await protectedStore.flush();
assert(
  !protectedStore.available && bytes === future && futureBackend.writes === 0,
  "a future frost format is not overwritten",
);

const doc = createVillageDocument(),
  planner = new WalkPlacement(FROST_APPROACHES),
  points = planner.resolve(doc),
  nav = new NavGrid(doc, { clearance: 0.035 });
assert(points.length === 3, "three qualified observation spots");
for (const p of points)
  assert(
    dryPoint(doc, p.x, p.z, 0.035) && nav.path(points[0]!, p).length > 0,
    "every facade is observable from connected dry land",
  );
assert(nav.path(points[0]!, HERBARIUM_TEA).length > 0, "the ritual is reachable after observing");
const blocked = structuredClone(doc);
for (const p of points)
  blocked.objects.push({
    ...doc.objects[0]!,
    id: `block-${p.id}`,
    mascot: undefined,
    mascotShape: undefined,
    companionId: undefined,
    prop: "block",
    position: [p.x, 0.18, p.z],
    geometry: { ...doc.defaults.geometry, size: 0.65 },
  });
const moved = planner.resolve(blocked),
  blockedNav = new NavGrid(blocked, { clearance: 0.035 });
assert(moved.length === 3, "furniture covering all observation spots causes safe relocation");
for (const p of moved)
  assert(
    dryPoint(blocked, p.x, p.z, 0.035) && blockedNav.path(moved[0]!, p).length > 0,
    "relocated observation remains dry and reachable",
  );
assert(
  JSON.stringify(crystalLines("star")) !== JSON.stringify(crystalLines("diamond")),
  "notebook and world have two genuinely different geometric motifs",
);
const solids = JSON.stringify(sceneSolids(doc)),
  waters = JSON.stringify(sceneWaters(doc)),
  graphics = new FrostWalk(),
  materials = new Set<THREE.Material>(),
  geometries = new Set<THREE.BufferGeometry>();
graphics.group.traverse((n) => {
  if (n instanceof THREE.Mesh || n instanceof THREE.LineSegments) {
    materials.add(n.material as THREE.Material);
    geometries.add(n.geometry);
  }
});
graphics.update(true, points, true);
let lights = 0;
graphics.group.traverse((n) => {
  if (n instanceof THREE.Light) lights++;
});
assert(graphics.group.visible && lights === 0, "night ritual is visible without introducing another light");
const lantern = graphics.group.getObjectByName("frost-ritual-lantern")!;
assert(
  dryPoint(doc, lantern.position.x, lantern.position.z, 0.025),
  "the ritual lantern uses qualified dry land instead of overlapping existing shop props",
);
assert(
  JSON.stringify(sceneSolids(doc)) === solids && JSON.stringify(sceneWaters(doc)) === waters,
  "givre is a surface effect; the water and collision geometry are unchanged",
);
for (const id of ids) {
  const b = TOWN.buildings.find((b) => b.id === id)!,
    p = frostFacade(id);
  assert(
    Number.isFinite(p.y) && Math.abs(p.x - b.x * K) < (b.w * K) / 2 && p.z > (b.z + b.d / 2 + 0.02) * K,
    "crystals lie on the visible facade, in front of the convex glazing and pastry display",
  );
}
graphics.update(false, [], false);
assert(!graphics.group.visible, "returning from replay removes the seasonal surface decoration");
let releasedMaterials = 0,
  releasedGeometries = 0;
materials.forEach((m) => m.addEventListener("dispose", () => releasedMaterials++));
geometries.forEach((g) => g.addEventListener("dispose", () => releasedGeometries++));
graphics.dispose();
graphics.dispose();
assert(
  releasedMaterials === materials.size && releasedGeometries === geometries.size,
  "all shared materials and geometry are released exactly once",
);
const spec = decorSpec("frostlantern"),
  decorated = structuredClone(doc);
decorated.objects.push({
  ...doc.objects[0]!,
  id: "frost-gift",
  mascot: undefined,
  mascotShape: undefined,
  companionId: undefined,
  prop: spec.prop,
  decorItem: decorId("frostlantern", 1),
  geometry: { ...doc.defaults.geometry, size: spec.size },
  position: [-0.4, 0.18, -0.18],
});
assert(
  decodeScene(encodeScene(decorated)).objects.at(-1)?.decorItem === "frostlantern:1",
  "the lantern and its rotation survive sharing",
);
const inventory = fresh();
inventory.pockets = [{ item: "frostlantern", quantity: 1 }];
const ledger = new FurnishingLedger(doc);
let plan = ledger.plan(decorated, inventory, true);
plan.commit();
assert(!countItem(plan.state, "frostlantern"), "install consumes the souvenir");
plan = ledger.plan(doc, plan.state);
plan.commit();
assert(countItem(plan.state, "frostlantern") === 1, "undo returns the souvenir");
plan = ledger.plan(decorated, plan.state);
plan.commit();
assert(!countItem(plan.state, "frostlantern"), "redo does not duplicate the lantern");
for (const owner of [store, partial, matched, pause, finished, protectedStore]) owner.dispose();
console.log(
  `verify-village-frost: ${assertions} assertions passed; winter walk, persistence, optional comparison and reachable facade spots`,
);
