import * as THREE from "three/webgpu";
import { SalonContactShadows } from "../src/graphics/contact-shadows.ts";
import { JellyBody } from "../src/physics/world.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { groundLight } from "../src/graphics/ground-light.ts";
import { breathAt } from "../src/graphics/mascot-breath.ts";
import { MoodTracker, moodLook } from "../src/graphics/mascot-mood.ts";
import { CausticField } from "../src/graphics/caustics.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
const body = new JellyBody("blob", "blueberry", -0.055, 0, 0.02, true);
body.mascot = true;
body.cage = body.makeCage();
body.py = bodyHalfHeight(body.toSample());
const shadows = new SalonContactShadows(),
  scene = new THREE.Scene();
scene.add(shadows.mesh);
shadows.update([body.toSample()], true);
assert(shadows.mesh.count === 10 && shadows.mesh.visible, "nine furniture contacts and one live mascot share a draw");
assert(shadows.mesh.layers.mask === 1, "ambient contacts are excluded from the caustic capture");
const matrix = new THREE.Matrix4();
shadows.mesh.getMatrixAt(9, matrix);
assert(
  Math.abs(matrix.elements[12]! - body.px) < 1e-7 && Math.abs(matrix.elements[14]! - body.pz) < 1e-7,
  "ground contact follows the real body position",
);
assert(
  matrix.elements[13]! > -0.0004 && matrix.elements[13]! < 0.001,
  "contact plane sits just above the floor without z fighting",
);
const opacity = shadows.mesh.geometry.getAttribute("contactStrength") as THREE.InstancedBufferAttribute;
const groundedStrength = opacity.getX(9),
  groundedWidth = matrix.elements[0]!;
assert(groundedStrength > 0.4, "a grounded mascot has a readable contact shadow");
const versions = [shadows.mesh.instanceMatrix.version, opacity.version];
shadows.update([body.toSample()], true);
assert(
  shadows.mesh.instanceMatrix.version === versions[0] && opacity.version === versions[1],
  "stationary scenes do not upload unchanged instance buffers",
);
body.px += 0.025;
body.py += 0.12;
shadows.update([body.toSample()], true);
shadows.mesh.getMatrixAt(9, matrix);
assert(Math.abs(matrix.elements[12]! - body.px) < 1e-7, "dragging moves the contact instead of leaving a dark trail");
assert(
  opacity.getX(9) < groundedStrength * 0.1 && matrix.elements[0]! > groundedWidth,
  "a jumping mascot casts a wider, faint ground shadow",
);
body.py = bodyHalfHeight(body.toSample());
body.squash = 0.55;
body.py = bodyHalfHeight(body.toSample());
shadows.update([body.toSample()], true);
shadows.mesh.getMatrixAt(9, matrix);
assert(
  opacity.getX(9) > 0.4 && matrix.elements[0]! > groundedWidth,
  "a squashed resting mascot stays anchored across its wider footprint",
);
body.slurp = 1;
shadows.update([body.toSample()], true);
assert(shadows.mesh.count === 9, "absorbed jelly leaves no orphan contact");
shadows.update([], false);
assert(!shadows.mesh.visible && shadows.mesh.count === 0, "empty surfaces draw no contacts");
body.slurp = 0;
shadows.update([body.toSample()], false);
assert(
  shadows.mesh.visible && shadows.mesh.count === 1 && opacity.getX(0) > 0.4,
  "textured floors ground the mascot without adding salon furniture contacts",
);
const post = { id: "post", kind: "post" as const, px: -0.047, py: 0.06, pz: 0, hx: 0.018, hy: 0.06, hz: 0.018 };
shadows.update([body.toSample()], false, [post]);
shadows.mesh.getMatrixAt(0, matrix);
assert(
  shadows.mesh.count === 2 && Math.abs(matrix.elements[12]! - post.px) < 1e-7 && opacity.getX(0) > 0.4,
  "solid obstacles share the same grounded contact draw",
);
post.py += 0.2;
shadows.update([], false, [post]);
assert(opacity.getX(0) < 0.01, "lifting a solid fades its ground contact");
const geometry = shadows.mesh.geometry,
  material = shadows.mesh.material as THREE.Material;
