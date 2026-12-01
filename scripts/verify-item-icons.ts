// Plan 020, C1 (review by Opus): every object, creature and plant of the catalogue has its portrait, and no
// portrait is left without an owner. The generator (scripts/review-render-icons.mjs) checks this when it renders,
// on a GPU; this test checks it on every `npm test`, so an item added to the content cannot ship without its image.
import { ITEMS } from "#sim/items.ts";
import { CRITTERS } from "#sim/critters.ts";
import { PLANT_IDS } from "#sim/plants.ts";
// @ts-expect-error node:fs has no types in this project.
import { readdirSync, readFileSync } from "node:fs";
let assertions = 0;
function assert(ok: unknown, message: string): asserts ok {
  assertions++;
  if (!ok) throw new Error(message);
}
const folder = new URL("../src/assets/item-icons/", import.meta.url);
const files: string[] = readdirSync(folder).filter((f: string) => f.endsWith(".png"));
// The same naming rule as src/ui/item-icons.ts: the id, with « : » turned into « - »; one shared image for fossils not yet assessed.
const wanted = [...ITEMS.map((i) => i.id), ...CRITTERS.map((c) => c.id), ...PLANT_IDS, "unassessed"].map(
  (id) => id.replaceAll(":", "-") + ".png",
);
assert(new Set(wanted).size === wanted.length, "no two catalogue entries share a file name");
const missing = wanted.filter((f) => !files.includes(f)),
  orphans = files.filter((f) => !wanted.includes(f));
assert(!missing.length, `every catalogue entry has its portrait (missing: ${missing.join(", ")})`);
assert(!orphans.length, `no portrait is left without an owner (orphans: ${orphans.join(", ")})`);
for (const file of files) {
  const bytes: Uint8Array = readFileSync(new URL(file, folder)),
    view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert(
    view.getUint32(0) === 0x89504e47 && view.getUint32(16) === 128 && view.getUint32(20) === 128,
    `${file} is a 128 × 128 PNG`,
  );
  assert(
    bytes.length > 1200 && bytes.length < 20000,
    `${file} holds a drawing, at an icon's weight (${bytes.length} bytes)`,
  );
}
console.log(
  `verify-item-icons: ${assertions} assertions passed; ${files.length} portraits for ${ITEMS.length} objects, ${CRITTERS.length} creatures, ${PLANT_IDS.length} plants and the secret fossil`,
);
