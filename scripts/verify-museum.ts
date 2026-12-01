// Plan 019, phase 3, lot 6: the Bonbonthèque-museum. Fossils assessed, one specimen per species given, rooms filled, saved.
import {
  MUSEUM,
  MUSEUM_ROOMS,
  assessFossils,
  assessmentLine,
  donatable,
  donate,
  donationLine,
  exhibitOf,
  exhibited,
  roomComplete,
  roomSpecies,
  validateMuseum,
} from "#sim/museum.ts";
import { CRITTERS, UNASSESSED_NAME, unassessed, unassessedFossil } from "#sim/critters.ts";
import { digFossil } from "#sim/activities.ts";
import { collect, itemName } from "#sim/items.ts";
import { sellPrice } from "#sim/economy.ts";
import { initialVillage, validateVillage } from "#sim/store.ts";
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
  fresh = () => initialVillage(now);
const species = (kind: string) => CRITTERS.filter((c) => c.kind === kind);
const [fossilA, fossilB] = species("fossil"),
  [fish] = species("fish"),
  [bug] = species("bug"),
  [shell] = species("shell");

// Rooms: fish, bugs and fossils; shells are only noted in the Bonbonthèque.
assert(MUSEUM_ROOMS.map((r) => r.kind).join() === "fish,bug,fossil", "one room per family");
assert(
  roomSpecies("fish").length === 34 && roomSpecies("bug").length === 35 && roomSpecies("fossil").length === 22,
  "the rooms hold every species of the tables",
);
assert(
  exhibitOf(fish!.id) === "fish" && exhibitOf(bug!.id) === "bug" && exhibitOf(fossilA!.id) === "fossil",
  "each species knows its room",
);
assert(
  !exhibitOf(shell!.id) && !exhibitOf("sugar") && !exhibitOf(unassessed(fossilA!.id)),
  "shells, items and unassessed fossils have no room",
);

// A dug fossil is unknown until assessed: no name, no price, not in the Bonbonthèque, even picked up again from the ground.
const s = fresh();
assert(
  digFossil(s, { id: "d0", catch: fossilA!.id }) &&
    digFossil(s, { id: "d1", catch: fossilA!.id }) &&
    digFossil(s, { id: "d2", catch: fossilB!.id }),
  "three fossils dug",
);
assert(
  s.pockets.length === 2 && s.pockets[0]!.item === unassessed(fossilA!.id) && s.pockets[0]!.quantity === 2,
  "fossils of a species stack, still unassessed",
);
assert(
  itemName(s.pockets[0]!.item) === UNASSESSED_NAME && itemName(s.pockets[1]!.item) === UNASSESSED_NAME,
  "an unassessed fossil keeps its secret",
);
assert(
  sellPrice(s.day, s.pockets[0]!.item) === 0 && !s.collection[fossilA!.id] && !s.collection[s.pockets[0]!.item],
  "an unassessed fossil is neither sold nor noted",
);
assert(
  unassessedFossil(unassessed(fossilA!.id)) === fossilA!.id &&
    !unassessedFossil(unassessed(fish!.id)) &&
    !unassessedFossil(fossilA!.id),
  "only a fossil can be unassessed",
);
assert(!donate(s, s.pockets[0]!.item) && !donatable(s).length, "an unassessed fossil cannot be given");
const ground = fresh();
assert(
  collect(ground, { id: "drop-1", item: unassessed(fossilB!.id), x: 0, z: 0 }) &&
    !Object.keys(ground.collection).length,
  "picking one up again notes nothing",
);

