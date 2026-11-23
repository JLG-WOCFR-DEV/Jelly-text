import { decodeSave, encodeSave } from "#save/envelope.ts";
import { memoryBackend, VillageStore } from "#save/store.ts";
import { castLine, fishingPhase, reelIn } from "#sim/activities.ts";
import { sell } from "#sim/economy.ts";
import { collect, countItem, dryPoint, takeItem } from "#sim/items.ts";
import { initialJourney, journeyStep, receiveJourneyRod, recordJourneyCatch, recordJourneyDonation, recordJourneyPickup, recordJourneySale } from "#sim/journey.ts";
import { donate, exhibitOf } from "#sim/museum.ts";
import { initialVillage } from "#sim/store.ts";
import { habitats, inWater } from "#world/habitats.ts";
import { townIsland } from "#world/island.ts";
import { FIRST_BANK, FIRST_FIND, journeyShadow } from "#world/journey.ts";
import { NavGrid } from "#world/navgrid.ts";
import { CAST_REACH, underBridge } from "#world/shadows.ts";
import { createVillageDocument } from "../src/app/scene.ts";

const assert = {
  ok(value: unknown) { if (!value) throw new Error("Condition attendue non satisfaite."); },
  equal(actual: unknown, expected: unknown) { if (actual !== expected) throw new Error(`${actual} au lieu de ${expected}`); },
  notEqual(a: unknown, b: unknown) { if (a === b) throw new Error(`Deux valeurs identiques : ${a}`); },
};

const date = new Date(2026, 0, 15, 23);
const old = encodeSave(initialVillage(date), date);
assert.equal(journeyStep(decodeSave(old, date).state), undefined);
const state = initialVillage(date);
state.journey = initialJourney();
const fish = journeyShadow(state);
recordJourneySale(state);
recordJourneyCatch(state, fish.catch);
recordJourneyDonation(state, fish.catch);
assert.equal(journeyStep(state), "gather");
assert.ok(collect(state, FIRST_FIND));
recordJourneyPickup(state, FIRST_FIND.item);
assert.equal(journeyStep(state), "sell");
const shopped = decodeSave(encodeSave(state, date), date).state;
assert.equal(journeyStep(shopped), "sell");
shopped.pockets = takeItem(shopped.pockets, FIRST_FIND.item)!;
assert.equal(journeyStep(shopped), "gather");
assert.ok(sell(state, 0) > 0);
recordJourneySale(state);
const full = structuredClone(state);
full.pockets = Array.from({ length: 20 }, () => ({ item: "sugar", quantity: 10 }));
assert.equal(receiveJourneyRod(full), false);
assert.equal(journeyStep(full), "rod");
assert.ok(receiveJourneyRod(state));
assert.equal(receiveJourneyRod(state), false);
assert.equal(countItem(state, "rod"), 1);
assert.equal(state.tools.held, "rod");
assert.equal(journeyStep(state), "fish");

const rodLost = structuredClone(state);
rodLost.pockets = takeItem(rodLost.pockets, "rod")!;
assert.equal(journeyStep(rodLost), "rod");
assert.ok(receiveJourneyRod(rodLost));
assert.equal(journeyStep(rodLost), "fish");
const line = { ...castLine(state.day, 0, 0, fish), biteWindow: 3 };
assert.equal(fishingPhase(line, line.bite - .1), "waiting");
assert.equal(fishingPhase(line, line.bite + 3.1), "escaped");
assert.ok(reelIn(state, line, line.bite + 2));
assert.equal(reelIn(state, line, line.bite + 2), false);
recordJourneyCatch(state, fish.catch);
assert.equal(journeyStep(state), "donate");
const released = structuredClone(state);
released.pockets = takeItem(released.pockets, fish.catch)!;
released.daily.fishing = 1;
assert.equal(journeyStep(released), "fish");
assert.notEqual(journeyShadow(released).id, fish.id);
assert.ok(donate(state, fish.catch));
recordJourneyDonation(state, fish.catch);
assert.equal(journeyStep(state), "done");
assert.notEqual(journeyShadow(state).catch, fish.catch);
const store = await VillageStore.open(memoryBackend(encodeSave(state, date)), () => date);
assert.equal(journeyStep(store.snapshot), "done");
store.importText(old);
assert.equal(journeyStep(store.snapshot), undefined);
await store.flush();

const doc = createVillageDocument(), nav = new NavGrid(doc);
assert.ok(dryPoint(doc, FIRST_FIND.x, FIRST_FIND.z));
assert.ok(dryPoint(doc, FIRST_BANK.x, FIRST_BANK.z));
assert.ok(nav.path(nav.nearest(FIRST_FIND), nav.nearest(FIRST_BANK)).length > 0);
assert.ok(inWater(habitats(townIsland()), fish.x, fish.z) && !underBridge(fish.x, fish.z));
assert.ok(Math.hypot(fish.x - FIRST_BANK.x, fish.z - FIRST_BANK.z) < CAST_REACH);
for (let month = 0; month < 12; month++) for (const hour of [0, 6, 12, 18, 23]) {
  const seasonal = initialVillage(new Date(2026, month, 15, hour));
  assert.equal(exhibitOf(journeyShadow(seasonal).catch), "fish");
}
console.log("Premier jour : étapes, reprises, sauvegarde, berge et prise vérifiées.");
