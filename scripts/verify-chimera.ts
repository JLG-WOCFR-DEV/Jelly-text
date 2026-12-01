import {
  FACE_CLEAR,
  GRAFT_SECONDS,
  GRAFT_TEAR,
  JellyWorld,
  seatBesideFace,
  type BodyEvent,
  type GrabState,
} from "../src/physics/world.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { PHYS } from "../src/constants.ts";
import { unyawWorldXZ } from "../src/sdf/mascot-profile.ts";
import { ChallengeTracker } from "../src/services/challenges.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const tick = (world: JellyWorld, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) {
    each?.();
    world.step(null, false);
  }
};

/** A ghost walks into a J: pushed, stuck, then part of it. */
function chimera(fusion: "contact" | "off" = "contact") {
  const world = new JellyWorld(),
    events: BodyEvent[] = [];
  world.configureDefaults({ fusionMode: fusion });
  const mascot = world.spawnBlob("blueberry", true)!;
  mascot.mascot = true;
  mascot.mascotShape = "ghost";
  mascot.cage = mascot.makeCage();
  mascot.px = mascot.pz = 0;
  mascot.py = bodyHalfHeight(mascot.toSample());
  const letter = world.spawn("J", "lime", true)!;
  letter.px = 0;
  letter.pz = -0.07;
  letter.scale = 1;
  letter.py = bodyHalfHeight(letter.toSample()) + 0.002;
  world.onBodyEvent = (event) => {
    if (event.type === "graft" || event.type === "tear") events.push(event);
  };
  tick(world, 1);
  let graftedAt = -1;
  tick(world, 3, () => {
    mascot.control = { x: 0, z: -1, running: false, jump: false };
    if (graftedAt < 0 && events.length) graftedAt = world.samples().length;
  });
  return { world, mascot, letter, events };
}

const { world, mascot, letter, events } = chimera();
assert(
  events.length === 1 && events[0]!.type === "graft" && events[0]!.id === mascot.id && events[0]!.letter === letter.id,
  "a letter stuck to the walking mascot becomes part of it, once",
);
const faceAngle = () => {
  const link = world.links.find((item) => item.graft)!;
  return Math.abs(Math.atan2(link.graft!.lx, link.graft!.lz));
};
assert(
  faceAngle() >= FACE_CLEAR - 1e-6,
  `a letter grafted in front slides beside the face (${((faceAngle() * 180) / Math.PI).toFixed(0)}°)`,
);
const kept = seatBesideFace(0.04, -0.01, 0.3);
assert(kept.sx === 0.04 && kept.sz === -0.01 && kept.syaw === 0.3, "a part already beside or behind keeps its seat");
const moved = seatBesideFace(0.005, 0.05, 0);
assert(
  Math.abs(Math.hypot(moved.sx, moved.sz) - Math.hypot(0.005, 0.05)) < 1e-12 &&
    Math.abs(Math.atan2(moved.sx, moved.sz)) >= FACE_CLEAR,
  "a front seat turns around the body at the same distance",
);
const local = () => {
  const [x, z] = unyawWorldXZ(letter.px - mascot.px, letter.pz - mascot.pz, mascot.yaw);
  return [x, letter.py - mascot.py, z];
};
const seat = local();
tick(world, 2, () => {
  mascot.control = { x: 1, z: 0, running: true, jump: false };
});
const turned = local();
assert(
  turned.every((value, i) => Math.abs(value - seat[i]!) < 0.003),
  `the part keeps its seat and turns with the mascot: ${seat} → ${turned}`,
);
assert(Math.abs(mascot.px) > 0.2, "the chimera runs at full speed instead of pushing the letter");
mascot.control = { x: 0, z: 0, running: false, jump: true };
tick(world, 0.3);
assert(letter.py - bodyHalfHeight(letter.toSample()) > 0.03, "the part jumps with the mascot");
tick(world, 1.5, () => {
  mascot.control = { x: 0, z: 0, running: false, jump: false };
});
assert(
  world.tethers().some((t) => (t.a === mascot.id && t.b === letter.id) || (t.a === letter.id && t.b === mascot.id)),
  "the seam stays drawn as one surface",
);

