// Plan 019, phase 3, lot 9: tools wear out. What counts as a use, when a tool breaks, what the save keeps.
import {
  TOOLS,
  chooseDeed,
  durability,
  heldTool,
  holdTool,
  initialTools,
  ownedTools,
  toolLeft,
  useTool,
  validateTools,
} from "#sim/tools.ts";
import { GESTURES, toolSwing } from "../src/graphics/held-tool.ts";
import { castLine, catchBug, digFossil, digTreasure, reelIn, shakeTree } from "#sim/activities.ts";
import { strikeRock } from "#sim/orchard.ts";
import { WATERING_CAN, plant, plantId, plotKey, uproot, water } from "#sim/garden.ts";
import { craft, RECIPES } from "#sim/catalogue.ts";
import { collect, countItem, ITEMS, takeItem } from "#sim/items.ts";
import { initialVillage, validateVillage, type VillageState } from "#sim/store.ts";
import { decodeSave, encodeSave, MODULE_VERSIONS } from "#save/envelope.ts";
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
const now = new Date(2026, 9, 22, 10),
  fresh = (...tools: string[]): VillageState => {
    const s = initialVillage(now);
    s.pockets = tools.map((item) => ({ item, quantity: 1 }));
    return s;
  };

// Four tools wear; nothing else does.
assert(
  TOOLS.map((t) => t.id).join() === "rod,net,shovel,watering-can" &&
    TOOLS.every((t) => Number.isInteger(t.durability) && t.durability >= 20),
  "the rod, the net, the shovel and the watering can wear",
);
assert(
  durability("rod") === 30 && durability("shovel") === 100 && durability("bench") === 0 && durability("sugar") === 0,
  "durability comes from the items table",
);
assert(
  TOOLS.every((t) => RECIPES[t.id] && initialVillage(now).recipes.includes(t.id)),
  "every tool that breaks can be made again from the start",
);
assert(ITEMS.filter((i) => i.durability !== undefined).length === TOOLS.length, "only tools carry a durability");

// A use counts against the tool held; the last one breaks it, after the job is done.
const s = fresh("rod");
assert(toolLeft(s, "rod") === 30 && toolLeft(s, "net") === 0, "a new rod has thirty uses; no net, no uses");
for (let n = 1; n < 30; n++) assert(!useTool(s, "rod") && toolLeft(s, "rod") === 30 - n, `use ${n} wears the rod`);
assert(
  useTool(s, "rod") &&
    !countItem(s, "rod") &&
    toolLeft(s, "rod") === 0 &&
    s.tools.broken.rod === 1 &&
    !("rod" in s.tools.wear),
  "the thirtieth use breaks it",
);
assert(
  !useTool(s, "rod") && s.tools.broken.rod === 1 && !useTool(s, "bench") && !useTool(s, "sugar"),
  "no tool, nothing counted; furniture and finds never wear",
);
// A second tool of the kind starts new.
const two = fresh();
two.pockets = [{ item: "net", quantity: 2 }];
for (let n = 0; n < 30; n++) useTool(two, "net");
assert(
  countItem(two, "net") === 1 && toolLeft(two, "net") === 30 && two.tools.broken.net === 1,
  "the next net starts new",
);
// Made again at the workshop, it is new too.
s.pockets.push({ item: "sugar", quantity: 3 }, { item: "berlingot", quantity: 2 });
assert(craft(s, "rod") && toolLeft(s, "rod") === 30, "a rod made again is new");

