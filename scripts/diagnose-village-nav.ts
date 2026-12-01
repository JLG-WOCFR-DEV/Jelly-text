import { createVillageDocument } from "../src/app/scene.ts";
import { NavGrid, NAV_ORIGIN } from "#world/navgrid.ts";
const doc = createVillageDocument(),
  start = { x: -0.18, z: -0.135 };
for (const letters of [true, false]) {
  const d = { ...doc, objects: doc.objects.filter((o) => letters || o.char === "blob") },
    nav = new NavGrid(d);
  const graph = nav as unknown as {
    cells: Map<string, { x: number; z: number }>;
    straight: (a: { x: number; z: number }, b: { x: number; z: number }) => boolean;
  };
  const source = nav.nearest(start),
    key = (p: { x: number; z: number }) =>
      `${Math.round((p.x - NAV_ORIGIN.x) / 0.04)},${Math.round((p.z - NAV_ORIGIN.z) / 0.04)}`,
    queue = [source],
    seen = new Set([key(source)]);
  for (let n = 0; n < queue.length; n++) {
    const p = queue[n]!;
    for (const dx of [-1, 0, 1])
      for (const dz of [-1, 0, 1]) {
        const q = graph.cells.get(
          `${Math.round((p.x - NAV_ORIGIN.x) / 0.04) + dx},${Math.round((p.z - NAV_ORIGIN.z) / 0.04) + dz}`,
        );
        if (q && !seen.has(key(q)) && graph.straight(p, q)) {
          seen.add(key(q));
          queue.push(q);
        }
      }
  }
  console.log(
    JSON.stringify({
      letters,
      component: queue.length,
      total: graph.cells.size,
      bounds: [
        Math.min(...queue.map((p) => p.x)),
        Math.max(...queue.map((p) => p.x)),
        Math.min(...queue.map((p) => p.z)),
        Math.max(...queue.map((p) => p.z)),
      ],
      reached: d.objects
        .filter((o) => o.villager)
        .map((o) => ({ id: o.villager, reached: seen.has(key(nav.nearest({ x: o.position[0], z: o.position[2] }))) })),
    }),
  );
  const origin = nav.nearest(start);
  console.log(
    JSON.stringify({
      letters,
      start: origin,
      self: nav.path(start, start),
      neighbors: [-1, 0, 1].flatMap((dx) =>
        [-1, 0, 1].map((dz) => ({
          x: origin.x + dx * 0.04,
          z: origin.z + dz * 0.04,
          safe: nav.safe({ x: origin.x + dx * 0.04, z: origin.z + dz * 0.04 }),
          path: nav.path(start, { x: origin.x + dx * 0.04, z: origin.z + dz * 0.04 }),
        })),
      ),
      doors: d.objects
        .filter((o) => o.villager)
        .map((o) => ({
          id: o.villager,
          authored: { x: o.position[0], z: o.position[2] },
          nearest: nav.nearest({ x: o.position[0], z: o.position[2] }),
          path: nav.path(start, { x: o.position[0], z: o.position[2] }),
        })),
    }),
  );
}
