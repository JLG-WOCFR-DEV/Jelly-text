import { dayKey, hash, villageHour } from "#sim/clock.ts";
import { initialVillage, validateVillage } from "#sim/store.ts";
import { memoryBackend, VillageStore, type SaveBackend } from "#save/store.ts";
import { decodeSave, encodeSave, LEGACY_VILLAGE_KEY, SAVE_FORMAT, SAVE_VERSION } from "#save/envelope.ts";
import { createVillageDocument, encodeScene, decodeScene, withAllResidents, withFurniture } from "../src/app/scene.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
let now = new Date(2026, 9, 22, 4, 59);
assert(dayKey(now) === "2026-10-21", "before five belongs to yesterday");
now = new Date(2026, 9, 22, 5);
assert(dayKey(now) === "2026-10-22", "five starts the next day");
assert(dayKey(new Date(2026, 0, 1, 1)) === "2025-12-31", "year boundary");
assert(dayKey(new Date(2026, 2, 29, 4, 59)) === "2026-03-28", "DST date uses calendar arithmetic");
assert(hash("jour:guimauve") === hash("jour:guimauve") && hash("a") !== hash("b"), "stable independent seeds");
const backend = memoryBackend();
const store = await VillageStore.open(backend, () => now);
assert(store.snapshot.realTime && store.snapshot.pockets.length === 0, "migration from nothing");
store.change((s) => {
  s.nuggets = 123;
  s.collected = ["one"];
});
await store.flush();
const reload = await VillageStore.open(backend, () => now);
assert(reload.snapshot.nuggets === 123, "reload keeps currency");
now = new Date(2026, 9, 23, 5);
reload.rollover();
assert(
  reload.snapshot.day === "2026-10-23" && reload.snapshot.collected.length === 0 && reload.snapshot.nuggets === 123,
  "new day retains permanent progress",
);
now = new Date(2026, 9, 22, 5);
assert(!reload.rollover(), "backward clock does not duplicate a day");
const snap = reload.snapshot;
snap.nuggets = 0;
assert(reload.snapshot.nuggets === 123, "readers cannot edit the owner");
let rejected = false;
try {
  reload.change((s) => {
    s.nuggets = -1;
  });
} catch {
  rejected = true;
}
assert(rejected && reload.snapshot.nuggets === 123, "invalid mutation is atomic");
const failing: SaveBackend = { read: () => Promise.reject(Error()), write: () => Promise.reject(Error()) };
const blocked = await VillageStore.open(failing, () => now);
blocked.change((s) => {
  s.nuggets = 8;
});
await blocked.flush();
assert(blocked.snapshot.nuggets === 8 && !blocked.available, "blocked storage keeps the session playable");
const corrupt = await VillageStore.open(memoryBackend("{broken"), () => now);
assert(corrupt.snapshot.day === dayKey(now) && corrupt.available, "corrupt storage recovers");
const none = await VillageStore.open(null, () => now);
await none.flush();
assert(!none.available, "no storage at all stays playable");
assert(validateVillage(undefined, now).version === 1 && LEGACY_VILLAGE_KEY === "jelly-village-v1", "versioned schema");
// A failed read never authorizes replacing the save it could not read (audit of 28 October, B3).
const kept123 = { ...initialVillage(now), nuggets: 123 },
  keptText = encodeSave(kept123, now);
const flaky = (text: string | null, failures: number) => {
  const b = memoryBackend(text),
    read = b.read.bind(b);
  b.read = async () => {
    if (failures-- > 0) throw Error("lecture simulée en échec");
    return read();
  };
  return b;
};
const unreadBackend = flaky(keptText, Infinity),
  unreadStore = await VillageStore.open(unreadBackend, () => now);
unreadStore.change((s) => {
  s.nuggets = 5;
});
await unreadStore.flush();
await unreadStore.flush();
assert(
  unreadBackend.text === keptText && unreadBackend.writes === 0 && !unreadStore.available,
  "a failed read leaves the existing bytes untouched while writes are possible",
);
const recovered = flaky(keptText, 1),
  recoveredStore = await VillageStore.open(recovered, () => now);