// Assessment names them all, in pockets order, notes them today and leaves no stack behind.
s.pockets.push({ item: "sugar", quantity: 3 });
const named = assessFossils(s);
assert(named.join() === [fossilA!.id, fossilA!.id, fossilB!.id].join(), "every fossil is named");
assert(
  s.pockets.map((p) => `${p.item}×${p.quantity}`).join() === `${fossilA!.id}×2,${fossilB!.id}×1,sugar×3`,
  "the pockets keep their order and quantities",
);
assert(
  s.collection[fossilA!.id] === s.day && s.collection[fossilB!.id] === s.day,
  "assessed fossils enter the Bonbonthèque",
);
assert(!assessFossils(s).length, "nothing left to assess");
assert(assessmentLine([fossilA!.id]) === MUSEUM.assessed.replace("{name}", fossilA!.name), "one fossil, one verdict");
assert(
  assessmentLine(named).includes(fossilA!.name) &&
    assessmentLine(named).includes(fossilB!.name) &&
    assessmentLine(named).split(fossilA!.name).length === 2,
  "several fossils, each species named once",
);

// Donations: one specimen per species, taken from the stack, thanked by room; the rest stays in the pockets.
s.pockets.push({ item: fish!.id, quantity: 1 }, { item: bug!.id, quantity: 2 }, { item: shell!.id, quantity: 1 });
assert(
  donatable(s).join() === [fossilA!.id, fossilB!.id, fish!.id, bug!.id].join(),
  "the museum wants each new species once, not shells or items",
);
assert(
  donate(s, fossilA!.id) && s.pockets.find((p) => p.item === fossilA!.id)?.quantity === 1,
  "one fossil of the stack goes to its room",
);
assert(
  !donate(s, fossilA!.id) && s.pockets.find((p) => p.item === fossilA!.id)?.quantity === 1,
  "a species is given once",
);
assert(
  donate(s, fish!.id) && !s.pockets.some((p) => p.item === fish!.id) && donate(s, bug!.id),
  "fish and bugs are given too",
);
assert(
  !donate(s, shell!.id) && !donate(s, "sugar") && !donate(s, species("fish")[1]!.id),
  "no shell, no item, nothing missing from the pockets",
);
assert(s.museum.donated[fish!.id] === s.day && s.collection[fish!.id] === s.day, "a gift is dated and noted");
assert(
  exhibited(s, "fish") === 1 &&
    exhibited(s, "bug") === 1 &&
    exhibited(s, "fossil") === 1 &&
    donatable(s).join() === fossilB!.id,
  "each room counts its specimens",
);
assert(donationLine(s, fish!.id) === MUSEUM.thanks.fish.replace("{name}", fish!.name), "the keeper thanks by room");

// A full room says so.
const full = fresh();
for (const c of roomSpecies("bug")) {
  full.pockets = [{ item: c.id, quantity: 1 }];
  assert(donate(full, c.id), `${c.id} given`);
}
assert(
  roomComplete(full, "bug") && !roomComplete(full, "fish") && donationLine(full, bug!.id) === MUSEUM.complete.bug,
  "the bug room is complete",
);

// The save: its own module, lossless, older saves start an empty museum, a newer museum is protected, a damaged one rejected.
const text = encodeSave(s, now),
  envelope = JSON.parse(text);
assert(
  envelope.modules.museum.version === MODULE_VERSIONS.museum && !("museum" in envelope.modules.village.data),
  "the museum is its own module",
);
assert(JSON.stringify(decodeSave(text, now).state.museum) === JSON.stringify(s.museum), "the museum survives a reload");
delete envelope.modules.museum;
assert(
  !Object.keys(decodeSave(JSON.stringify(envelope), now).state.museum.donated).length,
  "a save from before the museum opens it empty",
);
assert(
  decodeSave(JSON.stringify({ ...envelope, modules: { ...envelope.modules, museum: { version: 2, data: {} } } }), now)
    .protected,
  "a newer museum is never overwritten",
);
assert(
  throws(() => validateMuseum({ version: 1, donated: { [shell!.id]: "2026-10-22" } })) &&
    throws(() => validateMuseum({ version: 1, donated: { [fish!.id]: "hier" } })) &&
    throws(() => validateMuseum({ version: 1, donated: [] })),
  "a damaged museum is rejected",
);
assert(
  throws(() => validateVillage({ ...fresh(), museum: { version: 1, donated: { nope: "2026-10-22" } } }, now)),
  "the village refuses a damaged museum",
);

console.log(`verify-museum: ${assertions} assertions passed`);
