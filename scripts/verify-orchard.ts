// Plan 019, phase 3, lot 7: the island's fruit trees and rocks. Where they stand, what a shake and a strike give, the save.
import { FRUIT_OF, FRUITS_PER_TREE, fallenFruit, fruitTrees, islandRocks } from "#world/harvest.ts";
import { habitatOf, habitats } from "#world/habitats.ts";
import { LEVEL_TOP, islandDecor, townIsland } from "#world/island.ts";
import {
  FRUIT_REGROW,
  GOLDEN_NUGGETS,
  ROCK_HITS,
  bearsFruit,
  goldenRock,
  rockHits,
  rockYield,
  shakeFruitTree,
  shakenToday,
  strikeRock,
  validateOrchard,
} from "#sim/orchard.ts";
import { ITEMS, collect, itemName } from "#sim/items.ts";
import { sellPrice } from "#sim/economy.ts";
import { initialVillage, validateVillage } from "#sim/store.ts";
import { decodeSave, encodeSave, MODULE_VERSIONS } from "#save/envelope.ts";
import { dayKey } from "#sim/clock.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const throws = (run: () => unknown) => {
  try {
    run();
    return false;
  } catch {
    return true;
  }
};
const island = townIsland(),
  map = habitats(island),
  trees = fruitTrees(island),
  rocks = islandRocks(island),
  decor = islandDecor(island);

// Every island tree bears one fruit of its flavour, hung on its canopy; every gumdrop is a rock.
assert(
  trees.length === decor.filter((d) => d.kind === "tree").length && trees.length >= 10,
  `the island's trees bear fruit (${trees.length})`,
);
assert(
  rocks.length === decor.filter((d) => d.kind === "gumdrop").length && rocks.length >= 4,
  `the island's gumdrops are rocks (${rocks.length})`,
);
assert(
  Object.values(FRUIT_OF).every((id) => ITEMS.some((i) => i.id === id) && sellPrice("2026-10-22", id) > 0) &&
    ITEMS.some((i) => i.id === "gum-shard"),
  "fruits and gum shards are sellable items",
);
assert(new Set(trees.map((t) => t.fruit)).size === 2, "both fruits grow on the island");
for (const t of trees) {
  assert(t.hanging.length === FRUITS_PER_TREE, `${t.id} has three fruits`);
  for (const h of t.hanging) {
    const r = Math.hypot(h.x - t.x, h.z - t.z);
    assert(
      r > 0.03 && r < 0.16 && h.y > t.ground + 0.05 && h.y < t.ground + 0.26,
      `${t.id}: a fruit hangs on the canopy (${r.toFixed(3)} m out, ${(h.y - t.ground).toFixed(3)} m up)`,
    );
  }
  const fallen = fallenFruit(t, "2026-10-22");
  assert(
    fallen.length === FRUITS_PER_TREE && new Set(fallen.map((f) => f.id)).size === FRUITS_PER_TREE,
    `${t.id} drops three fruits`,
  );
  for (const f of fallen) {
    const h = habitatOf(map, f.x, f.z);
    assert(
      f.item === t.fruit &&
        f.y === t.ground &&
        (h === "meadow" || h === "plateau") &&
        f.y === LEVEL_TOP[h === "plateau" ? 2 : 1],
      `${f.id} lies on its tree's own grass`,
    );
    assert(
      !decor.some((d) => d.id !== t.id && Math.hypot(d.x - f.x, d.z - f.z) < 0.05),
      `${f.id} is clear of other trunks and rocks`,
    );
  }
}

// Shaking: three fruits, then none for three days; picking them up keeps them.
const s = initialVillage(new Date(2026, 9, 22, 10)),
  tree = trees[0]!;
assert(
  bearsFruit(s, tree.id) && shakeFruitTree(s, tree.id) && !bearsFruit(s, tree.id) && !shakeFruitTree(s, tree.id),
  "a tree is shaken once",
);
assert(shakenToday(s).join() === tree.id && s.orchard.shaken[tree.id] === s.day, "the save keeps the day");
const fruit = fallenFruit(tree, s.day)[0]!;
assert(
  collect(s, fruit) && s.pockets.some((p) => p.item === tree.fruit) && s.collection[tree.fruit] === s.day,
  "a fallen fruit is picked up and noted",
);
assert(
  !shakeFruitTree(s, "town-tree-0") && !shakeFruitTree(s, "gumdrop-1-1"),
  "only the island's trees are shaken for fruit",
);
const later = (n: number) => ({ ...s, day: dayKey(new Date(2026, 9, 22 + n, 10)) });
assert(
  !bearsFruit(later(FRUIT_REGROW - 1), tree.id) && bearsFruit(later(FRUIT_REGROW), tree.id),
  "fruits grow back on the third day",
);
assert(!shakenToday(later(1)).length, "yesterday's fruits are gone");
const back = { ...s, day: "2026-10-20" };
assert(!bearsFruit(back, tree.id), "turning the clock back never regrows a tree");
const next = structuredClone(later(FRUIT_REGROW));
next.orchard.shaken[trees[1]!.id] = next.day;
assert(
  shakeFruitTree(next, tree.id) &&
    next.orchard.shaken[tree.id] === next.day &&
    next.orchard.shaken[trees[1]!.id] === next.day,
  "a regrown tree is shaken again",
);
const tidy = structuredClone(later(10));
tidy.orchard.shaken[trees[2]!.id] = dayKey(new Date(2026, 9, 31, 10));
assert(
  shakeFruitTree(tidy, trees[1]!.id) && !(tree.id in tidy.orchard.shaken) && trees[2]!.id in tidy.orchard.shaken,
  "long-regrown trees leave the save",
);

