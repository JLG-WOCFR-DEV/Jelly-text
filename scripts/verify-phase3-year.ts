// Plan 019, phase 3, lot 10: the phase's exit measure. A year played without rendering, on the real island: each
// day a scripted player picks up the day's finds, makes the tools that broke, strikes the rocks, digs the fossils,
// then plays three hours of fishing and netting. Everything goes through the game's own rules, tool wear included.
// The museum must be full before the year ends, and the player must never be left without the means to go on.
// The line before the summary is the year's figures as JSON (kept in docs/verification/020/phase3-annee.json).
import { fishShadows, JUNK } from "#world/shadows.ts";
import { islandBugs } from "#world/bugs.ts";
import { fossilDigs } from "#world/finds.ts";
import { islandRocks } from "#world/harvest.ts";
import { habitats } from "#world/habitats.ts";
import { townIsland } from "#world/island.ts";
import { CRITTERS, inHour, inMonth, monthOf, type Critter } from "#sim/critters.ts";
import {
  castLine,
  catchBug,
  caughtBug,
  caughtShadow,
  digFossil,
  digTreasure,
  dugFossil,
  reelIn,
} from "#sim/activities.ts";
import {
  MUSEUM_ROOMS,
  assessFossils,
  donatable,
  donate,
  exhibited,
  roomComplete,
  roomSpecies,
  type MuseumKind,
} from "#sim/museum.ts";
import { ROCK_HITS, goldenRock, rockHits, strikeRock } from "#sim/orchard.ts";
import { RECIPES, craft } from "#sim/catalogue.ts";
import { sell, sellPrice } from "#sim/economy.ts";
import { collect, countItem, dailyPickups } from "#sim/items.ts";
import { hash } from "#sim/clock.ts";
import { initialVillage, validateVillage, type VillageState } from "#sim/store.ts";
import { decodeSave, encodeSave } from "#save/envelope.ts";
import { createVillageDocument } from "../src/app/scene.ts";

let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
/** What the player does in a day: three hours out, a handful of casts and swings each. */
const HOURS_A_DAY = 3,
  CASTS = 5,
  SWINGS = 5;
const INGREDIENTS = ["sugar", "berlingot", "dragee"],
  HAND_TOOLS = ["rod", "net", "shovel"] as const;
const island = townIsland(),
  map = habitats(island),
  doc = createVillageDocument(),
  rocks = islandRocks(island);

// The phase's data criterion.
const count = (kind: Critter["kind"]) => CRITTERS.filter((c) => c.kind === kind).length;
assert(
  count("fish") >= 30 && count("bug") >= 30 && count("fossil") >= 20,
  `at least 30 fish, 30 bugs and 20 fossils in the tables (${count("fish")}, ${count("bug")}, ${count("fossil")})`,
);

const s: VillageState = initialVillage(new Date(2026, 0, 1, 10));
const figures = {
  catches: { fish: 0, bug: 0, fossil: 0, junk: 0 },
  strikes: 0,
  rockPay: 0,
  crafted: {} as Record<string, number>,
  sold: 0,
  pickups: 0,
  without: { rod: 0, net: 0, shovel: 0 } as Record<string, number>,
  longestWithout: { rod: 0, net: 0, shovel: 0 } as Record<string, number>,
  complete: {} as Partial<Record<MuseumKind, string>>,
  full: "",
  firstTools: "",
  byMonth: [] as { month: number; exhibited: number }[],
};
const streak: Record<string, number> = { rod: 0, net: 0, shovel: 0 };
const missing = (kind: MuseumKind) => roomSpecies(kind).filter((c) => !s.museum.donated[c.id]);

