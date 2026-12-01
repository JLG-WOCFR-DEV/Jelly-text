import { readFileSync, writeFileSync } from "node:fs";
import { TOWN, townBanks } from "../src/physics/town-layout.ts";
// Blender reads this file (with the derived bank rectangles). `--check` (npm test) fails when it is stale.
const file = new URL("../assets/town/layout.json", import.meta.url),
  text = JSON.stringify({ ...TOWN, banks: townBanks() }, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== text) {
    console.error(
      "assets/town/layout.json is stale: run node --experimental-strip-types scripts/export-town-layout.mjs, then rebuild the model",
    );
    process.exit(1);
  }
  console.log("town layout: Blender and physics agree");
} else {
  writeFileSync(file, text);
  console.log("assets/town/layout.json written");
}
