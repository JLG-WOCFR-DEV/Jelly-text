import { CandyLand } from "../src/graphics/candy-land.ts";
import { daylight } from "../src/graphics/daylight.ts";
import * as THREE from "three/webgpu";
let assertions = 0;
function assert(ok: unknown, message: string) {
  assertions++;
  if (!ok) throw new Error(message);
}
const candy = new CandyLand("unused", () => {}, { day: "day.webp", night: "night.webp" });
const globes = candy.group.children.filter((n) => n.name === "candy-lamp-glow") as THREE.Mesh<
  THREE.SphereGeometry,
  THREE.MeshStandardNodeMaterial
>[];
assert(
  !candy.group.visible && globes.length === 4 && globes.every((g) => !g.visible),
  "inactive Candy starts without lit globes",
);
// No DOM or image loader exists here: changing the hour while inactive must not load an atlas.
candy.setDaylight(daylight(23));
assert(
  globes.every((g) => g.visible && g.material.emissiveIntensity === 3),
  "four warm globes light at night without fetching an inactive decor",
);
candy.setActive(false);
assert(candy.lightmapState().globes === 0 && !candy.group.visible, "inactive Candy submits no globe");
candy.setDaylight(daylight(13));
assert(
  globes.every((g) => !g.visible),
  "daytime hides the globes",
);
let geometry = 0,
  material = 0;
globes[0]!.geometry.addEventListener("dispose", () => geometry++);
globes[0]!.material.addEventListener("dispose", () => material++);
candy.dispose();
candy.dispose();
assert(
  geometry === 1 && material === 1 && !candy.group.children.length,
  "shared lamp geometry and material are disposed once",
);
console.log(`verify-candy-lighting: ${assertions} assertions passed`);