/** The museum takes what it lacks, the counter buys the rest; tools and a stock of ingredients stay in the pockets. */
function tidy() {
  assessFossils(s);
  for (const item of donatable(s)) assert(donate(s, item), `${item} is given`);
  for (let slot = s.pockets.length - 1; slot >= 0; slot--) {
    const item = s.pockets[slot]!.item;
    // One full stack of each ingredient is kept for the workshop; a second one is sold.
    if (INGREDIENTS.includes(item) && s.pockets.findIndex((p) => p.item === item) === slot) continue;
    if (sellPrice(s.day, item) > 0) figures.sold += sell(s, slot);
  }
}
const room = () => {
  if (s.pockets.length >= 19) tidy();
  return s.pockets.length < 20;
};
/** A missing tool is made as soon as the pockets hold what its recipe asks. */
function workshop() {
  for (const tool of HAND_TOOLS)
    if (
      !countItem(s, tool) &&
      Object.entries(RECIPES[tool]!).every(([item, n]) => countItem(s, item) >= n) &&
      craft(s, tool)
    )
      figures.crafted[tool] = (figures.crafted[tool] ?? 0) + 1;
}
/** The three hours that show the most species still missing this month, as a player reading the Bonbonthèque would choose. */
function hoursFor(day: string): number[] {
  const month = monthOf(day),
    wanted = [...missing("fish"), ...missing("bug")].filter((c) => inMonth(c, month));
  return Array.from({ length: 24 }, (_, h) => h)
    .map((h) => ({ h, score: wanted.filter((c) => inHour(c, h)).length, tie: hash(`${day}:hour:${h}`) }))
    .sort((a, b) => b.score - a.score || a.tie - b.tie)
    .slice(0, HOURS_A_DAY)
    .map((o) => o.h)
    .sort((a, b) => a - b);
}

let attempt = 0;
for (let date = new Date(2026, 0, 1, 12); date.getFullYear() === 2026; date.setDate(date.getDate() + 1)) {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  // The day turns as the store does it.
  s.day = day;
  s.collected = [];
  s.daily = {};
  s.requests = {};
  attempt = 0;
  // Morning: the day's finds on the ground, then the workshop.
  for (const pickup of dailyPickups(day, doc)) if (room() && collect(s, pickup)) figures.pickups++;
  workshop();
  for (const tool of HAND_TOOLS) {
    if (countItem(s, tool)) {
      streak[tool] = 0;
      continue;
    }
    figures.without[tool]!++;
    streak[tool]!++;
    figures.longestWithout[tool] = Math.max(figures.longestWithout[tool]!, streak[tool]!);
  }
  if (!figures.firstTools && HAND_TOOLS.every((tool) => countItem(s, tool))) figures.firstTools = day;
  // The shovel: rocks first (they give what tools are made of), then the treasure and the day's fossils.
  const golden = goldenRock(day, rocks.length);
  rocks.forEach((rock, n) => {
    for (let hit = rockHits(s, rock.id); hit < ROCK_HITS && countItem(s, "shovel") && room(); hit++) {
      const got = strikeRock(s, rock.id, n === golden);
      if (!got) break;
      figures.strikes++;
      if ("nuggets" in got) figures.rockPay += got.nuggets;
    }
  });
  workshop();
  if (countItem(s, "shovel") && room()) digTreasure(s);
  for (const dig of fossilDigs(map, day))
    if (countItem(s, "shovel") && room() && !dugFossil(s, dig.id) && digFossil(s, dig)) figures.catches.fossil++;
  tidy();
  workshop();
  // Three hours out. A shadow shows its place and size, not its fish: the player casts first where a missing fish could be.
  for (const hour of hoursFor(day)) {
    const month = monthOf(day),
      wantedFish = missing("fish").filter((c) => inMonth(c, month) && inHour(c, hour));
    const shadows = [...fishShadows(map, day, hour + 0.5)]
      .filter((f) => !caughtShadow(s, f.id))
      .sort(
        (a, b) =>
          Number(wantedFish.some((c) => c.place === b.place && c.shadow === b.size)) -
          Number(wantedFish.some((c) => c.place === a.place && c.shadow === a.size)),
      );
    for (const shadow of shadows.slice(0, CASTS)) {
      if (!countItem(s, "rod") || !room()) break;
      const line = castLine(day, attempt++, 0, shadow);
      if (reelIn(s, line, line.bite + 0.1)) {
        if (shadow.catch in JUNK) figures.catches.junk++;
        else figures.catches.fish++;
      }
    }
    // A bug is seen for what it is: the missing ones first.
    const wantedBugs = new Set(missing("bug").map((c) => c.id));
    const bugs = [...islandBugs(map, day, hour)]
      .filter((b) => !caughtBug(s, b.id))
      .sort((a, b) => Number(wantedBugs.has(b.catch)) - Number(wantedBugs.has(a.catch)));
    for (const bug of bugs.slice(0, SWINGS)) {
      if (!countItem(s, "net") || !room()) break;
      if (catchBug(s, bug)) figures.catches.bug++;
    }
    tidy();
    workshop();
  }
  for (const { kind } of MUSEUM_ROOMS)
    if (!figures.complete[kind] && roomComplete(s, kind)) figures.complete[kind] = day;
  if (!figures.full && MUSEUM_ROOMS.every((r) => roomComplete(s, r.kind))) figures.full = day;
  if (date.getDate() === 1 || day === "2026-12-31")
    figures.byMonth.push({
      month: date.getMonth() + 1,
      exhibited: MUSEUM_ROOMS.reduce((n, r) => n + exhibited(s, r.kind), 0),
    });
}