// Undo and replay: the graft is part of the world checkpoint and replays identically.
const checkpoint = world.snapshot();
tick(world, 1, () => {
  mascot.control = { x: 0, z: 1, running: false, jump: false };
});
const first = [letter.px, letter.py, letter.pz];
world.restore(checkpoint);
const [m2, l2] = [world.bodies.find((b) => b.id === mascot.id)!, world.bodies.find((b) => b.id === letter.id)!];
tick(world, 1, () => {
  m2.control = { x: 0, z: 1, running: false, jump: false };
});
assert(
  [l2.px, l2.py, l2.pz].every((v, i) => Math.abs(v - first[i]!) < 1e-9),
  "a restored checkpoint keeps the chimera and replays it exactly",
);

// A gentle tug keeps the part; a real pull tears it off.
m2.control = null;
world.beginGrab(l2.id, l2.px, l2.py, l2.pz);
const grab: GrabState = { bodyId: l2.id, targetX: l2.px, targetY: l2.py, targetZ: l2.pz, velX: 0, velY: 0, velZ: 0 };
const pull = (distance: number) => {
  const [ox, oz] = [l2.px - m2.px, l2.pz - m2.pz],
    len = Math.hypot(ox, oz) || 1;
  grab.targetX = l2.px + (ox / len) * distance;
  grab.targetZ = l2.pz + (oz / len) * distance;
  for (let i = 0; i < 60; i++) world.step(grab, false);
};
const before = events.length;
pull(GRAFT_TEAR * 0.4);
assert(
  events.length === before && world.tethers().some((t) => t.a === l2.id || t.b === l2.id),
  "a gentle tug does not tear the part",
);
for (let k = 0; k < 6 && events.length === before; k++) pull(0.03);
assert(events.at(-1)?.type === "tear", "pulling hard tears the part off");
world.endGrab(grab);
tick(world, 1);
assert(!world.snapshot().links.some((link) => link.graft), "a torn part is free again");

// Letters alone never make a chimera, and fusion off forbids it.
const pair = new JellyWorld();
const grafts: string[] = [];
pair.onBodyEvent = (event) => {
  if (event.type === "graft") grafts.push(event.type);
};
const a = pair.spawn("O", "lime", true)!,
  b = pair.spawn("O", "yuzu", true)!;
a.scale = b.scale = 1;
a.px = -0.03;
b.px = 0.03;
tick(pair, GRAFT_SECONDS * 3);
assert(!grafts.length, "two letters fuse but never graft");
assert(chimera("off").events.length === 0, "fusion off keeps the mascot and letters apart");

// One rigid creature: a wall overlapping the part pushes the whole chimera out, by the same amount.
{
  const { world: walled, mascot: hero, letter: part } = chimera();
  tick(walled, 1, () => {
    hero.control = null;
  });
  const out = Math.hypot(part.px - hero.px, part.pz - hero.pz),
    nx = (part.px - hero.px) / out,
    nz = (part.pz - hero.pz) / out;
  // A thin slab across the line from the mascot to its part, two centimetres into the part.
  const wall = {
    id: "wall",
    kind: "block" as const,
    px: part.px + nx * 0.01,
    py: 0.2,
    pz: part.pz + nz * 0.01,
    hx: Math.abs(nx) > Math.abs(nz) ? 0.004 : 0.3,
    hy: 0.2,
    hz: Math.abs(nx) > Math.abs(nz) ? 0.3 : 0.004,
    surface: "wall" as const,
  };
  const offset = [part.px - hero.px, part.pz - hero.pz],
    heroBefore = [hero.px, hero.pz];
  walled.solids = [wall];
  tick(walled, 0.5, () => {
    hero.control = null;
  });
  const moved = Math.hypot(hero.px - heroBefore[0]!, hero.pz - heroBefore[1]!);
  assert(moved > 0.008, `the wall pushes the mascot back through its part (${moved.toFixed(4)} m)`);
  assert(
    Math.abs(part.px - hero.px - offset[0]!) < 0.002 && Math.abs(part.pz - hero.pz - offset[1]!) < 0.002,
    "the part keeps its seat while the creature is pushed",
  );
  assert(
    walled.links.some((link) => link.graft),
    "the chimera holds together against the wall",
  );
}