// Wear belongs to the tool in use (relecture de Codex, lot 9). A worn rod put down or offered takes its wear away:
// the village's validation, which follows every change, forgets it, and a rod made afterwards is new.
const worn = fresh("rod");
worn.pockets.push({ item: "sugar", quantity: 3 }, { item: "berlingot", quantity: 2 });
for (let n = 0; n < 29; n++) useTool(worn, "rod");
worn.pockets = takeItem(worn.pockets, "rod")!;
const settled = validateVillage(worn, now);
assert(
  !("rod" in settled.tools.wear) && craft(settled, "rod") && toolLeft(settled, "rod") === 30,
  "a rod made after the worn one left is new",
);
// Picked up again from the ground, the same rod is as worn as it was; it does not come back new.
const ground = fresh("rod");
for (let n = 0; n < 29; n++) useTool(ground, "rod");
const lying = { id: "drop-1", item: "rod", x: 0, z: 0, wear: ground.tools.wear.rod! };
ground.pockets = takeItem(ground.pockets, "rod")!;
const emptied = validateVillage(ground, now);
assert(
  collect(emptied, lying) && toolLeft(emptied, "rod") === 1 && validateVillage(emptied, now).tools.wear.rod === 29,
  "a worn rod picked up again is still worn",
);
// Beside a newer one in use, the more worn of the two is the one in use: no use is gained by juggling.
const pair = fresh("rod");
for (let n = 0; n < 4; n++) useTool(pair, "rod");
assert(
  collect(pair, { id: "drop-2", item: "rod", x: 0, z: 0, wear: 20 }) &&
    countItem(pair, "rod") === 2 &&
    toolLeft(pair, "rod") === 10,
  "two rods: the more worn is in use",
);
assert(
  collect(fresh(), { id: "drop-3", item: "sugar", x: 0, z: 0 }) &&
    collect(fresh("net"), { id: "drop-4", item: "rod", x: 0, z: 0 }),
  "a find or a new tool carries no wear",
);
// A spare put down leaves the wear with the tool that stays.
const spare = fresh();
spare.pockets = [{ item: "net", quantity: 2 }];
for (let n = 0; n < 7; n++) useTool(spare, "net");
spare.pockets = takeItem(spare.pockets, "net")!;
assert(validateVillage(spare, now).tools.wear.net === 7, "putting a spare down keeps the wear of the one in use");

// What counts: a catch, a netted bug, a fossil, the treasure, a strike on a rock, a plant dug up, a watering.
const fish = fresh("rod"),
  line = castLine(fish.day, 0, 0, { id: "shadow", catch: "berlingot-sardine" });
assert(reelIn(fish, line, line.bite + 0.1) && toolLeft(fish, "rod") === 29, "a catch wears the rod");
const missed = fresh("rod"),
  late = castLine(missed.day, 0, 0, { id: "shadow", catch: "berlingot-sardine" });
assert(!reelIn(missed, late, late.bite + 5) && toolLeft(missed, "rod") === 30, "a missed bite does not");
const bug = fresh("net");
assert(
  catchBug(bug, { id: "b1", catch: "sugar-ant" }) &&
    toolLeft(bug, "net") === 29 &&
    !catchBug(bug, { id: "b1", catch: "sugar-ant" }) &&
    toolLeft(bug, "net") === 29,
  "a netted bug wears the net, once",
);
const dig = fresh("shovel");
assert(
  digFossil(dig, { id: "d1", catch: "amber-trilobite" }) &&
    digTreasure(dig) &&
    strikeRock(dig, "gumdrop-1-1", false) &&
    strikeRock(dig, "gumdrop-2-2", true) &&
    toolLeft(dig, "shovel") === 96,
  "a fossil, the treasure and two strikes wear the shovel four times",
);
const garden = fresh("shovel", WATERING_CAN, plantId("mint", "red")),
  tile = plotKey(5, 5);