let geometryDisposals = 0,
  materialDisposals = 0,
  instanceDisposals = 0;
geometry.addEventListener("dispose", () => geometryDisposals++);
material.addEventListener("dispose", () => materialDisposals++);
shadows.mesh.addEventListener("dispose", () => instanceDisposals++);
for (let i = 0; i < 10; i++) {
  shadows.update([], true);
  shadows.update([], false);
}
assert(geometryDisposals === 0 && materialDisposals === 0, "changing surfaces reuses contact resources");
shadows.dispose();
shadows.dispose();
assert(
  geometryDisposals === 1 && materialDisposals === 1 && instanceDisposals === 1,
  "all shared resources are released exactly once",
);
assert(!scene.children.includes(shadows.mesh), "disposed shadows leave the scene");
const raw = body.toSample(),
  style = { cycle: 0, amplitude: 0.018, sag: 0, tremble: 0 };
raw.grabbing = false;
raw.walking = false;
raw.vx = raw.vy = raw.vz = 0;
raw.impactAge = 99;
const low = groundLight(raw, 0, false, style),
  high = groundLight(raw, 0, false, { ...style, cycle: 0.6 });
assert(
  Math.abs(low.scale - 0.92) < 1e-9 && Math.abs(high.scale - 1.08) < 1e-9,
  "light radius and energy stay within eight percent",
);
assert(Math.sign(high.scale - 1) === Math.sign(breathAt(0.6)), "light and skin inhale in the same phase");
assert(
  groundLight(raw, 12, true, style).scale === 1 && groundLight(raw, 2, true, { ...style, cycle: 0.6 }).intensity === 1,
  "reduced motion fixes radius and intensity",
);
assert(
  groundLight({ ...raw, walking: true }, 0, false, style).scale === 1,
  "moving mascots use the skin's breath gate",
);
const happy = groundLight(raw, 0, true, style, moodLook({ joy: 1, energy: 0.8, fright: 0 }).tint);
const sleepy = groundLight(raw, 0, true, style, moodLook({ joy: 0.4, energy: 0, fright: 0 }).tint);
assert(happy.tint[0] > happy.tint[1] && happy.tint[1] > happy.tint[2], "joy warms ground light");
assert(sleepy.tint[2] > sleepy.tint[0] && sleepy.tint.every((c) => c > 1), "fatigue pales the ground light");
function lightReplay() {
  const moods = new MoodTracker(),
    values = [];
  for (let i = 0; i < 720; i++) {
    moods.step([raw.id], 1 / 240, null);
    values.push(groundLight(raw, i / 240, false, moods.breath(raw.id), moods.look(raw.id)?.tint));
  }
  const snapshot = moods.snapshot();
  moods.step([raw.id], 0, null);
  assert(
    JSON.stringify(moods.snapshot()) === JSON.stringify(snapshot),
    "pause freezes mood and breath for ground lighting",
  );
  return values;
}
assert(JSON.stringify(lightReplay()) === JSON.stringify(lightReplay()), "two CPU replays give the same tint and pulse");
const caustics = new CausticField();
let draws = 0;
const renderer = {
  getRenderTarget: () => null,
  getMRT: () => null,
  getClearColor: (c: THREE.Color) => c.set(0),
  getClearAlpha: () => 1,
  setClearColor() {},
  setMRT() {},
  setRenderTarget() {},
  clear() {},
  render() {
    draws++;
  },
} as unknown as THREE.WebGPURenderer;
caustics.render(renderer, new THREE.Scene(), new THREE.Mesh());
assert(draws === 3, "the original entry, exit and projection passes are retained");
caustics.updateGround([raw], () => high);
caustics.render(renderer, new THREE.Scene(), new THREE.Mesh());
assert(
  draws === 3 && caustics.sampleGround().isNode,
  "breathing changes uniforms without another caustic capture or pass",
);
caustics.dispose();
console.log(`verify-contact-shadows: ${assertions} assertions passed`);