const total = MUSEUM_ROOMS.reduce((n, r) => n + roomSpecies(r.kind).length, 0),
  unfound = MUSEUM_ROOMS.flatMap((r) => missing(r.kind).map((c) => c.id));
// The exit criterion: the museum is full within the year, no species out of reach.
assert(!unfound.length, `the museum is full within the year (missing ${unfound.join(", ")})`);
assert(
  figures.full &&
    figures.full <= "2026-12-31" &&
    exhibited(s, "fish") + exhibited(s, "bug") + exhibited(s, "fossil") === total,
  `all ${total} species are exhibited (${figures.full})`,
);
// Rarity and seasons still matter: no room is complete within the first month.
assert(
  Object.values(figures.complete).every((day) => day! > "2026-01-31"),
  `a room fills within January: ${JSON.stringify(figures.complete)}`,
);
// The loop holds: the first tools are made in the first days, and a broken tool is never missing for long.
assert(
  figures.firstTools && figures.firstTools <= "2026-01-03",
  `the three tools are made within three days (${figures.firstTools})`,
);
assert(
  HAND_TOOLS.every((tool) => figures.longestWithout[tool]! <= 2),
  `no tool is missing more than two days running: ${JSON.stringify(figures.longestWithout)}`,
);
assert(
  HAND_TOOLS.every(
    (tool) => (s.tools.broken[tool] ?? 0) >= 2 && (figures.crafted[tool] ?? 0) > (s.tools.broken[tool] ?? 0) - 1,
  ),
  `tools break and are made again: ${JSON.stringify(s.tools.broken)}`,
);
assert(
  s.nuggets === figures.sold + figures.rockPay && s.nuggets > 10000,
  `every pépite comes from the counter or a golden rock, and a year pays (${s.nuggets})`,
);
// The year's save is a valid save, and it survives the file format.
const now = new Date(2026, 11, 31, 12);
assert(
  JSON.stringify(validateVillage(structuredClone(s), now)) === JSON.stringify(s),
  "the year's state is a valid village",
);
assert(
  JSON.stringify(decodeSave(encodeSave(s, now), now).state) === JSON.stringify(s),
  "and it survives the save file",
);

console.log(JSON.stringify({ total, unfound, nuggets: s.nuggets, broken: s.tools.broken, ...figures }));
console.log(
  `verify-phase3-year: ${assertions} assertions passed · musée complet le ${figures.full} (poissons ${figures.complete.fish}, insectes ${figures.complete.bug}, fossiles ${figures.complete.fossil}) · ${figures.catches.fish} poissons, ${figures.catches.bug} insectes, ${figures.catches.fossil} fossiles, ${figures.catches.junk} rebuts · outils cassés ${JSON.stringify(s.tools.broken)} · ${s.nuggets} pépites`,
);