assert(
  plant(garden, tile, plantId("mint", "red"), true) &&
    toolLeft(garden, "shovel") === 100 &&
    toolLeft(garden, WATERING_CAN) === 100,
  "planting uses no tool",
);
assert(
  water(garden, tile) &&
    toolLeft(garden, WATERING_CAN) === 99 &&
    !water(garden, tile) &&
    toolLeft(garden, WATERING_CAN) === 99,
  "a watering wears the can, once a day",
);
assert(uproot(garden, tile) && toolLeft(garden, "shovel") === 99, "digging a plant up wears the shovel");
const hands = fresh();
assert(shakeTree(hands, 0) > 0 && !Object.keys(hands.tools.wear).length, "shaking a tree uses no tool");
// The last use still brings its catch in, and full pockets cost no use.
const last = fresh("net");
last.tools.wear.net = 29;
assert(
  catchBug(last, { id: "b2", catch: "sugar-ant" }) &&
    !countItem(last, "net") &&
    last.pockets.some((p) => p.item === "sugar-ant") &&
    last.tools.broken.net === 1,
  "the net breaks on its last bug, which is caught",
);
const full = fresh();
full.pockets = [
  { item: "net", quantity: 1 },
  ...Array.from({ length: 19 }, (_, i) => ({ item: `full-${i}`, quantity: 10 })),
];
assert(
  !catchBug(full, { id: "b3", catch: "sugar-ant" }) && toolLeft(full, "net") === 30,
  "full pockets: no catch, no wear",
);

// A month of steady play breaks tools at the pace of their durability, and each can always be made again.
const month = fresh("rod", "net", "shovel", WATERING_CAN);
let made = 0;
for (let d = 0; d < 30; d++)
  for (let n = 0; n < 10; n++)
    for (const tool of ["rod", "net", "shovel", WATERING_CAN]) {
      if (!countItem(month, tool)) {
        month.pockets.push(...Object.entries(RECIPES[tool]!).map(([item, quantity]) => ({ item, quantity })));
        assert(craft(month, tool), `${tool} is made again`);
        made++;
      }
      useTool(month, tool);
    }
assert(
  month.tools.broken.rod === 10 &&
    month.tools.broken.net === 10 &&
    month.tools.broken.shovel === 3 &&
    month.tools.broken[WATERING_CAN] === 3 &&
    made === 22,
  "three hundred uses break ten rods, ten nets, three shovels and three cans",
);

// The save: its own module, lossless; older saves start with new tools; a damaged one is rejected.
const text = encodeSave(dig, now),
  envelope = JSON.parse(text);
assert(
  envelope.modules.tools.version === MODULE_VERSIONS.tools && !("tools" in envelope.modules.village.data),
  "the tools' wear is its own module",
);
assert(
  JSON.stringify(decodeSave(text, now).state.tools) === JSON.stringify(dig.tools) &&
    decodeSave(text, now).state.tools.wear.shovel === 4,
  "wear survives a reload",
);
delete envelope.modules.tools;
assert(
  JSON.stringify(decodeSave(JSON.stringify(envelope), now).state.tools) === JSON.stringify(initialTools()),
  "a save from before the wear has new tools",
);
assert(
  decodeSave(
    JSON.stringify({
      ...envelope,
      modules: { ...envelope.modules, tools: { version: MODULE_VERSIONS.tools + 1, data: {} } },
    }),
    now,
  ).protected,
  "a newer wear module is never overwritten",
);
assert(
  throws(() => validateTools({ version: 1, wear: { rod: 30 }, broken: {} })) &&
    throws(() => validateTools({ version: 1, wear: { bench: 1 }, broken: {} })) &&
    throws(() => validateTools({ version: 1, wear: { rod: -1 }, broken: {} })) &&
    throws(() => validateTools({ version: 1, wear: {}, broken: { rod: 1.5 } })) &&
    throws(() => validateTools({ version: 1, wear: [], broken: {} })),
  "a damaged wear module is rejected",
);
assert(
  throws(() => validateVillage({ ...fresh(), tools: { version: 1, wear: { rod: 99 }, broken: {} } }, now)),
  "the village refuses a damaged wear module",
);

