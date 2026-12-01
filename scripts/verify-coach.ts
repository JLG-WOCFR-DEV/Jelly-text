import {
  BETWEEN_CUES_MS,
  COACH_KEY,
  Coach,
  cueAllowedInTransaction,
  type CueId,
  CUE_TEXT,
  IDLE_BEFORE_PLAY_MS,
  NEAR_FURNITURE_MS,
  SWIMMING_MS,
  nearSeat,
} from "../src/services/coach.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { SALON_POOL_SHIFT_Z } from "../src/app/floor.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
};
const broken = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};
let clock = 0;
const now = () => clock;
const doc = createDefaultDocument();
doc.objects = [];
const salon = sceneSolids({ ...doc, floor: "salon" }),
  shifted = sceneSolids({ ...doc, floor: "salon-pool" });

// Idle in a scene with a mascot: keyboard players get the keys, touch players the button.
const store = memory();
let coach = new Coach(store, now, false);
coach.observe({ type: "scene", hasMascot: true });
clock = IDLE_BEFORE_PLAY_MS - 1;
assert(coach.due() === null, "no hint before six idle seconds");
clock = IDLE_BEFORE_PLAY_MS;
assert(coach.due() === "play-keys", "six idle seconds bring the keyboard hint");
assert(coach.due(false) === null, "a busy screen (gesture, panel, replay) holds every hint");
coach.markSeen("play-keys");
assert(JSON.parse(store.getItem(COACH_KEY)!).includes("play-keys"), "a shown hint is remembered at once");
const touch = new Coach(memory(), now, true);
clock = 0;
touch.observe({ type: "scene", hasMascot: true });
clock = IDLE_BEFORE_PLAY_MS;
assert(touch.due() === "play-touch", "touch screens get the Incarner hint instead");
const busy = new Coach(memory(), now, false);
clock = 0;
busy.observe({ type: "scene", hasMascot: true });
busy.observe({ type: "key" });
clock = IDLE_BEFORE_PLAY_MS * 2;
assert(busy.due() === null, "a player who already pressed a key needs no keyboard hint");
const empty = new Coach(memory(), now, false);
clock = 0;
empty.observe({ type: "scene", hasMascot: false });
clock = IDLE_BEFORE_PLAY_MS * 2;
assert(empty.due() === null, "no mascot, no play hint");

// A shown hint never returns, even in a new visit.
coach = new Coach(store, now, false);
clock = 0;
coach.observe({ type: "scene", hasMascot: true });
clock = IDLE_BEFORE_PLAY_MS * 2;
assert(coach.due() === null, "a seen hint never comes back after a reload");

// In front of the sofa seat for a second, on the floor.
const front = -0.28 + 0.0655 + 0.03;
assert(
  nearSeat(-0.125, front, 0, salon) && !nearSeat(-0.125, front + 0.1, 0, salon),
  "near means a few centimetres in front of the seat",
);
assert(!nearSeat(-0.125, -0.28, 0.101, salon), "standing on the seat is not near it");
assert(
  nearSeat(-0.125, front + SALON_POOL_SHIFT_Z, 0, shifted) && !nearSeat(-0.125, front + 0.06, 0, shifted),
  "the living room with a basin keeps the seat where it is drawn",
);
const sofa = new Coach(memory(), now, false);
clock = 100000;
const explore = (z: number, floor: "salon" | "wood" = "salon") =>
  sofa.observe({
    type: "explore",
    x: -0.125,
    z,
    feet: 0,
    swimming: false,
    floor,
    solids: floor === "salon" ? salon : [],
  });
explore(front);
clock += NEAR_FURNITURE_MS - 1;
explore(front);
assert(sofa.due() === null, "a passing step is not enough");
clock += 1;
explore(front);
assert(sofa.due() === "furniture", "one second in front of the sofa brings the hint");
const wood = new Coach(memory(), now, false);
clock = 200000;
wood.observe({ type: "explore", x: -0.125, z: front, feet: 0, swimming: false, floor: "wood", solids: [] });
clock += 5000;
wood.observe({ type: "explore", x: -0.125, z: front, feet: 0, swimming: false, floor: "wood", solids: [] });
assert(wood.due() === null, "no sofa, no furniture hint");

// Swimming two seconds; the other hint waits twenty seconds.
const swim = new Coach(memory(), now, false);
clock = 300000;
const water = () =>
  swim.observe({ type: "explore", x: 0, z: 0, feet: 0.05, swimming: true, floor: "salon-pool", solids: shifted });
