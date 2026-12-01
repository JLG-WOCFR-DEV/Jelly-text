// Plan 020, B5: the weather over all of the island, and the colours of the village's sky by season.
import * as THREE from "three/webgpu";
import { VillageEvents, WEATHER } from "../src/graphics/village-events.ts";
import { SEASON_SKY, SEASON_ZENITH, VILLAGE_FOG } from "../src/graphics/environment.ts";
import { dayEvents } from "#sim/events.ts";
import { groundHeight, townIsland } from "#world/island.ts";
let assertions = 0;
function assert(ok: unknown, message: string): asserts ok {
  assertions++;
  if (!ok) throw new Error(message);
}
const rainyAutumn = "2026-10-13",
  snowyWinter = "2027-01-07",
  clear = "2026-10-07";
assert(
  dayEvents(rainyAutumn).rain && dayEvents(snowyWinter).rain && !dayEvents(clear).rain,
  "the calendar has the days these checks use",
);
const events = new VillageEvents(),
  island = townIsland(),
  weather = (): string => events.weather;
const mesh = (name: string) => events.group.getObjectByName(name) as THREE.InstancedMesh;
const places = () => {
  const m = mesh(events.weather === "snow" ? "village-snow" : "village-rain"),
    out: THREE.Vector3[] = [],
    matrix = new THREE.Matrix4();
  for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, matrix);
    out.push(new THREE.Vector3().setFromMatrixPosition(matrix));
  }
  return out;
};
events.update(clear, 10, false, false, []);
assert(
  weather() === "clear" && !mesh("village-rain").visible && !mesh("village-snow").visible,
  "a clear day: nothing falls",
);
events.update(rainyAutumn, 10, false, false, []);
assert(
  weather() === "rain" && mesh("village-rain").visible && !mesh("village-snow").visible,
  "an autumn rainy day: vermicelli rain",
);
events.update(snowyWinter, 10, false, false, []);
assert(
  weather() === "snow" && mesh("village-snow").visible && !mesh("village-rain").visible,
  "a winter rainy day: sugar snow",
);
events.update(rainyAutumn, 10, true, false, []);
assert(weather() === "clear", "in eco quality nothing falls");
events.update(rainyAutumn, 10, false, true, []);
assert(weather() === "clear", "under reduced motion nothing falls");
// Wherever the camera looks, the weather fills a square round it: on the far west beach as in town.
for (const [x, z] of [
  [0, 0],
  [-2.9, 0.4],
  [2.6, -1.9],
  [-1.1, 2],
] as const) {
  events.follow(x, z);
  events.update(rainyAutumn, 7.3, false, false, []);
  const drops = places();
  assert(
    drops.length === WEATHER.drops &&
      drops.every(
        (p) => Math.abs(p.x - x) <= WEATHER.reach / 2 + 0.02 && Math.abs(p.z - z) <= WEATHER.reach / 2 + 0.02,
      ),
    `round (${x}, ${z}) every drop is within the square`,
  );
  const inner = drops.filter((p) => Math.abs(p.x - x) < 0.4 && Math.abs(p.z - z) < 0.3).length;
  assert(inner >= WEATHER.drops * 0.05, `and the view's middle has its share (${inner})`);
  assert(
    drops.every((p) => {
      const g = groundHeight(island, p.x, p.z);
      return g === null || (p.y >= g - 1e-6 && p.y <= g + WEATHER.height + 1e-6);
    }),
    "each falls from above its own ground down to it",
  );
}
// Snow sways: each crystal still falls to the ground under where it is drawn, at a plateau's edge too (Astra's review of
// B5 found crystals 8.8 cm inside a step when the ground was read before the sway).
const island2 = island,
  edge = (() => {
    for (let j = 1; j < island2.depth - 1; j++)
      for (let i = 1; i < island2.width - 1; i++) {
        const x = island2.x0 + (i + 0.5) * 0.09,
          z = island2.z0 + (j + 0.5) * 0.09,
          a = groundHeight(island2, x, z),
          b = groundHeight(island2, x + 0.09, z);
        if (a !== null && b !== null && b - a > 0.05) return { x: x + 0.045, z };
      }
    throw new Error("no plateau edge");
  })();
let sunk = 0,
  seen = 0;
events.follow(edge.x, edge.z);
for (let k = 0; k < 120; k++) {
  events.update(snowyWinter, k * 0.37, false, false, []);
  for (const p of places()) {
    const g = groundHeight(island, p.x, p.z);
    if (g === null) continue;
    seen++;
    if (p.y < g - 0.002) sunk++;
  }
}
assert(
  seen > 10000 && sunk === 0,
  `at a plateau's edge, ${sunk} of ${seen} snow places fall below the ground under them`,
);
// Hidden (the salon on a rainy day), the weather places nothing.
{
  const m = mesh("village-rain");
  events.follow(0, 0);
  events.update(rainyAutumn, 1, false, false, []);
  const snap = Float32Array.from(m.instanceMatrix.array);
  events.group.visible = false;
  events.update(rainyAutumn, 2, false, false, []);
  assert(
    m.instanceMatrix.array.every((v, i) => v === snap[i]),
    "hidden, the rain's places are not computed",
  );
  events.group.visible = true;
}
// Walking does not drag the rain along: a drop keeps its place in the world while the square moves past it.
events.follow(0, 0);
events.update(rainyAutumn, 5, false, false, []);
const before = places();
events.follow(0.05, 0);
events.update(rainyAutumn, 5, false, false, []);
const after = places();
const kept = before.filter((p, i) => Math.abs(p.x - after[i]!.x) < 1e-9 && Math.abs(p.z - after[i]!.z) < 1e-9).length;
assert(kept >= WEATHER.drops * 0.9, `a 5 cm step leaves ${kept} of ${WEATHER.drops} drops where they were`);
// Snow falls slower than rain.
const speed = (day: string) => {
  events.follow(0, 0);
  events.update(day, 3, false, false, []);
  const a = places();
  events.update(day, 3.1, false, false, []);
  const b = places();
  return a.reduce((sum, p, i) => sum + Math.max(0, p.y - b[i]!.y), 0) / a.length;
};
assert(speed(snowyWinter) < speed(rainyAutumn) / 3, "sugar snow falls a good deal slower than the rain");
// The rain's sprinkles come in several colours.
const colours = new Set<string>();
const c = new THREE.Color();
for (let i = 0; i < WEATHER.drops; i++) {
  mesh("village-rain").getColorAt(i, c);
  colours.add(c.getHexString());
}
assert(colours.size >= 5, `the vermicelli come in ${colours.size} colours`);
events.dispose();
// The sky: four seasons, four colours by day and four above the horizon; the fog closes in past the bent world's horizon.
assert(
  new Set(Object.values(SEASON_SKY)).size === 4 && new Set(Object.values(SEASON_ZENITH)).size === 4,
  "each season has its own sky",
);
assert(
  VILLAGE_FOG.near > 1.3 && VILLAGE_FOG.far > VILLAGE_FOG.near,
  "the fog starts past the horizon of the bent world, 1.3 m ahead",
);
console.log(`verify-weather: ${assertions} assertions passed`);