recoveredStore.change((s) => {
  s.nuggets = 6;
});
await recoveredStore.flush();
await recoveredStore.flush();
assert(
  recovered.text === keptText && recovered.writes === 0 && !recoveredStore.available,
  "once reads work again, the save found is kept rather than replaced",
);
assert(
  (await VillageStore.open(recovered, () => now)).snapshot.nuggets === 123,
  "the next launch finds the save it could not read",
);
const emptyAfter = flaky(null, 1),
  emptyStore = await VillageStore.open(emptyAfter, () => now);
emptyStore.change((s) => {
  s.nuggets = 7;
});
await emptyStore.flush();
assert(
  emptyAfter.writes === 1 && decodeSave(emptyAfter.text!, now).state.nuggets === 7 && emptyStore.available,
  "once reads work again and find nothing, the new village is saved",
);
const chosen = flaky(keptText, Infinity),
  chosenStore = await VillageStore.open(chosen, () => now);
chosenStore.importText(encodeSave({ ...initialVillage(now), nuggets: 42 }, now));
await chosenStore.flush();
assert(
  decodeSave(chosen.text!, now).state.nuggets === 42 && chosenStore.available,
  "importing a file is an explicit choice to replace the unread save",
);
// Two pages own the same save: neither puts back an older village (audit of 28 October, B2).
const nuggetsIn = (b: { text: string | null }) => decodeSave(b.text!, now).state.nuggets;
const shared = memoryBackend(keptText),
  tabA = await VillageStore.open(shared, () => now),
  tabB = await VillageStore.open(shared, () => now);
await tabA.flush();
await tabB.flush();
assert(shared.writes === 0, "a page with nothing new writes nothing");
tabA.change((s) => {
  s.nuggets += 10;
});
await tabA.flush();
await tabB.flush();
assert(nuggetsIn(shared) === 133 && !tabB.elsewhere, "an idle page leaving does not restore the save it read");
tabB.change((s) => {
  s.nuggets += 1;
});
await tabB.flush();
assert(
  nuggetsIn(shared) === 133 && tabB.elsewhere && !tabB.available,
  "a page behind another one does not overwrite it and says so",
);
tabB.change((s) => {
  s.nuggets += 1;
});
await tabB.flush();
assert(nuggetsIn(shared) === 133, "once behind, a page stays out of the save");
tabA.change((s) => {
  s.nuggets += 5;
});
await tabA.flush();
assert(nuggetsIn(shared) === 138 && tabA.available, "the page that saved first keeps saving");
assert(
  (await VillageStore.open(shared, () => now)).snapshot.nuggets === 138,
  "reloading the page behind finds the latest village",
);
tabB.importText(encodeSave({ ...initialVillage(now), nuggets: 77 }, now));
await tabB.flush();
assert(
  nuggetsIn(shared) === 77 && !tabB.elsewhere && tabB.available,
  "importing a file replaces the save explicitly, even from a page behind",
);
const steady = memoryBackend(),
  steadyStore = await VillageStore.open(steady, () => now);
steadyStore.change((s) => {
  s.nuggets = 1;
});
const writing = steadyStore.flush();
steadyStore.change((s) => {
  s.nuggets = 2;
});
await writing;
await steadyStore.flush();
assert(
  nuggetsIn(steady) === 2 && steady.writes === 2 && steadyStore.available,
  "a change made during a write is written next",
);

// Format 2: one versioned module per system.
const envelope = JSON.parse(backend.text!);
assert(
  envelope.format === SAVE_FORMAT && envelope.version === SAVE_VERSION && Number.isFinite(Date.parse(envelope.savedAt)),
  "save names its format, version and date",
);
assert(
  Object.keys(envelope.modules).sort().join() === "frost,garden,herbarium,museum,orchard,tools,village" &&
    envelope.modules.village.version === 1 &&
    envelope.modules.herbarium.version === 1 &&
    envelope.modules.frost.version === 1 &&
    envelope.modules.museum.version === 1 &&
    envelope.modules.orchard.version === 1 &&
    envelope.modules.garden.version === 1 &&
    envelope.modules.tools.version === 2,
  "village, herbarium, frost, museum, orchard, garden and tools are separate versioned modules",
);
assert(
  !("herbarium" in envelope.modules.village.data) && !("version" in envelope.modules.village.data),
  "each module owns only its data",
);
const full = initialVillage(now);
full.nuggets = 55;
full.herbarium.started = true;
full.frost.replay = true;
assert(
  JSON.stringify(decodeSave(encodeSave(full, now), now).state) === JSON.stringify(validateVillage(full, now)),
  "encode then decode is lossless",
);