// Two mascots: a chimera with two heads, both faces looking the same way.
function twoHeads(steerB = false) {
  const world = new JellyWorld(),
    events: BodyEvent[] = [];
  world.onBodyEvent = (event) => {
    if (event.type === "graft") events.push(event);
  };
  const make = (x: number, shape: "ghost" | "mochi") => {
    const body = world.spawnBlob("blueberry", true)!;
    body.mascot = true;
    body.mascotShape = shape;
    body.cage = body.makeCage();
    body.px = x;
    body.pz = 0;
    body.py = bodyHalfHeight(body.toSample());
    return body;
  };
  const a = make(-0.035, "ghost"),
    b = make(steerB ? 0.08 : 0.035, "mochi");
  tick(world, 3, () => {
    if (steerB) b.control = { x: -1, z: 0, running: false, jump: false };
  });
  if (steerB) b.control = null;
  return { world, a, b, events };
}
{
  const { world: pair, a, b, events: grafts } = twoHeads();
  assert(
    grafts.length === 1 && grafts[0]!.id === a.id && grafts[0]!.letter === b.id,
    "two mascots left touching become one chimera; the older one carries",
  );
  tick(pair, 1);
  const seat = pair.links.find((link) => link.graft)!.graft!;
  assert(
    Math.abs(Math.abs(Math.atan2(seat.lx, seat.lz)) - Math.PI / 2) < 0.02 && Math.abs(seat.yaw) < 1e-6,
    "the second head sits beside the first and looks the same way",
  );
  assert(Math.abs(b.yaw - a.yaw) < 1e-6, "both faces turn together");
  // Embodying the second head walks the whole creature; letting go stops it.
  const start = [a.px, a.pz];
  tick(pair, 1.5, () => {
    b.control = { x: 0, z: 1, running: false, jump: false };
  });
  assert(
    Math.hypot(a.px - start[0]!, a.pz - start[1]!) > 0.12 &&
      Math.abs(Math.hypot(b.px - a.px, b.pz - a.pz) - Math.hypot(seat.lx, seat.lz)) < 0.003,
    "steering the passenger head walks the chimera",
  );
  b.control = null;
  tick(pair, 1.5);
  const rest = [a.px, a.pz];
  tick(pair, 0.5);
  assert(
    !a.control && Math.hypot(a.px - rest[0]!, a.pz - rest[1]!) < 0.002,
    "releasing the passenger head stops the chimera",
  );
  // No chains: a third mascot pressed against the passenger is not carried by it.
  const third = pair.spawnBlob("strawberry", true)!;
  third.mascot = true;
  third.cage = third.makeCage();
  third.px = b.px + (b.px - a.px) * 0.95;
  third.pz = b.pz + (b.pz - a.pz) * 0.95;
  third.py = bodyHalfHeight(third.toSample());
  tick(pair, 3);
  assert(
    !pair.links.some((link) => link.graft && (link.graft.host === b.id || link.graft.guest === a.id)),
    "a passenger never carries, and the host is never carried",
  );
}
{
  const { events: grafts, b } = twoHeads(true);
  assert(grafts[0]?.id === b.id, "the embodied mascot carries the one it walks into");
}

// The goal counts it anywhere.
const tracker = new ChallengeTracker();
assert(
  tracker
    .step({
      floor: "wood",
      swimming: false,
      time: 1,
      px: 0,
      py: 0.03,
      pz: 0,
      half: 0.03,
      grounded: true,
      climbing: null,
      solids: [],
      events: ["graft"],
    })
    .join() === "chimera",
  "becoming a chimera is a goal on every floor",
);
console.log(`verify-chimera: ${assertions} assertions passed`);
