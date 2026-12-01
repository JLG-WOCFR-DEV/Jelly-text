import { JellyWorld } from "../src/physics/world.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { DEFAULT_MATERIAL, DEFAULT_GEOMETRY } from "../src/app/registry.ts";
import { pairDistance } from "../src/sdf/topology.ts";
const doc = createDefaultDocument();
doc.objects = [];
const world = new JellyWorld();
world.solids = sceneSolids({ ...doc, floor: "salon" });
world.configureDefaults({ ...DEFAULT_MATERIAL, ...DEFAULT_GEOMETRY, fusionMode: "contact" });
const m = world.spawnBlob("blueberry", true)!;
m.mascot = true;
m.mascotShape = "ghost";
m.cage = m.makeCage();
const l = world.spawn("J", "lime", true)!;
world.configure({ ...DEFAULT_MATERIAL, ...DEFAULT_GEOMETRY, fusionMode: "contact" }, [m.id, l.id]);
m.px = -0.046;
m.pz = 0;
m.py = bodyHalfHeight(m.toSample());
l.px = 0.012;
l.pz = 0;
l.scale = 1;
m.scale = 1;
l.py = bodyHalfHeight(l.toSample());
for (let i = 0; i < 1440; i++) {
  world.step(null, false);
  if (i % 240 === 0) {
    const k = world.links[0];
    const s = world.samples();
    console.log(
      i / 240,
      k
        ? [
            k.state,
            k.adhered?.toFixed(2),
            !!k.graft,
            k.damage?.toFixed(2),
            (pairDistance(s[0]!, s[1]!) / k.rest).toFixed(3),
          ]
        : "none",
    );
  }
}
