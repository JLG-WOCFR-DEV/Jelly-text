import * as THREE from "three/webgpu";
import { JellyBody, JellyWorld } from "../src/physics/world.ts";
import { BASIN, applyBuoyancy, basinRadius, inBasin, resolveBasin, submergedFraction, waterSample } from "../src/physics/water.ts";
import { PHYS } from "../src/constants.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { MASCOT_SHAPES } from "../src/sdf/mascot-shapes.ts";
import { WaterRipples } from "../src/graphics/water-ripples.ts";
import { Basin } from "../src/graphics/basin.ts";
import { createMockApp, decodeScene, encodeScene } from "../src/app/index.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";

let assertions = 0;
function assert(value: unknown, message: string): void { assertions++; if (!value) throw new Error(message); }
const advance = (world: JellyWorld, seconds: number) => { for (let i = 0; i < seconds / PHYS.step; i++) world.step(null, false); };
const floatHeights: Record<string,number> = {};
for (const shape of MASCOT_SHAPES) {
  const world = new JellyWorld(), body = new JellyBody("blob", "blueberry", 0, .17, 0, true);
  body.mascot = true; body.mascotShape = shape.id; body.cage = body.makeCage(); body.config.fusionMode = "off";
  world.bodies = [body]; world.setBasin(true); advance(world, 8);
  const fraction = submergedFraction(body.toSample()); floatHeights[shape.id] = body.py;
  assert(Math.abs(fraction-BASIN.densityRatio) < .08, `${shape.id} finds a partly submerged equilibrium`);
  assert(body.py - bodyHalfHeight(body.toSample()) > BASIN.bottom + .003, `${shape.id} floats above the bottom`);
  assert(Math.abs(body.vy) < .01 && !body.asleep, `${shape.id} settles gently without sleeping on the water`);
  const snapshot = world.snapshot(); advance(world, .5); const after = JSON.stringify(world.snapshot());
  world.restore(snapshot); advance(world, .5);
  assert(JSON.stringify(world.snapshot()) === after, `${shape.id} replay restores buoyancy and wave phase exactly`);
  world.setBasin(false); advance(world, 3);
  assert(world.bodies[0]!.py < floatHeights[shape.id]! - .01, `${shape.id} returns to the floor after removing the water`);
}
const body = new JellyBody("blob", "lime", .6, .02, 0, true);
assert(applyBuoyancy(body,PHYS.step,1,false) === 0, "water never lifts a body outside the bowl");
assert(!inBasin(BASIN.rx * 1.01,0) && inBasin(0,BASIN.rz * .99), "ellipse containment uses both dimensions");
body.px = BASIN.rx * .98; body.py = BASIN.level; body.vx = .2;
resolveBasin(body,.2,0,.03);
assert(basinRadius(body.px,body.pz) < 1 && body.vx < 0, "submerged motion meets the inner wall");
body.px = BASIN.rx * 1.02; body.py = .25;
resolveBasin(body,.2,0,.18);
assert(body.px === BASIN.rx * 1.02, "lifting above the lip permits leaving the basin");
for (const time of [0,.5,3,200]) for (const [x,z] of [[0,0],[.1,.05],[BASIN.rx,0]]) {
  const sample = waterSample(x!,z!,time);
  assert(Object.values(sample).every(Number.isFinite) && Math.abs(sample.height-BASIN.level)<.003, "wave heights and normals remain finite and small");
  assert(waterSample(x!,z!,time,true).height === BASIN.level, "reduced motion removes ambient waves");
}
const wakes = new WaterRipples(); body.px = 0; body.py = .15; wakes.update([body.toSample()],0,false);
body.py = BASIN.level; wakes.update([body.toSample()],.1,false);
assert(wakes.ripples.length === 1, "entering the water launches a ring");
const paused = JSON.stringify(wakes.sample(.015,.02,.1,false)); wakes.update([body.toSample()],.1,false);
assert(wakes.ripples.length === 1 && JSON.stringify(wakes.sample(.015,.02,.1,false)) === paused, "pause freezes the wakes");
body.px = .05; wakes.update([body.toSample()],.1,false);
assert(wakes.ripples.length === 2 && wakes.ripples[1]!.x === 0, "manual movement at a paused clock leaves a wake behind the body");
body.vx = .2;
for (let i=1;i<50;i++) wakes.update([body.toSample()],.1+i*.15,false);
assert(wakes.ripples.length <= 12, "wake storage is bounded during a long swim");
wakes.update([],12,false); assert(wakes.ripples.length === 0, "old rings decay without orphan bodies");
wakes.update([body.toSample()],0,false); assert(wakes.ripples.length === 0, "rewinding clears waves from the future");

const pool = sceneForUI("pool")!;
assert(pool.floor === "pool" && pool.objects.length === 3 && pool.objects.every(object=>object.mascot), "the demonstration has three real floating companions");
assert(decodeScene(encodeScene(pool)).floor === "pool", "water is retained by export and import");
const {app} = createMockApp(); const original = app.getState().document.floor;
assert((await app.dispatch({type:"setFloor",floor:"pool"})).ok, "existing compositions can add the basin");
await app.dispatch({type:"undo"}); assert(app.getState().document.floor === original, "one undo removes the basin");
await app.dispatch({type:"redo"}); assert(app.getState().document.floor === "pool", "redo restores it");

const basin = new Basin(), scene = new THREE.Scene(); scene.add(basin.group); basin.setActive(true);
basin.update([body.toSample()],1,false,"high");
assert(basin.water.material.ior === 1.333 && basin.water.material.transmission > .9, "water uses refractive physical optics");
assert(basin.water.layers.mask === 1 && basin.group.children.length === 4, "water and ceramic stay out of the jelly caustic capture");
const normal = basin.water.geometry.getAttribute("normal"), position = basin.water.geometry.getAttribute("position") as THREE.BufferAttribute;
for (let i=0;i<position.count;i+=20) assert(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-6, "animated water normals stay normalized");
const version = position.version; basin.update([body.toSample()],1,false,"high"); assert(position.version === version, "paused water does not upload unchanged vertex buffers");
basin.update([],1,true,"eco");
assert(Math.abs(position.getY(150)-BASIN.level)<1e-7 && position.version>version, "changing reduced motion while paused flattens ambient waves immediately");
let releases=0; basin.water.geometry.addEventListener("dispose",()=>releases++);
basin.setActive(false); basin.setActive(true); assert(releases===0, "decor changes reuse the water resources");
basin.dispose(); basin.dispose(); assert(releases===1 && !scene.children.includes(basin.group), "owned water resources are released exactly once");
console.log(JSON.stringify({kind:"basin-verification",assertions,floatHeights}));
