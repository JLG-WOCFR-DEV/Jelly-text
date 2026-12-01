import { applyWalk, EXPLORE_JUMP, EXPLORE_RUN, EXPLORE_SPEED, faceYaw, lerpAngle } from "../explore.ts";
import { PHYS } from "../constants.ts";
import { bodyHalfHeight } from "../sdf/field.ts";
import { bodyFootprint, maxBodyFootprint, solidSide } from "./solid-contact.ts";
import { heightOnSolid, type SolidBody } from "./solids.ts";
import { BASIN, basinFootprint, basinRadius, inBasin } from "./water.ts";
import type { JellyBody } from "./world.ts";

export type MascotControl = { x: number; z: number; running: boolean; jump: boolean };
export type ClimbContact = { id: string; nx: number; nz: number };
const REACH = 0.006;
const DETACH_SECONDS = 0.3;
/** Walking into furniture no higher than a sofa seat hops onto it; taller pieces need a jump. */
export const HOP_MAX = 0.11;
// A step as small as the sofa back above its cushions (1 cm) still needs a hop: there is no step-up.
const HOP_PROBE = 0.012,
  MIN_STEP = 0.004,
  HOP_CLEARANCE = 0.028,
  HOP_SECONDS = 0.25,
  HOP_CARRY = 0.8;

/** Swimming into the basin wall hauls the mascot onto the coping; the swim hop alone cannot clear it. */
const HAUL_BOOST = 1.45,
  HAUL_CLEARANCE = 0.018,
  COPING_LIFT = 0.02;
function hauls(body: JellyBody, x: number, z: number): boolean {
  const length = Math.hypot(x, z);
  if (length < 0.5) return false;
  const nx = x / length,
    nz = z / length;
  if ((body.px / BASIN.rx ** 2) * nx + (body.pz / BASIN.rz ** 2) * nz <= 0) return false;
  const ahead = basinFootprint(body.toSample()) + HOP_PROBE * 2;
  return basinRadius(body.px + nx * ahead, body.pz + nz * ahead) >= 1;
}

/** Height of the furniture just ahead of the body, if a small hop can reach it. */
function hopTarget(
  body: JellyBody,
  solids: readonly SolidBody[],
  half: number,
  x: number,
  z: number,
  basin: boolean,
): number | null {
  const length = Math.hypot(x, z);
  if (length < 0.5) return null;
  const nx = x / length,
    nz = z / length,
    feet = body.py - half;
  const reach = bodyFootprint(body.toSample(), nx, nz);
  let target: number | null = null;
  // The near probe triggers the hop; the far one aims it over thin ledges, like the sofa base under the seat.
  for (const [ahead, trigger] of [
    [reach + HOP_PROBE, true],
    [reach * 2 + HOP_PROBE, false],
  ] as const) {
    const ax = body.px + nx * ahead,
      az = body.pz + nz * ahead;
    for (const solid of solids) {
      if (solid.surface !== "furniture") continue;
      const top = heightOnSolid(solid, ax, az);
      if (top === null || top <= feet + MIN_STEP) continue;
      // Beneath a bridge deck there is nothing to hop onto.
      if (solid.thickness !== undefined && feet < top - solid.thickness - 0.01) continue;
      if (top - feet > HOP_MAX) {
        if (trigger) return null;
        continue;
      }
      if (trigger || target !== null) target = Math.max(target ?? top, top);
    }
    // The basin coping is a step like the sofa seat: walking in climbs onto it, the next step is the water.
  }
  // The basin coping is a step like the sofa seat: walking in climbs onto it, the next step is the water.
  // Its wall keeps the wider basin footprint away, so the probe starts from there, and the hop
  // rises a little higher to stay above the coping while crossing that footprint.
  const coping = basinFootprint(body.toSample()) + HOP_PROBE;
  if (
    basin &&
    !inBasin(body.px, body.pz) &&
    BASIN.rim > feet + HOP_PROBE &&
    BASIN.rim - feet <= HOP_MAX &&
    basinRadius(body.px + nx * coping, body.pz + nz * coping) <= BASIN.outer
  )
    target = Math.max(target ?? 0, BASIN.rim + COPING_LIFT);
  return target === null ? null : target - feet;
}

