import * as THREE from "three/webgpu";
import { JellyWorld } from "../src/physics/world.ts";
import { solidFromPosition, heightOnSolid, raycastSolid } from "../src/physics/solids.ts";
import { bodyHalfHeight, bodySdf } from "../src/sdf/field.ts";
import { bodyBounds } from "../src/sdf/bricks.ts";
import { mascotBodyPoint } from "../src/graphics/mascot.ts";
import { MascotSurfaces } from "../src/graphics/mascot-surface.ts";
import { BODY_FLOATS, SCENE_FLOATS, packGpuScene } from "../src/sdf/gpu-field.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { localAnchor, worldAnchor } from "../src/sdf/topology.ts";
import { bodyFootprint, maxBodyFootprint } from "../src/physics/solid-contact.ts";
import { MASCOT_SHAPES } from "../src/sdf/mascot-shapes.ts";

let assertions = 0;
function assert(value: unknown, message: string): asserts value {
  assertions++;
  if (!value) throw new Error(message);
}
const fixture = sceneForUI("squeeze");
assert(fixture?.objects.filter((o) => o.prop === "post").length === 2, "the editable passage contains two real posts");
assert(
  fixture.fusionMode === "off" && fixture.objects.filter((o) => o.mascot).length === 1,
  "the passage keeps one independently manipulable mascot",
);

function passage(kind: "post" | "block", yaw = 0) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  body.config.softness = 0.6;
  body.config.fusionMode = "off";
  body.cage = body.makeCage();
  body.yaw = yaw;
  body.px = 0;
  body.pz = 0.12;
  body.py = bodyHalfHeight(body.toSample());
  body.asleep = false;
  const x = kind === "post" ? 0.047 : 0.075;
  world.solids = [solidFromPosition("left", kind, [-x, 0.06, 0]), solidFromPosition("right", kind, [x, 0.06, 0])];
  let peak = 0,
    contactSample = body.toSample(),
    twoContacts = false;
  for (let i = 0; i < 1500; i++) {
    body.vz = -0.08;
    world.step(null, false);
    const depth = body.dents.reduce((sum, d) => sum + d.depth, 0);
    if (depth > peak) {
      peak = depth;
      contactSample = structuredClone(body.toSample());
    }
    if (body.dents.length === 2) twoContacts = true;
    assert(
      Number.isFinite(body.px + body.py + body.pz) && Math.abs(body.px) < 0.025,
      "passage stays finite and centred",
    );
  }
  assert(twoContacts && peak > 0.018, `both ${kind} contacts sculpt the gel (${peak})`);
  assert(body.pz < -0.08, `a sufficiently wide ${kind} passage is crossed (${body.pz})`);
  assert(body.py < 0.055, "side contact does not teleport a mascot onto the top of a post");
  body.vx = body.vy = body.vz = 0;
  const xBefore = body.px,
    zBefore = body.pz;
  for (let i = 0; i < 800; i++) world.step(null, false);
  assert(body.dents.length === 0, "released contacts fully recover, without a permanent dent");
  assert(
    Math.hypot(body.px - xBefore, body.pz - zBefore) < 0.0001,
    "shape recovery does not impart unexplained translation",
  );
  return { world, body, contactSample };
}
const { contactSample } = passage("post");
passage("block");
passage("post", Math.PI / 2);
const parent = new THREE.Mesh(),
  skin = new MascotSurfaces(parent);
skin.update([contactSample]);
const mesh = parent.children[0] as THREE.Mesh;
const positions = mesh.geometry.getAttribute("position"),
  bounds = bodyBounds(contactSample);
let maxSdf = 0,
  solidPenetration = 0;
for (let i = 0; i < positions.count; i += 17) {
  const p: [number, number, number] = [positions.getX(i), positions.getY(i), positions.getZ(i)];
  maxSdf = Math.max(maxSdf, Math.abs(bodySdf(...p, contactSample)));
  if (p[1] > 0 && p[1] < 0.12)
    for (const x of [-0.047, 0.047]) solidPenetration = Math.max(solidPenetration, 0.018 - Math.hypot(p[0] - x, p[2]));
  assert(
    p.every((v, k) => v >= bounds.min[k]! && v <= bounds.max[k]!),
    "deformed skin stays in the conservative meshing bounds",
  );
}
assert(maxSdf < 0.0015, `the pickable SDF follows the actual sculpted skin (${maxSdf})`);
assert(solidPenetration < 0.003, `the gel wraps the posts rather than intersecting them (${solidPenetration})`);
const bufferVersion = (positions as THREE.BufferAttribute).version;
skin.update([contactSample]);
assert((positions as THREE.BufferAttribute).version === bufferVersion, "stationary pressure reuses its skin buffers");
const original = structuredClone(contactSample);
delete original.dents;
const rest = mascotBodyPoint(original, -0.04, 0, 0),
  pressed = mascotBodyPoint(contactSample, -0.04, 0, 0);
