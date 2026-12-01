import { Basin } from "../src/graphics/basin.ts";
import { JellyBody } from "../src/physics/world.ts";
import { applyBuoyancy, BASIN } from "../src/physics/water.ts";
import { PHYS } from "../src/constants.ts";
import { WaterField } from "../src/physics/water-field.ts";
import { WaveMachine } from "../src/physics/wave-machine.ts";

// CPU-only microbenchmark. No renderer, GPU or frame-time claim. Same harness before/after.
const stats = (values: number[]) => {
  values.sort((a, b) => a - b);
  return { medianMs: values[Math.floor(values.length / 2)], p95Ms: values[Math.floor(values.length * 0.95)] };
};
const results = [];
for (const count of [3, 8]) {
  const basin = new Basin();
  basin.setActive(true);
  const field = new WaterField(),
    machine = new WaveMachine();
  machine.setMode("storm", 0);
  const bodies = Array.from({ length: count }, (_, i) => {
    const body = new JellyBody(
      "blob",
      "blueberry",
      ((i % 4) - 1.5) * 0.075,
      BASIN.level + 0.012,
      (Math.floor(i / 4) - 0.5) * 0.1,
      true,
    );
    body.mascot = true;
    body.vx = 0.04;
    return body;
  });
  const mesh: number[] = [],
    buoyancy: number[] = [],
    water: number[] = [];
  for (let frame = 0; frame < 900; frame++) {
    const time = frame / 60;
    const start = performance.now();
    for (let step = 0; step < 4; step++) {
      machine.step(field, time + step * PHYS.step, false);
      field.step();
    }
    const physicsEnd = performance.now();
    for (const body of bodies) applyBuoyancy(body, PHYS.step, time, false, field);
    const middle = performance.now();
    basin.update(
      bodies.map((body) => body.toSample()),
      time,
      false,
      "high",
      field,
      machine.state,
    );
    const end = performance.now();
    if (frame >= 120) {
      water.push(physicsEnd - start);
      buoyancy.push(middle - physicsEnd);
      mesh.push(end - middle);
    }
  }
  results.push({
    bodies: count,
    basinUpdate: stats(mesh),
    buoyancyPerStep: stats(buoyancy),
    fieldPer60HzFrame: stats(water),
  });
  basin.dispose();
}
console.log(JSON.stringify({ kind: "water-cpu-benchmark", frames: 780, warmup: 120, results }, null, 2));
