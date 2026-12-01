import { buy, sell, shopStock, itemOfDay, sellPrice, PRICES } from "#sim/economy.ts";
import { initialVillage } from "#sim/store.ts";
let assertions = 0;
function assert(v: unknown, m: string) {
  assertions++;
  if (!v) throw Error(m);
}
const s = initialVillage(new Date(2026, 9, 22, 10));
s.pockets = [{ item: "sugar", quantity: 10 }];
const earned = sell(s, 0);
assert(earned >= 80 && s.nuggets === earned && !s.pockets.length, "ten basic finds buy a small decoration");
assert(buy(s, "bench") && s.nuggets === earned - 80, "bench purchase");
assert(!buy(s, "bench"), "one daily stock copy");
const before = JSON.stringify(s);
assert(!buy(s, "bear") && JSON.stringify(s) === before, "insufficient funds atomic");
assert(
  shopStock(s.day).length === 5 && shopStock(s.day, 2).length === 7,
  "four decorations and recipe, market adds two",
);
assert(
  sellPrice(s.day, itemOfDay(s.day)) === Math.round(PRICES[itemOfDay(s.day)]! * 1.2),
  "daily twenty percent bonus",
);
let income = 0;
const visits = [];
for (let d = 22; d < 29; d++) {
  const day = `2026-10-${d}`,
    v = initialVillage(new Date(2026, 9, d, 10));
  v.day = day;
  v.pockets = [
    { item: "sugar", quantity: 10 },
    { item: "berlingot", quantity: 4 },
    { item: "dragee", quantity: 2 },
  ];
  while (v.pockets.length) sell(v, 0);
  income += v.nuggets;
  visits.push({ day, income: v.nuggets });
  assert(v.nuggets >= 80 && v.nuggets < 800, "average ten-minute visit buys small but not rare");
}
assert(income >= 950, "rare object reachable over several visits");
console.log(JSON.stringify({ kind: "village-economy", assertions, visits, total: income }));