/** Runs on the physics clock, so grip and jump behave identically at every frame rate. */
export function stepMascotControl(
  body: JellyBody,
  solids: readonly SolidBody[],
  grounded: boolean,
  swimming: boolean,
  dt: number,
  basin = false,
): void {
  body.climbCooldown = Math.max(0, body.climbCooldown - dt);
  const input = body.control;
  if (!input || !body.mascot || body.grabbing) {
    body.climbing = null;
    return;
  }
  const jump = input.jump;
  input.jump = false;
  if (input.x || input.z || jump) {
    body.asleep = false;
    body.sleepTimer = 0;
  }
  const sample = body.toSample(),
    half = bodyHalfHeight(sample);
  let contact: (ClimbContact & { top: number; distance: number; extent: number; wall: boolean }) | null = null;
  if (!swimming && body.config.adhesion > 0.05 && body.climbCooldown === 0) {
    // A solid beyond the widest footprint cannot be in reach: skip its shape search.
    const widest = maxBodyFootprint(sample);
    for (const solid of solids) {
      if (solid.kind === "ramp" || solid.surface === "furniture") continue;
      const top = solid.py + solid.hy;
      if (body.py - half >= top + 0.002 || body.py + half <= solid.py - solid.hy) continue;
      const side = solidSide(solid, body.px, body.pz);
      if (side.distance > widest + REACH) continue;
      const extent = bodyFootprint(sample, side.nx, side.nz);
      if (side.distance > extent + REACH || side.distance < -REACH) continue;
      const held = body.climbing?.id === solid.id;
      const into = -(input.x * side.nx + input.z * side.nz);
      if (!held && (into < 0.4 || body.py > top)) continue;
      if (!contact || held || side.distance < contact.distance) {
        contact = { id: solid.id, ...side, extent, top, wall: solid.surface === "wall" };
        if (held) break;
      }
    }
  }
  const away = contact ? input.x * contact.nx + input.z * contact.nz : 0;
  if (contact && (jump || away > 0.35)) {
    body.climbing = null;
    body.climbCooldown = DETACH_SECONDS;
    applyWalk(body, input, false, grounded, dt, swimming, input.running);
    const push = jump ? EXPLORE_SPEED * 1.5 : EXPLORE_SPEED;
    body.vx = contact.nx * push;
    body.vz = contact.nz * push;
    if (jump) {
      body.vy = EXPLORE_JUMP;
      body.squashV += 0.8;
    }
    return;
  }
  body.climbing = contact ? { id: contact.id, nx: contact.nx, nz: contact.nz } : null;
  if (!contact) {
    const rise =
      !jump && grounded && !swimming && body.climbCooldown === 0
        ? hopTarget(body, solids, half, input.x, input.z, basin)
        : null;
    const haul = swimming && body.climbCooldown === 0 && hauls(body, input.x, input.z);
    applyWalk(body, input, jump, grounded, dt, swimming, input.running);
    if (haul) {
      body.vy = Math.max(
        body.vy,
        Math.sqrt(2 * PHYS.gravity * Math.max(0.005, BASIN.rim + HAUL_CLEARANCE - (body.py - half))) * HAUL_BOOST,
      );
      body.squashV += 0.6;
      body.climbCooldown = HOP_SECONDS * 2;
    } else if (rise !== null) {
      body.vy = Math.max(body.vy, Math.sqrt(2 * PHYS.gravity * (rise + HOP_CLEARANCE)));
      body.squashV += 0.5;
      body.climbCooldown = HOP_SECONDS * 2;
    }
    // While a hop rises, the edge it clears must not swallow the stride that carries it over.
    if (body.climbCooldown > HOP_SECONDS && !grounded && (input.x || input.z)) {
      const length = Math.hypot(input.x, input.z),
        carry = EXPLORE_SPEED * HOP_CARRY;
      const along = (body.vx * input.x + body.vz * input.z) / length;
      if (along < carry) {
        body.vx += (input.x / length) * (carry - along);
        body.vz += (input.z / length) * (carry - along);
      }
    }
    return;
  }

  const into = Math.max(0, -away);
  const speed = EXPLORE_SPEED * 0.7 * (input.running ? EXPLORE_RUN : 1);
  // The same directional input is split between the wall's tangent and vertical axis.
  const tx = input.x - away * contact.nx,
    tz = input.z - away * contact.nz;
  // Room walls hold the mascot under their top edge: the room has no outside to fall into.
  const atLip = !contact.wall && body.py > contact.top + 0.002;
  const capped = contact.wall && body.py + half >= contact.top - 0.004;
  // Once the centre clears the lip, pull over it while continuing the ascent.
  const grip = atLip ? into * speed : Math.max(0, contact.distance - contact.extent * 0.85) * 12;
  body.vx = tx * speed - contact.nx * grip;
  body.vz = tz * speed - contact.nz * grip;
  body.vy = capped ? Math.min(0, into * speed) : into * speed;
  body.yaw = lerpAngle(body.yaw, faceYaw(-contact.nx, -contact.nz), 1 - Math.exp(-8 * dt));
  body.walking = !!(input.x || input.z);
  body.asleep = false;
  body.sleepTimer = 0;
}

export function releaseMascotControl(body: JellyBody): void {
  body.control = null;
  body.climbing = null;
  body.walking = false;
}
