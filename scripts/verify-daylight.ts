import { daylight, formatHour, DAY_MOMENTS } from "../src/graphics/daylight.ts";
import { createMockApp, createWelcomeDocument, decodeScene, encodeScene } from "../src/app/index.ts";
import { TOWN, TOWN_SCALE } from "../src/physics/town-layout.ts";
import { villageHour } from "#sim/clock.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const neutral = (d: ReturnType<typeof daylight>) =>
  d.sunGain === 1 &&
  d.skyAmount === 0 &&
  d.envGain === 1 &&
  d.bakedGain === 1 &&
  d.night === 0 &&
  !d.moon &&
  d.azimuthShift === 0;

// Without an hour, and through the middle of the day, the studio look is untouched.
assert(neutral(daylight(undefined)), "no hour keeps the studio light");
for (const hour of [11, 13, 15, 16]) assert(neutral(daylight(hour)), `${hour} h is plain daylight`);
// Night: the moon, a dark sky, the baked bounce faded, lamps and the statue on.
for (const hour of [23, 0, 2, 24]) {
  const d = daylight(hour);
  assert(d.moon && d.night > 0.95 && d.skyAmount > 0.9 && d.bakedGain < 0.3, `${hour} h is night`);
}
// Dawn and evening: a lower, warmer sun.
const evening = daylight(18.5),
  dawn = daylight(6.5);
assert(
  evening.elevationCap < 30 && evening.sunTint[0] > evening.sunTint[2] + 0.3 && !evening.moon,
  "the evening sun is low and warm",
);
assert(
  dawn.elevationCap < 30 && dawn.azimuthShift < 0 && evening.azimuthShift > 0,
  "the sun rises on one side and sets on the other",
);
// Continuous: no jump between neighbouring quarter hours, across midnight too.
for (let h = 0; h < 24; h += 0.25) {
  const a = daylight(h),
    b = daylight(h + 0.25);
  assert(
    Math.abs(a.night - b.night) < 0.2 &&
      Math.abs(a.sunGain - b.sunGain) < 0.2 &&
      Math.abs(a.skyAmount - b.skyAmount) < 0.2,
    `smooth from ${h} h`,
  );
}
assert(
  formatHour(19) === "19 h" && formatHour(13.5) === "13 h 30" && formatHour(24) === "0 h",
  "hours read like a clock",
);
assert(DAY_MOMENTS.map((m) => m.label).join() === "Matin,Midi,Soir,Nuit", "four named moments");

// The document: the hour is optional, saved, and does not turn the light preset into « Personnalisé ».
const { app } = createMockApp();
await app.dispatch({ type: "setLight", value: { preset: "side" } });
assert((await app.dispatch({ type: "setLight", value: { hour: 21 } })).ok, "setting the hour is accepted");
let light = app.getState().document.light;
assert(light.hour === 21 && light.preset === "side", "the time of day keeps the chosen preset");
await app.dispatch({ type: "setLight", value: { preset: "back" } });
light = app.getState().document.light;
assert(light.hour === 21 && light.preset === "back", "changing the preset keeps the time of day");
assert(!(await app.dispatch({ type: "setLight", value: { hour: 30 } })).ok, "an impossible hour is refused");
assert(decodeScene(encodeScene(app.getState().document)).light.hour === 21, "the hour survives save and load");
assert(
  decodeScene(encodeScene(createWelcomeDocument("salon"))).light.hour === undefined,
  "older compositions without an hour still load",
);

// The demo opens in the town, JELLY on the square and the ghost on dry ground in front of it.
const welcome = createWelcomeDocument();
assert(
  welcome.floor === "town" && welcome.light.hour === 23 && daylight(welcome.light.hour).night === 1,
  "the first visit opens on the mini-town at night",
);
assert(decodeScene(encodeScene(welcome)).light.hour === 23, "the welcome night survives save and load");
assert(
  welcome.floor === "town" && welcome.text === "JELLY" && welcome.objects[0]!.mascot,
  "the demo starts in the mini-town",
);
const f = TOWN.fountain;
for (const object of welcome.objects.slice(1)) {
  const r = Math.hypot(object.position[0] / TOWN_SCALE - f.x, object.position[2] / TOWN_SCALE - f.z);
  assert(r > f.radius && r < TOWN.plaza.radius, `${object.char} stands on the square around the fountain`);
}
assert(createWelcomeDocument("salon").floor === "salon", "?decor=salon opens the living room");
const saved = encodeScene(welcome);
assert(
  villageHour(welcome.light.hour, true, true, new Date(2026, 9, 22, 10, 32)) === 10 + 32 / 60,
  "village clock follows the local minute",
);
assert(
  villageHour(welcome.light.hour, true, false, new Date(2026, 9, 22, 10)) === 23,
  "recordings and exports use document time",
);
assert(encodeScene(welcome) === saved, "real time never writes light.hour");
console.log(`verify-daylight: ${assertions} assertions passed`);
