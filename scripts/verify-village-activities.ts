import { shakeTree, castLine, fishingPhase, reelIn, catchBug, digTreasure } from "#sim/activities.ts";
import { initialVillage } from "#sim/store.ts";
let assertions = 0;
const assert = (v: unknown, m: string) => {
  assertions++;
  if (!v) throw Error(m);
};
const s = initialVillage(new Date(2026, 9, 22, 10)),
  shadow = { id: "10-river-0", catch: "syrup-gudgeon" };
assert(shakeTree(s, 0) >= 1 && !shakeTree(s, 0), "one shake per tree per day");
for (let i = 0; i < 40; i++) {
  const f = castLine(s.day, i, 4, shadow);
  assert(JSON.stringify(f) === JSON.stringify(castLine(s.day, i, 4, shadow)), "seeded catch");
  assert(f.bite >= 5.5 && f.bite <= 8, "bounded delay");
  assert(
    fishingPhase(f, f.bite - 0.001) === "waiting" &&
      fishingPhase(f, f.bite + 0.5) === "bite" &&
      fishingPhase(f, f.bite + 0.501) === "escaped",
    "half-second bite window",
  );
  assert(fishingPhase(f, f.bite + 0.9, true) === "bite", "accessible one-second window");
}
const f = castLine(s.day, 0, 0, shadow);
assert(
  !reelIn(s, f, f.bite - 0.1) && reelIn(s, f, f.bite + 0.2) && !reelIn(s, f, f.bite + 0.3),
  "success only during bite, once per cast",
);
const bug = { id: "23-water-0", catch: "sugar-firefly" };
assert(catchBug(s, bug) && !catchBug(s, bug), "once per bug");
assert(digTreasure(s) && !digTreasure(s), "one daily treasure");
s.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
const before = JSON.stringify(s);
assert(
  !catchBug(s, { id: "23-water-1", catch: "sugar-firefly" }) && JSON.stringify(s) === before,
  "full bag leaves the bug where it is",
);
console.log(`verify-village-activities: ${assertions} assertions passed`);
