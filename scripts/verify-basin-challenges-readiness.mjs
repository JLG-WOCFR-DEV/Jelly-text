import { JellyWorld } from "../src/physics/world.ts";
import { PHYS } from "../src/constants.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { BASIN, overCoping, basinFootprint } from "../src/physics/water.ts";
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
function measure(mode, walking) {
  const scene = sceneForUI("waves"),
    world = new JellyWorld();
  world.setBasin(true);
  world.setWaveMachine(mode);
  const bodies = scene.objects.map((object) => {
    const body = world.spawn(object.char, object.flavor, true);
    body.mascot = !!object.mascot;
    body.mascotShape = object.mascotShape ?? "drop";
    Object.assign(body.config, object.geometry, object.parameters, { fusionMode: "off" });
    body.cage = body.makeCage();
    [body.px, body.py, body.pz] = object.position;
    return body;
  });
  const body = bodies[0];
  let maxRise = 0,
    swimSeconds = 0,
    lastSwim = -Infinity,
    coping = false,
    history = [];
  for (let i = 0; i < Math.round(12 / PHYS.step); i++) {
    body.control = { x: walking ? -1 : 0, z: 0, running: false, jump: false };
    world.step(null, false);
    const swimming = world.swimming(body),
      sample = body.toSample();
    if (swimming) {
      swimSeconds += PHYS.step;
      lastSwim = world.time;
      history = history.filter((p) => world.time - p.time <= 0.4);
      for (const p of history) maxRise = Math.max(maxRise, body.py - p.y);
      history.push({ time: world.time, y: body.py });
    } else {
      history = [];
      if (
        world.time - lastSwim < 1 &&
        world.grounded(body) &&
        Math.abs(body.py - bodyHalfHeight(sample) - BASIN.rim) <= 0.006 &&
        overCoping(body.px, body.pz, basinFootprint(sample))
      )
        coping = true;
    }
  }
  return { mode, walking, maxRise, swimSeconds, coping, waveCriterion: mode !== "off" && maxRise > 0.015 };
}
const idleSwell = measure("swell", false),
  bankSwell = measure("swell", true),
  calm = measure("off", false);
assert(idleSwell.swimSeconds >= 6, "the real fixture supports six seconds of swimming");
assert(bankSwell.coping, "real swimming reaches the coping within a second of leaving the water");
assert(!calm.waveCriterion, "calm water never counts as surfing");
console.log(
  JSON.stringify(
    {
      scene: "Grosses vagues",
      controlledMascot: "pool-bunny",
      secondsPerCase: 12,
      threshold: 0.015,
      windowSeconds: 0.4,
      idleSwell,
      bankSwell,
      calm,
      waveAcceptance: idleSwell.waveCriterion,
      blocked: !idleSwell.waveCriterion
        ? "Le critère positif Surfer ne peut pas être accepté sur cette recette sans modifier la physique ou le seuil."
        : null,
    },
    null,
    2,
  ),
);
