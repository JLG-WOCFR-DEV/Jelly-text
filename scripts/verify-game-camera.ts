// Plan 020, B1: the game camera. Its framing in tiles, and the rule that opens the decor between the camera
// and the player: the same rule the shader applies, checked here on the CPU twin and on a small scene.
import * as THREE from "three/webgpu";
import { GAME_CAMERA, distanceAhead, gameCameraRange, tilesAcross, tilesAhead } from "../src/runtime/game-camera.ts";
import { SIGHT, SightLine } from "../src/graphics/sight-line.ts";
import { TILE } from "#world/island.ts";
let assertions = 0;
function assert(ok: unknown, message: string): asserts ok {
  assertions++;
  if (!ok) throw new Error(message);
}
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;

// 1. Framing. Wide screens: eight tiles to the top edge, the wheel comes in to six and never goes further out.
for (const aspect of [4 / 3, 1280 / 860, 16 / 9, 21 / 9]) {
  const range = gameCameraRange(36, aspect);
  assert(near(tilesAhead(range.distance, 36), GAME_CAMERA.ahead), `eight tiles ahead at ${aspect.toFixed(2)}`);
  assert(near(tilesAhead(range.min, 36), GAME_CAMERA.closest), `the wheel stops at six tiles at ${aspect.toFixed(2)}`);
  assert(range.max === range.distance && range.min < range.max, "the camera never backs further than its framing");
  assert(tilesAcross(range.distance, 36, aspect) > GAME_CAMERA.wide, "a wide screen shows more than the least width");
}
for (const tiles of [4, 6, 7, 8, 12])
  assert(near(tilesAhead(distanceAhead(tiles, 36), 36), tiles), `distance and tiles agree at ${tiles}`);
assert(near(GAME_CAMERA.pitch, Math.PI / 4), "the dive is 45°");
// A phone held upright: the width decides, the view ahead grows, and there is nothing left to zoom.
const phone = gameCameraRange(42, 390 / 844);
assert(
  near(tilesAcross(phone.distance, 42, 390 / 844), GAME_CAMERA.wide),
  "an upright phone keeps four and a half tiles across",
);
assert(
  tilesAhead(phone.distance, 42) > GAME_CAMERA.ahead && phone.min === phone.max,
  "and sees further ahead, at one distance",
);
const square = gameCameraRange(36, 1);
assert(
  square.min <= square.distance && tilesAcross(square.min, 36, 1) >= GAME_CAMERA.wide - 1e-9,
  "coming closer never narrows the view below the least width",
);

// 2. The cut. The player stands on the island's ground; the camera is where the game puts it.
const ground = 0.117,
  radius = 0.045,
  foot = 0.036,
  body = { px: 0, py: ground + foot, pz: 0, radius, foot };
const range = gameCameraRange(36, 1280 / 860),
  camera = new THREE.PerspectiveCamera(36, 1280 / 860, 0.02, 8);
camera.position.set(
  0,
  body.py + Math.sin(GAME_CAMERA.pitch) * range.distance,
  Math.cos(GAME_CAMERA.pitch) * range.distance,
);
camera.lookAt(0, body.py, 0);
camera.updateMatrixWorld();
const sight = new SightLine(),
  eye = camera.position.clone(),
  centre = new THREE.Vector3(0, body.py, 0),
  along = centre.clone().sub(eye).normalize(),
  length = eye.distanceTo(centre);
const onLine = (fromPlayer: number, side = 0, up = 0) =>
  centre
    .clone()
    .addScaledVector(along, -fromPlayer)
    .add(new THREE.Vector3(side, up, 0));
