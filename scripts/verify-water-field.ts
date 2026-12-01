import { WaterField, WATER_SPEED } from "../src/physics/water-field.ts";
import { BASIN } from "../src/physics/water.ts";
import { JellyBody, JellyWorld } from "../src/physics/world.ts";
import { PHYS } from "../src/constants.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
const advance = (field: WaterField, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) field.step();
};
for (const quality of ["high", "eco"] as const) {
  const field = new WaterField(quality);
  assert(field.cfl() < 1, `${quality}: CFL stability`);
  assert((BASIN.rx * 2) / WATER_SPEED >= 2 && (BASIN.rx * 2) / WATER_SPEED <= 3, "2–3 second crossing");
  field.addImpulse(0, 0, 0.035, 0.04);
  let wallPeak = 0,
    reflectedPeak = 0,
    earlyWall = 0;
  const energy = [field.energy()];
  for (let step = 0; step < 240 * 12; step++) {
    field.step();
    const t = step * PHYS.step;
    if (t < 0.5) earlyWall = Math.max(earlyWall, Math.abs(field.sample(0.28, 0).height - BASIN.level));
    if (t > 0.9 && t < 1.6) wallPeak = Math.max(wallPeak, Math.abs(field.sample(0.28, 0).height - BASIN.level));
    if (t > 1.7 && t < 2.9) reflectedPeak = Math.max(reflectedPeak, Math.abs(field.sample(0, 0).height - BASIN.level));
    if ((step + 1) % 240 === 0) energy.push(field.energy());
  }
  assert(
    earlyWall < wallPeak * 0.001 && wallPeak > 0.00002,
    `${quality}: pulse travels to the wall, no instantaneous ring`,
  );
  assert(reflectedPeak > 0.00001, `${quality}: reflected wave returns to centre`);
  assert(
    energy.slice(1).every((e, i) => e < energy[i]!),
    `${quality}: source-free energy decreases each second`,
  );
  const snapshot = field.snapshot();
  advance(field, 0.5);
  const after = JSON.stringify(field.snapshot());
  field.restore(snapshot);
  advance(field, 0.5);
  assert(JSON.stringify(field.snapshot()) === after, `${quality}: checkpoint gives bit-identical evolution`);
  advance(field, 600);
  assert(
    field.heights.every(Number.isFinite) && field.velocities.every(Number.isFinite),
    `${quality}: ten minutes remain finite`,
  );
  assert(field.energy() < energy[0]! * 1e-12, `${quality}: no source-free energy drift`);
  console.log(JSON.stringify({ quality, cfl: field.cfl(), wallPeak, reflectedPeak, energy }));
}

const world = new JellyWorld();
world.setBasin(true);
const body = new JellyBody("blob", "lime", -0.12, BASIN.level + 0.012, 0, true);
world.bodies = [body];
for (let i = 0; i < 240 * 4; i++) world.step(null, true);
const initial = world.snapshot();
const endings: string[] = [];
for (const hz of [30, 60, 120]) {
  world.restore(initial);
  for (let frame = 0; frame < hz * 2; frame++) for (let step = 0; step < 240 / hz; step++) world.step(null, false);
  endings.push(JSON.stringify(world.snapshot()));
}
assert(
  endings.every((value) => value === endings[0]),
  "30, 60 and 120 Hz yield identical whole-world state",
);
world.restore(initial);
const energyBefore = world.water!.energy();
// Authoring position changes are observed by the next physical step, never by rendering.
for (let i = 0; i < 120; i++) {
  world.bodies[0]!.px += 0.0015;
  world.step(null, false);
}
assert(world.water!.energy() > energyBefore * 2, "dragging injects measurable energy");
assert(
  Math.abs(world.water!.sample(-0.06, 0.025).height - BASIN.level) > 0.000001,
  "wake remains behind the moving jelly",
);
const frozen = JSON.stringify(world.water!.snapshot());
world.samples();
world.samples();
assert(JSON.stringify(world.water!.snapshot()) === frozen, "render samples cannot advance paused water");
const checkpoint = world.snapshot();
for (let i = 0; i < 120; i++) world.step(null, false);
const next = JSON.stringify(world.snapshot());
world.restore(checkpoint);
for (let i = 0; i < 120; i++) world.step(null, false);
assert(next === JSON.stringify(world.snapshot()), "coupling tracks are restored with the field");
world.setBasin(false);
assert(world.water === null, "removing the basin releases its CPU field");
console.log(JSON.stringify({ kind: "water-field-verification", assertions }));
