import { readFileSync, writeFileSync } from "node:fs";
import { CANDY } from "../src/physics/candy-layout.ts";
// Blender reads this file. `--check` (run by npm test) fails when it no longer matches the physics layout.
const file = new URL("../assets/candy/layout.json", import.meta.url),
  text = JSON.stringify(CANDY, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== text) {
    console.error(
      "assets/candy/layout.json is stale: run node --experimental-strip-types scripts/export-candy-layout.mjs, then rebuild the model",
    );
    process.exit(1);
  }
  console.log("candy layout: Blender and physics agree");
} else {
  writeFileSync(file, text);
  console.log("assets/candy/layout.json written");
}
