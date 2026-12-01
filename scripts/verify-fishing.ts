// Plan 019, phase 3, lot 3: fish shadows along the shores, each with its catch drawn from the table of its place and
// hour; the four old catches are rare junk. Over a year, every fish of the table swims by as a shadow.
import {
  CAST_REACH,
  JUNK,
  JUNK_ODDS,
  fishShadows,
  fishingShores,
  shadowLength,
  shadowName,
  swimAt,
  type FishShadow,
} from "#world/shadows.ts";
import { habitatOf, habitats, inWater } from "#world/habitats.ts";
import { groundAt, landBlocks, tileOf, townIsland } from "#world/island.ts";
import { CRITTERS, critter, inHour, inMonth, monthOf } from "#sim/critters.ts";
import { castLine, caughtShadow, fishingPhase, reelIn } from "#sim/activities.ts";
import { initialVillage } from "#sim/store.ts";
import { dayKey } from "#sim/clock.ts";
import { itemName } from "#sim/items.ts";
import { sell, sellPrice } from "#sim/economy.ts";
import { dryPoint } from "#sim/items.ts";
import { createVillageDocument } from "../src/app/scene.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const map = habitats(townIsland()),
  doc = createVillageDocument();
const isFish = (id: string) => critter(id)?.kind === "fish";

// Shores: water beside a bank, where the shadow's whole swim stays in open water and a line reaches it from dry land.
const shores = fishingShores(map);
assert(fishingShores(map) === shores, "the shores are found once per island");
for (const place of ["sea", "mouth", "river"] as const)
  assert(
    shores.filter((s) => s.place === place).length >= 4,
    `some ${place} shore (${shores.filter((s) => s.place === place).length} tiles)`,
  );
// From the farthest a line reaches inward: past a beach, dry land shows up on the first ring.
const bank = (x: number, z: number, reach: number) => {
  for (let r = CAST_REACH - reach - 0.01; r >= 0.04; r -= 0.01)
    for (let a = 0; a < 16; a++) {
      const px = x + Math.cos((a * Math.PI) / 8) * r,
        pz = z + Math.sin((a * Math.PI) / 8) * r;
      if (dryPoint(doc, px, pz, 0.005)) return true;
    }
  return false;
};
const unreachable = shores.filter((s) => !bank(s.x, s.z, s.reach));
assert(
  unreachable.length === 0,
  `every shore tile is fished from dry land (${unreachable
    .map((s) => `${s.place}@${s.i},${s.j}`)
    .slice(0, 8)
    .join(" ")})`,
);

