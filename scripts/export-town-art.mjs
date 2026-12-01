import { readFileSync, writeFileSync } from "node:fs";
import { TOWN } from "../src/physics/town-layout.ts";
import { TOWN_ART, garlandCandyPosition } from "../src/physics/town-art.ts";
const file = new URL("../assets/town/da-layout.json", import.meta.url);
const text =
  JSON.stringify(
    {
      ...TOWN_ART,
      lamps: TOWN.lamps,
      posts: TOWN_ART.garland.posts,
      candies: Array.from({ length: TOWN_ART.garland.candyCount }, (_, i) => garlandCandyPosition(i)),
    },
    null,
    2,
  ) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== text) throw new Error("Town DA layout is stale; run scripts/export-town-art.mjs");
  console.log("Town DA: Blender placements and physics agree");
} else {
  writeFileSync(file, text);
  console.log("Town DA layout exported");
}
