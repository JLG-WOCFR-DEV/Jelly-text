import { Basin } from "../src/graphics/basin.ts";
import { JellyBody } from "../src/physics/world.ts";
import { applyBuoyancy, BASIN } from "../src/physics/water.ts";
import { PHYS } from "../src/constants.ts";

// CPU-only microbenchmark. No renderer, GPU or frame-time claim. Same harness before/after.
const stats = (values: number[]) => {
  values.sort((a, b) => a - b);
  return { medianMs: values[Math.floor(values.length / 2)], p95Ms: values[Math.floor(values.length * .95)] };
};
const results = [];
for (const count of [3, 8]) {
  const basin = new Basin(); basin.setActive(true);
  const bodies = Array.from({ length: count }, (_, i) => {
    const body = new JellyBody("blob", "blueberry", (i % 4 - 1.5) * .075, BASIN.level + .012, (Math.floor(i / 4) - .5) * .1, true);
    body.mascot = true; body.vx = .04; return body;
  });
  const mesh: number[] = [], buoyancy: number[] = [];
  for (let frame = 0; frame < 900; frame++) {
    const time = frame / 60;
    const start = performance.now();
    for (const body of bodies) applyBuoyancy(body, PHYS.step, time, false);
    const middle = performance.now();
    basin.update(bodies.map(body => body.toSample()), time, false, "high");
    const end = performance.now();
    if (frame >= 120) { buoyancy.push(middle - start); mesh.push(end - middle); }
  }
  results.push({ bodies: count, basinUpdate: stats(mesh), buoyancyPerStep: stats(buoyancy) });
  basin.dispose();
}
console.log(JSON.stringify({ kind: "water-cpu-benchmark", frames: 780, warmup: 120, results }, null, 2));