// One-time migration from jelly-village-v1, which stays untouched as a way back.
const legacySave = {
  ...initialVillage(now),
  nuggets: 321,
  pockets: [{ item: "bench", quantity: 1 }],
  friendship: { ...initialVillage(now).friendship, reglisse: 4 },
};
const legacyText = JSON.stringify(legacySave),
  legacy = {
    reads: 0,
    getItem(key: string) {
      this.reads++;
      return key === LEGACY_VILLAGE_KEY ? legacyText : null;
    },
  };
const fresh = memoryBackend(),
  migrated = await VillageStore.open(fresh, () => now, legacy);
assert(
  migrated.snapshot.nuggets === 321 &&
    migrated.snapshot.pockets[0]?.item === "bench" &&
    migrated.snapshot.friendship.reglisse === 4,
  "a real v1 save migrates without loss",
);
assert(fresh.writes === 1 && decodeSave(fresh.text!, now).state.nuggets === 321, "the migration is written at once");
const second = await VillageStore.open(fresh, () => now, {
  getItem: () => JSON.stringify({ ...legacySave, nuggets: 1 }),
});
assert(second.snapshot.nuggets === 321, "once migrated, the new save wins over the old key");
const futureLegacy = memoryBackend(),
  stale = await VillageStore.open(futureLegacy, () => now, {
    getItem: () => JSON.stringify({ ...legacySave, herbarium: { version: 2 } }),
  });
stale.change((s) => {
  s.nuggets = 9;
});
await stale.flush();
assert(
  !stale.available && futureLegacy.writes === 0,
  "an old key from a newer build is neither migrated nor overwritten",
);

// Newer and unknown modules.
const newer = JSON.parse(encodeSave(legacySave, now));
newer.modules.herbarium.version = 2;
const newerText = JSON.stringify(newer),
  protectedBackend = memoryBackend(newerText);
const guarded = await VillageStore.open(protectedBackend, () => now);
guarded.change((s) => {
  s.nuggets = 1;
});
await guarded.flush();
assert(
  !guarded.available && protectedBackend.text === newerText && protectedBackend.writes === 0,
  "a module from a newer build is never overwritten",
);
const later = JSON.parse(encodeSave(legacySave, now));
later.modules.lighthouse = { version: 3, data: { beds: [1, 2] } };
const laterBackend = memoryBackend(JSON.stringify(later));
const keeper = await VillageStore.open(laterBackend, () => now);
keeper.change((s) => {
  s.nuggets = 400;
});
await keeper.flush();
const kept = JSON.parse(laterBackend.text!);
assert(
  keeper.available &&
    kept.modules.lighthouse.version === 3 &&
    kept.modules.lighthouse.data.beds.length === 2 &&
    kept.modules.village.data.nuggets === 400,
  "an unknown module is kept verbatim",
);

// Export and import of a save file.
const exported = keeper.exportText(),
  target = await VillageStore.open(memoryBackend(), () => now);
target.importText(exported);
assert(
  target.snapshot.nuggets === 400 && JSON.parse(target.exportText()).modules.lighthouse.version === 3,
  "an exported file imports elsewhere",
);
for (const bad of ["{oops", JSON.stringify({ format: "other" }), newerText]) {
  let refused = false;
  try {
    target.importText(bad);
  } catch {
    refused = true;
  }
  assert(refused && target.snapshot.nuggets === 400, "a damaged or newer file leaves the village unchanged");
}

const doc = createVillageDocument(),
  before = encodeScene(doc);