water();
clock += SWIMMING_MS;
water();
assert(swim.due() === "swim-out", "two seconds of swimming bring the way out");
swim.markSeen("swim-out");
for (let i = 0; i < 3; i++) swim.observe({ type: "gesture", kind: "grab" });
assert(swim.due() === null, "hints are spaced out");
clock += BETWEEN_CUES_MS;
assert(swim.due() === "long-press", "after the gap, the third throw teaches the long press");
swim.observe({ type: "gesture", kind: "place" });
assert(swim.due() === null, "a player who already placed precisely does not need it");

// Space bounce, keyboard only.
const select = new Coach(memory(), now, false);
select.observe({ type: "select", mascot: true });
assert(select.due() === "space-bounce", "selecting a mascot teaches Space");
const tap = new Coach(memory(), now, true);
tap.observe({ type: "select", mascot: true });
assert(tap.due() === null, "no keyboard hint on a touch screen");

// Preference off and blocked storage.
select.enabled = false;
assert(select.due() === null, "hints switched off stay silent");
const blocked = new Coach(broken, now, false);
blocked.observe({ type: "select", mascot: true });
assert(blocked.due() === "space-bounce", "blocked storage still shows hints");
blocked.markSeen("space-bounce");
assert(blocked.isSeen("space-bounce"), "and remembers them for the visit");
assert(
  Object.values(CUE_TEXT).every((text) => text.length <= 60 && !/GPU|moteur|hybride/i.test(text)),
  "hints are short and plain",
);
const townStore = memory(),
  town = new Coach(townStore, now, false);
const townSignal = {
  type: "explore" as const,
  x: -0.08,
  z: -0.08,
  feet: 0.065,
  swimming: false,
  floor: "town" as const,
  solids: [],
};
town.observe(townSignal);
assert(town.due() === "town-roof", "first town exploration teaches the roofs");
assert(
  town.due((id) => cueAllowedInTransaction(id, true)) === "town-roof",
  "town decor hint remains eligible in an Incarner transaction",
);
assert(
  town.due((id) => cueAllowedInTransaction(id, false)) === null,
  "a non-Incarner transaction still suppresses the decor hint",
);
assert(town.due(false) === null, "a panel, operation or replay suppresses even decor hints");
for (const id of Object.keys(CUE_TEXT) as CueId[]) {
  assert(
    cueAllowedInTransaction(id, true) === (id === "town-roof"),
    `${id}: only explicitly listed decor hints bypass the transaction gate`,
  );
  assert(!cueAllowedInTransaction(id, false), `${id}: no exception in another transaction`);
}
const transactionCue = new Coach(memory(), now, false);
transactionCue.observe({ type: "select", mascot: true });
assert(
  transactionCue.due() === "space-bounce" && transactionCue.due((id) => cueAllowedInTransaction(id, true)) === null,
  "an otherwise-ready ordinary hint stays suppressed during Incarner",
);
town.enabled = false;
assert(
  town.due((id) => cueAllowedInTransaction(id, true)) === null,
  "the decor exception respects the disabled preference",
);
town.enabled = true;
town.markSeen("town-roof");
const returnTown = new Coach(townStore, now, false);
returnTown.observe(townSignal);
assert(returnTown.due() !== "town-roof", "the town roof hint is remembered across visits");
const elsewhere = new Coach(memory(), now, false);
elsewhere.observe({ ...townSignal, floor: "wood" });
assert(elsewhere.due() !== "town-roof", "the roof hint is specific to town exploration");
clock = 0;
const nightStore = memory(),
  discover = new Coach(nightStore, now, false);
discover.observe({ type: "decor", floor: "town", hour: 13 });
clock = 39999;
assert(discover.due() === null, "night discovery waits forty seconds");
clock = 40000;
assert(discover.due() === "town-night", "forty day seconds in town invite the night");
assert(
  discover.due(false) === null && discover.due((id) => cueAllowedInTransaction(id, true)) === null,
  "replay and transactions suppress night discovery",
);
discover.markSeen("town-night");
const returnNight = new Coach(nightStore, now, false);
returnNight.observe({ type: "decor", floor: "town" });
clock += 50000;
assert(returnNight.due() === null, "night discovery persists once across visits");
const noNight = new Coach(memory(), now, false);
noNight.observe({ type: "decor", floor: "candy", hour: 13 });
clock += 50000;
assert(noNight.due() === null, "another decor never invites the town statue");
noNight.observe({ type: "decor", floor: "town", hour: 23 });
clock += 50000;
assert(noNight.due() === null, "already night needs no discovery");
noNight.observe({ type: "decor", floor: "town", hour: 13 });
clock += 30000;
noNight.observe({ type: "decor", floor: "salon", hour: 13 });
noNight.observe({ type: "decor", floor: "town", hour: 13 });
clock += 10001;
assert(noNight.due() === null, "leaving town resets the daytime stay");
console.log(`verify-coach: ${assertions} assertions passed`);
