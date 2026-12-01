import { NavGrid } from "#world/navgrid.ts";
import { createVillageDocument } from "../src/app/scene.ts";
const doc = createVillageDocument(),
  doors = doc.objects.filter((o) => o.villager);
search: for (const clearance of [0.032, 0.03, 0.025, 0.02, 0.015])
  for (const x of [0, 0.01, 0.02, 0.03])
    for (const z of [0, 0.01, 0.02, 0.03]) {
      const nav = new NavGrid(doc, { origin: { x, z }, clearance }),
        reached = doors.map(
          (o) => nav.path({ x: -0.18, z: -0.135 }, { x: o.position[0], z: o.position[2] }).length > 0,
        );
      console.log(JSON.stringify({ clearance, x, z, reached }));
      if (reached.every(Boolean)) break search;
    }