assert(sight.cutAt(onLine(0.3)) === 0, "nobody followed: nothing is cut");
sight.update(camera, body);
const full = 1 - SIGHT.ghost;
assert(near(sight.cutAt(onLine(0.3)), full), "decor on the line of sight opens, keeping its ghost");
assert(near(sight.cutAt(onLine(length * 0.9)), full), "right up to the camera");
assert(
  SIGHT.ghost >= 0.1 && SIGHT.ghost <= 0.3,
  "an opened surface still reads: between a tenth and a third of its pixels stay",
);
assert(
  sight.cutAt(onLine(0.3, 0.07)) === 0,
  "beside the line of sight, the decor stays whole (the opening narrows towards the camera)",
);
assert(
  sight.cutAt(onLine(0.02, SIGHT.radius * 0.5)) > 0 && sight.cutAt(onLine(0.02, SIGHT.radius * 1.01)) === 0,
  "the opening is as wide as its radius at the player",
);
assert(
  sight.cutAt(onLine(0, 0.05)) === 0 && sight.cutAt(onLine(SIGHT.near * 0.9)) === 0,
  "what stands at the player's own depth stays whole",
);
assert(
  sight.cutAt(onLine(-0.2)) === 0 && sight.cutAt(new THREE.Vector3(0, 0.3, -0.2)) === 0,
  "and so does everything behind the player",
);
assert(
  near(sight.cutAt(onLine(SIGHT.far + 0.001)), full),
  `${SIGHT.far * 100} cm in front of the player's centre, the cut is complete`,
);
// The ground is never opened: not under the feet, not on the way to the camera, not a step up to a doorstep.
for (let south = 0; south <= 1; south += 0.01)
  assert(sight.cutAt(new THREE.Vector3(0, ground, south)) === 0, `the ground stays whole ${south.toFixed(2)} m south`);
assert(
  sight.cutAt(new THREE.Vector3(0, ground + SIGHT.lift * 0.3, 0.12)) === 0,
  "a kerb a few millimetres high stays whole",
);
// A canopy over the player's head, a cliff one level up between the camera and the player: both open.
assert(sight.cutAt(new THREE.Vector3(0, ground + 0.14, 0.07)) > 0.5, "a canopy above and in front of the player opens");
assert(
  sight.cutAt(new THREE.Vector3(0, ground + TILE, 0.11)) > 0.5,
  "a cliff one level up, in front of the player, opens",
);
// A jump lifts the feet with the player: the ground that was whole stays whole.
sight.update(camera, { ...body, py: body.py + 0.1 });
assert(sight.cutAt(new THREE.Vector3(0, ground, 0.05)) === 0, "the ground stays whole under a jump");
sight.update(camera, body);

// 3. Dressing. A mesh keeps its own material and wears a twin with the mask only while it stands on the line of sight.
const classic = new THREE.MeshStandardMaterial({ name: "Roof" }),
  node = new THREE.MeshStandardNodeMaterial(),
  box = new THREE.BoxGeometry(0.2, 0.02, 0.2);
const roof = new THREE.Mesh(box, classic),
  awning = new THREE.Mesh(box, node),
  group = new THREE.Group();
group.add(roof, awning);
roof.position.copy(onLine(0.25));
awning.position.copy(onLine(0.25, 0.5));
group.updateMatrixWorld(true);
const masked = (m: THREE.Material | THREE.Material[]) =>
  m as unknown as { maskNode?: { isNode?: boolean } | null; maskShadowNode?: { isNode?: boolean } | null };
const version = classic.version,
  worn = (): number => sight.worn;
sight.veil(group);
assert(
  roof.material === classic && !Object.keys(classic).includes("maskNode") && classic.version === version,
  "dressing leaves the material as it is: the decor renders as before",
);
// At load: one frame as it is, one frame with every twin on so its pipeline compiles, one frame back; the last two drawn without culling.
sight.update(camera, null);
assert(roof.material === classic && !sight.warming && worn() === 0, "first frame after dressing: nothing changes");
sight.update(camera, null);
assert(
  roof.material !== classic && awning.material !== node && sight.warming && worn() === 2,
  "second frame: every twin is worn once, on a frame drawn without culling",
);
const twin = roof.material as THREE.MeshStandardMaterial;
assert(
  masked(twin).maskNode?.isNode &&
    masked(twin).maskShadowNode?.isNode &&
    masked(twin).maskShadowNode !== masked(twin).maskNode,
  "the twin carries the cut, and a mask of its own for shadows: whole",
);
assert(
  Object.keys(twin).includes("maskNode") && twin.name === "Roof",
  "the mask is a plain property (three copies it into the node material it builds); the twin keeps its model's name",
);
assert(masked(awning.material).maskNode?.isNode, "a node material gets its twin too");
sight.update(camera, null);
assert(
  roof.material === classic && awning.material === node && sight.warming,
  "third frame: back to its own materials, drawn without culling once more",
);
sight.update(camera, null);
assert(!sight.warming && worn() === 0, "then nothing: nobody is followed, no mesh wears the cut");
// In play: the roof on the line of sight wears its twin, the awning half a metre aside does not.
sight.update(camera, body);
assert(
  roof.material === twin && awning.material === node && worn() === 1,
  "only what stands on the line of sight wears the cut",
);
// The twin stays the image of its model: seasons repaint, night dims the lightmap and swaps it, windows light up.
classic.color.set("#ff0000");
classic.emissive.set("#00ff00");
classic.emissiveIntensity = 1.8;
classic.lightMapIntensity = 0.4;
const night = new THREE.Texture(),
  twinVersion = twin.version;
