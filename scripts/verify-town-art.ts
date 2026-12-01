import * as THREE from "three/webgpu";
import { TOWN_ART, garlandCandyPosition } from "../src/physics/town-art.ts";
import { TOWN } from "../src/physics/town-layout.ts";
import { townPlanSolids } from "../src/physics/scene-solids.ts";
import { trimTownLegacy, prepareTownArt, lightTownArt } from "../src/graphics/town-art.ts";
let assertions = 0;
function assert(ok: unknown, message: string) {
  assertions++;
  if (!ok) throw new Error(message);
}
const solids = townPlanSolids(),
  f = TOWN_ART.fountain;
const plate = solids.find((s) => s.id === "town:fountain-plate")!;
assert(
  Math.abs(plate.py + plate.hy - (f.ground + f.pedestalHeight)) < 1e-9,
  "the white plateau and physical support share a height",
);
assert(plate.hx === f.plateRadius, "the entire plateau supports a mascot");
for (const i of TOWN_ART.garland.postIndices) {
  const pole = solids.find((s) => s.id === `town:post-${i}`)!;
  assert(
    Math.abs(pole.py + pole.hy - (f.ground + TOWN_ART.garland.height)) < 1e-9,
    "garland poles have full-height collision",
  );
}
for (let i = 0; i < TOWN_ART.garland.candyCount; i++) {
  const [x, y, z] = garlandCandyPosition(i);
  assert(y - 0.008 > f.ground + 0.08, "the garland leaves a clear walking corridor");
  assert(
    TOWN.trees.every((t) => Math.hypot(x - t[0], z - t[1]) > TOWN.tree.canopy * 1.4),
    "the candy line clears the tree canopies",
  );
}
for (const [x, z] of TOWN_ART.garland.posts)
  assert(
    solids.some((s) => s.px === x && s.pz === z && Math.abs(s.py + s.hy - (f.ground + TOWN_ART.garland.height)) < 1e-9),
    "both garland anchors have a matching collider",
  );
const group = new THREE.Group(),
  legacy = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.006), new THREE.MeshStandardMaterial());
legacy.position.set(TOWN.lamps[0].x, f.ground + TOWN.lamps[0].height + TOWN.lamps[0].globe, TOWN.lamps[0].z);
const untouched = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshStandardMaterial());
untouched.position.set(0.62, 0.09, 0.42);
const uv = legacy.geometry.attributes.uv;
legacy.geometry.setAttribute("uv1", uv.clone());
const atlas = legacy.geometry.attributes.uv1;
group.add(legacy, untouched);
const originalCount = untouched.geometry.index!.count;
assert(trimTownLegacy(group) === 12, "only the replaced lamp geometry is removed");
assert(
  legacy.geometry.index!.count === 0 && untouched.geometry.index!.count === originalCount,
  "neighbouring geometry stays intact",
);
assert(legacy.geometry.attributes.uv1 === atlas, "the original baked UV buffer is preserved");
const lamp = new THREE.MeshStandardMaterial({ color: "#f6d85b" });
lamp.name = "DA light lollipop mint";
const bear = new THREE.MeshPhysicalMaterial({ color: "#f6d85b" });
bear.name = "DA gummy bear";
const white = new THREE.MeshStandardMaterial({ color: "#fffdf7" });
white.name = "DA white icing";
const art = new THREE.Group();
art.add(new THREE.Mesh(new THREE.BoxGeometry(), [lamp, bear, white]));
const lights = prepareTownArt(art),
  yellow = bear.color.clone();
lightTownArt(lights, 1);
assert(
  lights.length === 2 && lamp.emissiveIntensity > 0 && white.emissive.getHex() === 0,
  "only candy light centres and the bear emit at night",
);
assert(bear.color.equals(yellow) && bear.transmission > 0, "the bear stays yellow and transmissive at night");
lightTownArt(lights, 0);
assert(
  lamp.emissiveIntensity === 0 && bear.emissiveIntensity < 0.2,
  "daytime switches off the lamps and keeps only quiet gummy scattering",
);
for (const mesh of [legacy, untouched, ...(art.children as THREE.Mesh[])]) {
  mesh.geometry.dispose();
  for (const mat of [mesh.material].flat()) mat.dispose();
}
console.log(`verify-town-art: ${assertions} assertions passed`);
