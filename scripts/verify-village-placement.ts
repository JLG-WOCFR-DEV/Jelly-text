import { placement, PLACEMENT_STEP } from "#world/placement.ts";
import { createVillageDocument } from "../src/app/scene.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import { groundAt, levelAt, tileCenter, tileOf, townIsland } from "#world/island.ts";
let assertions = 0;
const assert = (v: unknown, m: string) => {
  assertions++;
  if (!v) throw Error(m);
};
const doc = createVillageDocument();
let valid = 0;
for (let x = -1.2; x <= 1.2; x += PLACEMENT_STEP)
  for (let z = -0.8; z <= 0.8; z += PLACEMENT_STEP) {
    const p = placement(doc, "bench", x, z);
    if (!p.reason) valid++;
    assert(
      Math.abs(p.position[0] / PLACEMENT_STEP - Math.round(p.position[0] / PLACEMENT_STEP)) < 1e-8,
      "grid snapped",
    );
  }
assert(valid > 20, "enough dry legal positions");
assert(!!placement(doc, "bench", 10, 10).reason, "outside rejected");
for (const b of TOWN.buildings) {
  const g = TOWN.fences.find((f) => f.house === b.id);
  assert(
    !!placement(doc, "bench", (g?.gateX ?? b.x) * K, (b.z + b.d / 2 + 0.035) * K).reason,
    "all door corridors reserved",
  );
}
for (const b of TOWN.bridges) assert(!!placement(doc, "bench", b.x * K, b.z * K).reason, "bridge protected");
// Plan 019, phase 2: the whole island's dry land takes furniture; the sea, its rivers and the cliff tops do not.
const island = townIsland();
let land = 0;
for (let j = 0; j < island.depth; j += 3)
  for (let i = 0; i < island.width; i += 3) {
    const g = groundAt(island, i, j);
    if (g === "town") continue;
    const c = tileCenter(island, i, j),
      p = placement(doc, "bench", c.x, c.z),
      tile = tileOf(island, p.position[0], p.position[2]);
    if (!tile) continue;
    const at = groundAt(island, tile.i, tile.j),
      level = levelAt(island, tile.i, tile.j);
    if (at === "sea" || at === "river" || level === 2) assert(!!p.reason, `no furniture on ${at} at level ${level}`);
    else if (!p.reason) land++;
  }
assert(land >= 80, `furniture goes on beaches and meadows all round the island (${land} cells sampled)`);
console.log(`verify-village-placement: ${assertions} assertions passed, ${valid} free cells`);
