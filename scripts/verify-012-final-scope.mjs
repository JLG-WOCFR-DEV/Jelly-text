import { spawnSync } from "node:child_process";
import { JellyWorld } from "../src/physics/world.ts";
import { PHYS } from "../src/constants.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
const protectedPaths = [
  "src/physics",
  "src/sdf",
  "src/engines",
  "src/input.ts",
  "src/app/controller.ts",
  "src/app/scene.ts",
  "src/app/types.ts",
  "src/services/video.ts",
];
const diff = spawnSync("git", ["diff", "--name-only", "28dd437", "--", ...protectedPaths], { encoding: "utf8" });
if (diff.status !== 0 || diff.stdout.trim()) throw new Error("Un fichier en lecture seule a changé : " + diff.stdout);
function mascotRise(targetIndex) {
  const scene = sceneForUI("waves"),
    world = new JellyWorld();
  world.setBasin(true);
  world.setWaveMachine("swell");
  world.setWaterQuality(scene.quality);
  const bodies = scene.objects.map((object) => {
    const body = world.spawn(object.char, object.flavor, true);
    body.mascot = !!object.mascot;
    body.mascotShape = object.mascotShape ?? "drop";
    Object.assign(body.config, object.geometry, object.parameters, { fusionMode: "off" });
    body.cage = body.makeCage();
    [body.px, body.py, body.pz] = object.position;
    return body;
  });
  const body = bodies[targetIndex];
  let history = [],
    rise = 0;
  for (let i = 0; i < Math.round(12 / PHYS.step); i++) {
    body.control = { x: 0, z: 0, running: false, jump: false };
    world.step(null, false);
    if (world.swimming(body)) {
      history = history.filter((p) => world.time - p.time <= 0.4);
      for (const p of history) rise = Math.max(rise, body.py - p.y);
      history.push({ time: world.time, y: body.py });
    } else history = [];
  }
  return {
    id: scene.objects[targetIndex].id,
    shape: body.mascotShape,
    maxRise: rise,
    threshold: 0.015,
    waveCriterion: rise > 0.015,
  };
}
const shapes = [0, 1, 2].map(mascotRise);
console.log(
  JSON.stringify(
    {
      protectedFilesUnchanged: true,
      protectedPaths,
      scene: "Grosses vagues",
      quality: "high",
      seconds: 12,
      windowSeconds: 0.4,
      shapes,
    },
    null,
    2,
  ),
);