// Rocks: three strikes a day, the golden one pays pépites, full pockets keep the strike.
const day = "2026-10-22",
  golden = goldenRock(day, rocks.length);
assert(
  golden >= 0 && golden < rocks.length && goldenRock(day, rocks.length) === golden,
  "one golden rock a day, the same all day",
);
assert(
  new Set(Array.from({ length: 30 }, (_, n) => goldenRock(dayKey(new Date(2026, 9, n + 1, 10)), rocks.length))).size >
    5,
  "the golden rock moves from day to day",
);
const r = initialVillage(new Date(2026, 9, 22, 10)),
  plain = rocks[(golden + 1) % rocks.length]!,
  gold = rocks[golden]!;
for (let n = 0; n < ROCK_HITS; n++) {
  const got = strikeRock(r, plain.id, false);
  assert(
    got && "item" in got && ["gum-shard", "sugar", "berlingot"].includes(got.item) && r.collection[got.item],
    `strike ${n + 1} gives a find`,
  );
}
assert(!strikeRock(r, plain.id, false) && rockHits(r, plain.id) === ROCK_HITS, "a rock gives three strikes a day");
const before = r.nuggets;
for (let n = 0; n < ROCK_HITS; n++)
  assert(
    (strikeRock(r, gold.id, true) as { nuggets: number })?.nuggets === GOLDEN_NUGGETS * (n + 1),
    `golden strike ${n + 1}`,
  );
assert(r.nuggets === before + GOLDEN_NUGGETS * 6, "the golden rock pays 20, 40 and 60 pépites");
const full = initialVillage(new Date(2026, 9, 22, 10));
full.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
assert(!strikeRock(full, plain.id, false) && rockHits(full, plain.id) === 0, "full pockets keep the strike");
const tally = new Map<string, number>();
for (let n = 0; n < 3000; n++) {
  const y = rockYield(day, `gumdrop-${n}`, n % 3, false) as { item: string };
  tally.set(y.item, (tally.get(y.item) ?? 0) + 1);
}
assert(
  (tally.get("gum-shard") ?? 0) > (tally.get("sugar") ?? 0) &&
    (tally.get("sugar") ?? 0) > (tally.get("berlingot") ?? 0) * 2 &&
    (tally.get("berlingot") ?? 0) > 0,
  "mostly gum shards, then sugar, a berlingot now and then",
);
assert(itemName("gum-shard") === "Éclat de gomme", "the gum shard has its name");

// The save: its own module, lossless; older saves start with every tree bearing; a damaged orchard is rejected.
const text = encodeSave(s, new Date(2026, 9, 22, 10)),
  envelope = JSON.parse(text);
assert(
  envelope.modules.orchard.version === MODULE_VERSIONS.orchard && !("orchard" in envelope.modules.village.data),
  "the orchard is its own module",
);
assert(
  JSON.stringify(decodeSave(text, new Date(2026, 9, 22, 10)).state.orchard) === JSON.stringify(s.orchard),
  "the orchard survives a reload",
);
delete envelope.modules.orchard;
assert(
  !Object.keys(decodeSave(JSON.stringify(envelope), new Date(2026, 9, 22, 10)).state.orchard.shaken).length,
  "a save from before the orchard has every tree bearing",
);
assert(
  throws(() => validateOrchard({ version: 1, shaken: { "town-tree-0": day } })) &&
    throws(() => validateOrchard({ version: 1, shaken: { [tree.id]: "hier" } })) &&
    throws(() => validateOrchard({ version: 2, shaken: {} })),
  "a damaged orchard is rejected",
);
assert(
  throws(() =>
    validateVillage(
      { ...initialVillage(new Date(2026, 9, 22, 10)), orchard: { version: 1, shaken: [] } },
      new Date(2026, 9, 22, 10),
    ),
  ),
  "the village refuses a damaged orchard",
);

console.log(`verify-orchard: ${assertions} assertions passed; ${trees.length} fruit trees, ${rocks.length} rocks`);