classic.lightMap = night;
sight.update(camera, body);
assert(
  twin.color.getHexString() === "ff0000" &&
    twin.emissive.getHexString() === "00ff00" &&
    twin.emissiveIntensity === 1.8 &&
    twin.lightMapIntensity === 0.4,
  "the twin follows its model's colours and intensities",
);
assert(
  twin.lightMap === night && twin.version === twinVersion + 1,
  "and its lightmap, rebuilt once for the new bindings",
);
sight.update(camera, body);
assert(twin.version === twinVersion + 1, "not again");
// The player walks on: the roof is no longer in the way.
sight.update(camera, { ...body, px: 1.5 });
assert(roof.material === classic && worn() === 0, "out of the line of sight, the mesh takes its own material back");
sight.update(camera, body);
assert(roof.material === twin, "and the same twin again when it returns");
sight.unveil(group);
assert(roof.material === classic && worn() === 0, "disposed decor gets its materials back");
sight.update(camera, body);
assert(roof.material === classic, "and is left alone from then on");

// 4. The probe, on a scene small enough to know the answer.
const scene = new THREE.Group(),
  floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial());
floor.position.y = ground;
scene.add(floor);
scene.updateMatrixWorld(true);
const probing = new SightLine();
probing.watch(scene);
probing.update(camera, body);
const look = () => {
  scene.updateMatrixWorld(true);
  probing.forget();
  return probing.probe(camera, radius);
};
let view = look();
assert(view.raw === 1 && view.seen === 1, "open ground: the player is in full view");
const lid = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.3), new THREE.MeshStandardMaterial({ name: "Roof" }));
lid.name = "house";
lid.position.copy(onLine(0.25));
scene.add(lid);
view = look();
assert(
  view.raw === 0 && view.seen === 0 && view.why === "house/Roof",
  `a bare roof hides the player, and the probe names it (${view.why})`,
);
probing.veil(lid);
view = look();
assert(
  view.raw === 0 && view.seen === 1 && view.why === "",
  "the same roof, dressed with the cut, lets every line through",
);
lid.position.copy(onLine(0.25, 0.4));
view = look();
assert(view.raw === 1 && view.seen === 1, "moved aside, it hides nothing");
lid.position.copy(onLine(-0.25));
view = look();
assert(view.raw === 1, "behind the player, it hides nothing");
lid.position.copy(onLine(0.25));
lid.visible = false;
view = look();
assert(view.raw === 1, "hidden decor is not a wall");
lid.visible = true;
(lid.material as THREE.Material).transparent = true;
view = look();
assert(view.raw === 1, "nor is glass or water");
(lid.material as THREE.Material).transparent = false;
// Instanced decor (the island's trees) is read instance by instance.
const trees = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.08, 16, 12),
  new THREE.MeshStandardMaterial({ name: "Cotton candy" }),
  2,
);
trees.name = "canopies";
trees.setMatrixAt(0, new THREE.Matrix4().setPosition(onLine(0.2)));
trees.setMatrixAt(1, new THREE.Matrix4().setPosition(1, ground, 1));
scene.remove(lid);
scene.add(trees);
view = look();
assert(
  view.raw === 0 && view.seen === 0 && view.why === "canopies/Cotton candy",
  "an instanced canopy hides the player",
);
probing.veil(trees);
view = look();
assert(view.raw === 0 && view.seen === 1, "dressed, it opens");
// Standing against a wall: what the cut leaves whole at the player's depth may hide a part, never the whole.
const sweep = probing.sweep(camera, camera.position.clone().sub(centre), body, [
  { px: 1, py: body.py, pz: 1 - 0.2 },
  { px: 2, py: body.py, pz: 0 },
]);
assert(sweep.length === 2 && sweep[1]!.raw === 1, "the sweep answers for each place asked");
assert(near(probing.cutAt(onLine(0.3)), full), "and leaves the frame's own aim as it was");

console.log(
  `verify-game-camera: ${assertions} assertions passed; desktop ${range.distance.toFixed(3)} m for ${GAME_CAMERA.ahead} tiles (wheel to ${range.min.toFixed(3)} m, ${GAME_CAMERA.closest} tiles), upright phone ${phone.distance.toFixed(3)} m, ${tilesAhead(phone.distance, 42).toFixed(1)} tiles ahead`,
);