assert(
  doc.objects.filter((o) => o.villager).length === 10 &&
    doc.objects[0]!.mascotShape === "ghost" &&
    doc.objects[0]!.flavor === "blueberry",
  "ten residents and blueberry ghost",
);
assert(decodeScene(before).objects.filter((o) => o.villager).length === 10, "resident identities survive encoding");
assert(
  villageHour(doc.light.hour, true, true, new Date(2026, 9, 22, 10, 30)) === 10.5,
  "real clock resolves to the minute",
);
assert(
  villageHour(23, true, false, now) === 23 && encodeScene(doc) === before,
  "exports retain authored light without mutation",
);
assert(!JSON.stringify(initialVillage(now)).includes("position"), "save owns no scene positions");
// Phase 1: four newcomers. A save and a village from the six-resident days keep everything and gain them.
const sixResidents = ["guimauve", "reglisse", "praline", "berlingot", "caramel", "dragee"];
const oldSave = {
  ...initialVillage(now),
  friendship: { guimauve: 4, reglisse: 2, praline: 0, berlingot: 5, caramel: 1, dragee: 3 },
};
const grown = validateVillage(JSON.parse(JSON.stringify(oldSave)), now);
assert(
  grown.friendship.guimauve === 4 &&
    grown.friendship.berlingot === 5 &&
    grown.friendship.nougat === 0 &&
    grown.friendship.chouquette === 0,
  "older save keeps its friendships, newcomers start at zero",
);
const oldVillage = createVillageDocument();
oldVillage.objects = oldVillage.objects.filter((o) => !o.villager || sixResidents.includes(o.villager));
oldVillage.objects.find((o) => o.villager === "guimauve")!.position = [0.1, 0.2, 0.3];
const welcomed = withAllResidents(oldVillage);
assert(
  welcomed.objects.filter((o) => o.villager).length === 10 &&
    JSON.stringify(welcomed.objects.find((o) => o.villager === "guimauve")!.position) === "[0.1,0.2,0.3]",
  "older village gains the four newcomers and keeps its residents where they were",
);
assert(
  withAllResidents(welcomed) === welcomed &&
    withAllResidents(createVillageDocument()).objects.length === createVillageDocument().objects.length,
  "a complete village is left alone",
);
assert(
  new Set(createVillageDocument().objects.map((o) => o.id)).size === createVillageDocument().objects.length,
  "resident ids stay unique",
);
// Phase 2: the island's furniture is the save's `world` module.
const furnished = {
  ...initialVillage(now),
  world: {
    version: 1 as const,
    furniture: [{ item: "bench:1" as const, position: [-2.1, 0.13, 0.1] as [number, number, number] }],
  },
};
const roundTrip = decodeSave(encodeSave(furnished, now), now).state;
assert(
  roundTrip.world?.furniture[0]?.item === "bench:1" && roundTrip.world.furniture[0].position[0] === -2.1,
  "furniture survives the save file",
);
assert(JSON.parse(encodeSave(furnished, now)).modules.world.version === 1, "furniture is its own module");
assert(
  decodeSave(encodeSave(initialVillage(now), now), now).state.world === undefined &&
    !("world" in JSON.parse(encodeSave(initialVillage(now), now)).modules),
  "a save from before has no furniture module yet, so the draft's is adopted once",
);
let badFurniture = false;
try {
  validateVillage({ ...furnished, world: { version: 1, furniture: [{ item: "throne", position: [0, 0, 0] }] } }, now);
} catch {
  badFurniture = true;
}
assert(badFurniture, "unknown furniture is refused");
const scene = createVillageDocument(),
  moved = withFurniture(scene, furnished.world.furniture);
assert(
  moved.objects.filter((o) => o.decorItem).length === 1 &&
    moved.objects.find((o) => o.decorItem)!.position[0] === -2.1 &&
    new Set(moved.objects.map((o) => o.id)).size === moved.objects.length,
  "the save's furniture replaces the document's, with fresh ids",
);
assert(
  withFurniture(moved, []).objects.every((o) => !o.decorItem) &&
    withFurniture(moved, []).objects.length === scene.objects.length,
  "an empty save clears the document's furniture",
);
for (const s of [
  store,
  reload,
  blocked,
  corrupt,
  none,
  unreadStore,
  recoveredStore,
  emptyStore,
  chosenStore,
  tabA,
  tabB,
  steadyStore,
  migrated,
  second,
  stale,
  guarded,
  keeper,
  target,
])
  await s.dispose();
console.log(`verify-village-store: ${assertions} assertions passed`);