// Plan 020, C3: the tool in hand. A saved state; what the action key does depends on it.
{
  const s = fresh();
  s.pockets = [
    { item: "rod", quantity: 1 },
    { item: "net", quantity: 2 },
    { item: "shovel", quantity: 1 },
    { item: "bench", quantity: 1 },
  ];
  assert(
    s.tools.version === 2 && s.tools.held === null && heldTool(s) === null,
    "a new village starts with empty hands",
  );
  assert(
    ownedTools(s).join() === "rod,net,shovel",
    "the pockets' tools, in the catalogue's order: what a wheel offers",
  );
  assert(
    !holdTool(s, "watering-can") && !holdTool(s, "bench") && !holdTool(s, "nothing") && heldTool(s) === null,
    "only a tool of the pockets can be taken in hand",
  );
  assert(
    holdTool(s, "net") && heldTool(s) === "net" && holdTool(s, "rod") && heldTool(s) === "rod",
    "a tool is taken, then another",
  );
  assert(holdTool(s, null) && heldTool(s) === null, "and put away");
  // The hand is saved, in the tools' module, and a save from before it opens with empty hands.
  holdTool(s, "shovel");
  const kept = decodeSave(encodeSave(s, now), now).state;
  assert(heldTool(kept) === "shovel", "the tool in hand survives a reload");
  const old = JSON.parse(encodeSave(s, now));
  old.modules.tools = { version: 1, data: { version: 1, wear: { shovel: 3 }, broken: { rod: 2 } } };
  const migrated = decodeSave(JSON.stringify(old), now).state.tools;
  assert(
    migrated.version === 2 && migrated.held === null && migrated.wear.shovel === 3 && migrated.broken.rod === 2,
    "a save from before the hand keeps its wear and opens with empty hands",
  );
  assert(
    throws(() => validateTools({ version: 2, wear: {}, broken: {}, held: "bench" })) &&
      throws(() => validateTools({ version: 2, wear: {}, broken: {}, held: 7 })) &&
      throws(() => validateTools({ version: 2, wear: {}, broken: {} })) &&
      throws(() => validateTools({ version: 3, wear: {}, broken: {}, held: null })),
    "a hand holding anything but a tool is refused",
  );
  // The hand lets go of what leaves the pockets, however it leaves.
  const gone = validateVillage({ ...s, pockets: takeItem(s.pockets, "shovel")! }, now);
  assert(gone.tools.held === null, "a tool put down or sold leaves the hand");
  const two = fresh();
  two.pockets = [{ item: "net", quantity: 2 }];
  holdTool(two, "net");
  two.tools.wear.net = durability("net") - 1;
  assert(
    useTool(two, "net") && heldTool(validateVillage(two, now)) === "net",
    "when a net breaks and another is in the pockets, the hand takes it",
  );
  two.tools.wear.net = durability("net") - 1;
  assert(
    useTool(two, "net") &&
      heldTool(validateVillage(two, now)) === null &&
      validateVillage(two, now).tools.held === null,
    "when the last one breaks, the hands are empty",
  );

  // Which deed the action key does: the tool in hand first, then bare hands, then taking the tool the place calls for.
  const asked: string[] = [],
    deed = (name: string, tool: string | null, here = true) => ({
      tool,
      find: () => {
        asked.push(name);
        return here ? name : null;
      },
    });
  const all = [deed("bug", "net"), deed("tree", null), deed("uproot", "shovel"), deed("fish", "rod")];
  const pick = (held: string | null, deeds = all) => {
    const p = fresh();
    p.pockets = [
      { item: "rod", quantity: 1 },
      { item: "net", quantity: 1 },
      { item: "shovel", quantity: 1 },
    ];
    holdTool(p, held);
    asked.length = 0;
    return chooseDeed(p, deeds);
  };
  assert(
    JSON.stringify(pick("rod")) === JSON.stringify({ deed: "fish", take: null }),
    "rod in hand over a fish: it fishes, though a bug and a tree are nearer in the list",
  );
  assert(asked.join() === "fish", "and nothing else was even looked for");
  assert(
    JSON.stringify(pick("net")) === JSON.stringify({ deed: "bug", take: null }) &&
      JSON.stringify(pick("shovel")) === JSON.stringify({ deed: "uproot", take: null }),
    "each tool does its own deed",
  );
  assert(JSON.stringify(pick(null)) === JSON.stringify({ deed: "tree", take: null }), "empty hands shake the tree");
  const water = [deed("bug", "net"), deed("fish", "rod")];
  assert(
    JSON.stringify(pick("net", [deed("bug", "net", false), deed("fish", "rod")])) ===
      JSON.stringify({ deed: "fish", take: "rod" }),
    "net in hand over a fish and no bug: nobody fishes with the net, the key offers the rod",
  );
  assert(
    JSON.stringify(pick(null, water)) === JSON.stringify({ deed: "bug", take: "net" }),
    "empty hands where two tools could work: the first in the list is offered",
  );
  assert(
    JSON.stringify(pick("shovel", [deed("tree", null), deed("fish", "rod")])) ===
      JSON.stringify({ deed: "tree", take: null }),
    "bare-handed deeds come before changing tools",
  );
  const none = fresh();
  none.pockets = [{ item: "bench", quantity: 1 }];
  assert(
    chooseDeed(none, all)?.deed === "tree" && chooseDeed(none, [deed("fish", "rod"), deed("bug", "net")]) === null,
    "a tool that is not in the pockets is never offered",
  );
  const stale = fresh();
  stale.pockets = [{ item: "rod", quantity: 1 }];
  stale.tools.held = "net";
  assert(
    heldTool(stale) === null &&
      JSON.stringify(chooseDeed(stale, [deed("bug", "net"), deed("fish", "rod")])) ===
        JSON.stringify({ deed: "fish", take: "rod" }),
    "a hand left on a tool that is gone counts as empty",
  );
  assert(
    chooseDeed(fresh(), [deed("fish", "rod", false), deed("tree", null, false)]) === null,
    "nothing in reach, nothing to do",
  );
  // Twice the same find is asked once: the three passes share what they found.
  pick("net", [deed("bug", "net", false), deed("tree", null, false), deed("fish", "rod")]);
  assert(asked.join() === "bug,tree,fish", "each kind of deed is looked for once at most");
}
// The gesture: one per tool, from rest to rest, and none under reduced motion.
for (const tool of TOOLS.map((t) => t.id)) {
  const gesture = GESTURES[tool];
  assert(gesture && gesture.seconds >= 0.3 && gesture.seconds <= 1, `${tool} has a gesture of a sensible length`);
  const rest = (p: { turn: number; tilt: number; lift: number }) => p.turn === 0 && p.tilt === 0 && p.lift === 0;
  assert(
    rest(toolSwing(tool, 0)) &&
      rest(toolSwing(tool, gesture!.seconds)) &&
      rest(toolSwing(tool, gesture!.seconds + 5)) &&
      rest(toolSwing(tool, -1)),
    `${tool} starts and ends at rest`,
  );
  assert(rest(toolSwing(tool, null)), `${tool} stays at rest when motion is reduced`);
  let most = 0,
    jump = 0,
    last = toolSwing(tool, 0);
  for (let n = 1; n <= 200; n++) {
    const p = toolSwing(tool, (gesture!.seconds * n) / 200);
    most = Math.max(most, Math.abs(p.tilt), Math.abs(p.turn));
    jump = Math.max(
      jump,
      Math.abs(p.tilt - last.tilt),
      Math.abs(p.turn - last.turn),
      Math.abs(p.lift - last.lift) * 40,
    );
    last = p;
  }
  assert(
    most > 0.7 && most < 1.6,
    `${tool} swings wide enough to be read, and no further than a wrist goes (${most.toFixed(2)} rad)`,
  );
  assert(jump < 0.06, `${tool} moves without a jerk (${jump.toFixed(3)} rad between two of 200 steps)`);
}
assert(
  new Set(TOOLS.map((t) => JSON.stringify(GESTURES[t.id]!.keys))).size === TOOLS.length &&
    toolSwing("bench", 0.2).tilt === 0,
  "each tool has its own gesture; what is not a tool has none",
);

console.log(`verify-tools: ${assertions} assertions passed`);