// The strip of land beside an island river (landBlocks) is not water, though its tile is a river tile.
const strips = landBlocks(townIsland()).filter((b) => {
  const t = tileOf(townIsland(), (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
  return t && groundAt(townIsland(), t.i, t.j) === "river";
});
assert(
  strips.length > 0 && strips.every((b) => !inWater(map, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)),
  `river-side strips are land (${strips.length})`,
);

// A day's shadows: the same for the same hour, apart from each other, in water the whole time they swim.
const day = "2026-10-22",
  shadows = fishShadows(map, day, 10.4);
assert(fishShadows(map, day, 10.9) === shadows, "an hour keeps its shadows");
assert(
  JSON.stringify(fishShadows(map, day, 11)) !== JSON.stringify(shadows) &&
    JSON.stringify(fishShadows(map, day, 10)) === JSON.stringify(shadows),
  "the next hour brings other shadows, and this one comes back the same",
);
assert(new Set(shadows.map((s) => s.id)).size === shadows.length, "shadow ids are unique");
for (const place of ["sea", "mouth", "river"] as const)
  assert(shadows.filter((s) => s.place === place).length >= 2, `at least two shadows in the ${place}`);
for (const a of shadows)
  for (const b of shadows) if (a !== b) assert(Math.hypot(a.x - b.x, a.z - b.z) > 0.2, "shadows keep apart");
for (const s of shadows) {
  assert(habitatOf(map, s.x, s.z) === s.place, `${s.id} swims in its place`);
  for (let t = 0; t < 60; t += 0.7) {
    const p = swimAt(s, t),
      half = shadowLength(s.size) / 2;
    assert(
      inWater(map, p.x, p.z) && inWater(map, p.x + Math.sin(p.heading) * half, p.z + Math.cos(p.heading) * half),
      `${s.id} stays in open water at ${t.toFixed(1)} s`,
    );
  }
  const a = swimAt(s, 3),
    b = swimAt(s, 3.05);
  assert(Math.hypot(b.x - a.x, b.z - a.z) < 0.01, "a shadow swims slowly");
}
assert(shadows.length >= 12 && shadows.length <= 40, `a fair number of shadows (${shadows.length})`);
assert(
  shadowName(1) === "Toute petite ombre" && shadowName(6) === "Ombre énorme" && shadowLength(6) > 2 * shadowLength(1),
  "sizes read and show apart",
);

// A year of shadows: catches follow the table of the place, month and hour; junk is rare; every fish swims by.
const seen = new Set<string>(),
  junk = new Map<string, number>();
let total = 0,
  wrong = 0;
for (let date = new Date(2026, 0, 1, 12); date.getFullYear() === 2026; date.setDate(date.getDate() + 1)) {
  const d = dayKey(date),
    month = monthOf(d);
  for (let hour = 0; hour < 24; hour++)
    for (const s of fishShadows(map, d, hour + 0.5)) {
      total++;
      if (s.catch in JUNK) {
        junk.set(s.catch, (junk.get(s.catch) ?? 0) + 1);
        continue;
      }
      const fish = critter(s.catch);
      seen.add(s.catch);
      if (
        !fish ||
        fish.kind !== "fish" ||
        fish.place !== s.place ||
        !inMonth(fish, month) ||
        !inHour(fish, hour) ||
        fish.shadow !== s.size
      )
        wrong++;
    }
}
assert(wrong === 0, `${wrong} shadows hide a fish out of its place or season`);
const junkTotal = [...junk.values()].reduce((a, b) => a + b, 0),
  rate = junkTotal / total;
assert(rate > 0.5 / JUNK_ODDS && rate < 2 / JUNK_ODDS, `junk is rare (${(rate * 100).toFixed(1)} %)`);
assert(
  Object.keys(JUNK).every((id) => (junk.get(id) ?? 0) > 0),
  "all four old catches still turn up",
);
assert((junk.get("licorice-boot") ?? 0) < (junk.get("marshmallow") ?? 0), "the boot is the rarest junk");
const missing = CRITTERS.filter((c) => c.kind === "fish" && !seen.has(c.id));
assert(missing.length === 0, `every fish swims by during the year (missing ${missing.map((c) => c.id).join(", ")})`);

// Casting at a shadow: the bite brings in its catch once, and the shadow is gone for the day; a miss keeps it.
const s = initialVillage(new Date(2026, 9, 22, 10)),
  target = shadows.find((f) => isFish(f.catch)) as FishShadow;
const miss = castLine(s.day, 0, 0, target);
assert(
  !reelIn(s, miss, miss.bite + 0.6) && fishingPhase(miss, miss.bite + 0.6) === "escaped" && !caughtShadow(s, target.id),
  "a missed strike leaves the shadow",
);
const hit = castLine(s.day, 1, 0, target);
assert(
  reelIn(s, hit, hit.bite + 0.2) && caughtShadow(s, target.id),
  "a timed strike lands the catch and the shadow leaves",
);
assert(
  s.pockets.some((p) => p.item === target.catch) && s.collection[target.catch] === s.day,
  "the fish is in the pockets and noted",
);
const again = castLine(s.day, 2, 0, target);
assert(
  !reelIn(s, again, again.bite + 0.2) &&
    s.pockets.filter((p) => p.item === target.catch).reduce((n, p) => n + p.quantity, 0) === 1,
  "a caught shadow gives nothing more, even struck in time",
);
assert(itemName(target.catch) === critter(target.catch)!.name, "the pockets name the fish");
const price = sellPrice(s.day, target.catch),
  before = s.nuggets;
assert(price === critter(target.catch)!.sell, "the counter pays the table price");
assert(
  sell(
    s,
    s.pockets.findIndex((p) => p.item === target.catch),
  ) === price && s.nuggets === before + price,
  "the fish sells",
);
const full = initialVillage(new Date(2026, 9, 22, 10));
full.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
const blocked = castLine(full.day, 0, 0, target);
assert(
  !reelIn(full, blocked, blocked.bite + 0.2) && !caughtShadow(full, target.id),
  "full pockets leave the shadow to try again",
);

console.log(
  `verify-fishing: ${assertions} assertions passed; ${shadows.length} shadows an hour, ${shores.length} shore tiles, junk ${(rate * 100).toFixed(1)} %, ${seen.size} fish over the year`,
);