assert(
  Math.hypot(pressed[0] - rest[0], pressed[1] - rest[1], pressed[2] - rest[2]) > 0.006,
  "a contact makes a visible local indentation",
);
const anchor: [number, number, number] = [-0.025, 0.012, 0.018],
  roundTrip = localAnchor(contactSample, worldAnchor(contactSample, anchor));
assert(
  Math.hypot(...roundTrip.map((v, i) => v - anchor[i]!)) < 0.00001,
  "grabs and fusion anchors follow the dent without snapping to the old skin",
);
skin.dispose();
assert(parent.children.length === 0, "contact skins retain the existing disposal lifecycle");

const staging = new Float32Array(SCENE_FLOATS);
packGpuScene(staging, [contactSample], [], [], []);
assert(
  BODY_FLOATS === 96 && Math.abs(staging[71]! - contactSample.dents![0]!.depth) < 1e-7,
  "the GPU receives the same contact depth as the rendered skin",
);
const partial = structuredClone(contactSample);
partial.dents![0]!.depth = 0;
packGpuScene(staging, [partial], [], [], []);
assert(
  Math.abs(staging[71]! - partial.dents![1]!.depth) < 1e-7,
  "one recovered side cannot disable the still-deformed side on the GPU",
);
packGpuScene(staging, [original], [], [], []);
assert(
  staging.slice(64, 96).every((v) => v === 0),
  "a subsequent untouched body clears all old GPU dents",
);

const blocked = new JellyWorld(),
  stopper = blocked.spawnBlob("blueberry", true);
stopper.mascot = true;
stopper.cage = stopper.makeCage();
stopper.px = 0;
stopper.pz = 0.12;
stopper.py = bodyHalfHeight(stopper.toSample());
blocked.solids = [solidFromPosition("post", "post", [0, 0.06, 0])];
for (let i = 0; i < 900; i++) {
  stopper.vz = -0.12;
  blocked.step(null, false);
}
assert(stopper.pz > 0.025, "drag pressure against a single post cannot push the centre through it");
const checkpoint = blocked.snapshot(),
  before = JSON.stringify(stopper.dents);
blocked.step(null, false);
blocked.restore(checkpoint);
assert(
  JSON.stringify(blocked.bodies[0]!.dents) === before,
  "undo/replay checkpoints restore the complete elastic contact state",
);
const legacy = blocked.snapshot();
delete (legacy.bodies[0] as Partial<(typeof legacy.bodies)[number]>).dents;
blocked.restore(legacy);
assert(blocked.bodies[0]!.dents.length === 0, "old checkpoints without contact imprints still restore");
const preview = blocked.bodies[0]!;
preview.px = 0;
preview.pz = 0.04;
const time = blocked.snapshot().time;
blocked.previewSolidContacts();
assert(
  preview.dents.length > 0 && blocked.snapshot().time === time,
  "paused authoring applies pressure without advancing simulation time",
);
const post = solidFromPosition("round", "post", [0, 0.06, 0]);
assert(heightOnSolid(post, 0.017, 0.017) === null, "post support is circular rather than its bounding square");
assert(raycastSolid(0.017, 0.06, -0.017, 0, 1, 0, [post], 1) === null, "the empty square corners are not selectable");
assert(raycastSolid(0, 0.06, 0.2, 0, 0, -1, [post], 1)?.id === "round", "the curved post remains selectable");
// The contact pass skips solids beyond the widest footprint; that reach must never undercut the real one.
{
  const world = new JellyWorld();
  for (const shape of [...MASCOT_SHAPES.map((s) => s.id), undefined])
    for (const char of ["blob", "W"]) {
      if (char !== "blob" && shape) continue;
      const body = world.spawnBlob("blueberry", true);
      body.char = char;
      body.mascot = char === "blob";
      if (shape) body.mascotShape = shape;
      for (const [squash, scale, slurp, yaw] of [
        [1, 1, 0, 0],
        [0.42, 0.6, 0, 1.1],
        [1.4, 1.3, 0.5, -2.7],
      ] as const) {
        Object.assign(body, { squash, scale, slurp, yaw });
        const sample = body.toSample(),
          reach = maxBodyFootprint(sample);
        let widest = 0;
        for (let d = 0; d < 96; d++) {
          const t = (d / 96) * Math.PI * 2;
          widest = Math.max(widest, bodyFootprint(sample, Math.cos(t), Math.sin(t)));
        }
        assert(
          widest <= reach && reach < widest * 2,
          `${shape ?? char} contact reach bounds its footprint (${widest.toFixed(5)} ≤ ${reach.toFixed(5)})`,
        );
      }
      world.removeBodies([body.id]);
    }
}
console.log(
  `verify-solid-contact: ${assertions} assertions passed (skin/SDF max error ${maxSdf}, solid penetration ${solidPenetration})`,
);
