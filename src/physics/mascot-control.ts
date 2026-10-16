import { applyWalk, EXPLORE_JUMP, EXPLORE_RUN, EXPLORE_SPEED, faceYaw, lerpAngle } from "../explore.ts";
import { bodyHalfHeight } from "../sdf/field.ts";
import { bodyFootprint, solidSide } from "./solid-contact.ts";
import type { SolidBody } from "./solids.ts";
import type { JellyBody } from "./world.ts";

export type MascotControl = { x: number; z: number; running: boolean; jump: boolean };
export type ClimbContact = { id: string; nx: number; nz: number };
const REACH = .006;
const DETACH_SECONDS = .3;

/** Runs on the physics clock, so grip and jump behave identically at every frame rate. */
export function stepMascotControl(body: JellyBody, solids: readonly SolidBody[], grounded: boolean, swimming: boolean, dt: number): void {
  body.climbCooldown = Math.max(0, body.climbCooldown - dt);
  const input = body.control;
  if (!input || !body.mascot || body.grabbing) { body.climbing = null; return; }
  const jump = input.jump;
  input.jump = false;
  if (input.x || input.z || jump) { body.asleep = false; body.sleepTimer = 0; }
  const sample = body.toSample(), half = bodyHalfHeight(sample);
  let contact: (ClimbContact & { top: number; distance: number; extent: number }) | null = null;
  if (!swimming && body.config.adhesion > .05 && body.climbCooldown === 0) {
    for (const solid of solids) {
      if (solid.kind === "ramp") continue;
      const top = solid.py + solid.hy;
      if (body.py - half >= top + .002 || body.py + half <= solid.py - solid.hy) continue;
      const side = solidSide(solid, body.px, body.pz);
      const extent = bodyFootprint(sample, side.nx, side.nz);
      if (side.distance > extent + REACH || side.distance < -REACH) continue;
      const held = body.climbing?.id === solid.id;
      const into = -(input.x * side.nx + input.z * side.nz);
      if (!held && (into < .4 || body.py > top)) continue;
      if (!contact || held || side.distance < contact.distance) {
        contact = { id: solid.id, ...side, extent, top };
        if (held) break;
      }
    }
  }
  const away = contact ? input.x * contact.nx + input.z * contact.nz : 0;
  if (contact && (jump || away > .35)) {
    body.climbing = null;
    body.climbCooldown = DETACH_SECONDS;
    applyWalk(body, input, false, grounded, dt, swimming, input.running);
    const push = jump ? EXPLORE_SPEED * 1.5 : EXPLORE_SPEED;
    body.vx = contact.nx * push; body.vz = contact.nz * push;
    if (jump) { body.vy = EXPLORE_JUMP; body.squashV += .8; }
    return;
  }
  body.climbing = contact ? { id: contact.id, nx: contact.nx, nz: contact.nz } : null;
  if (!contact) { applyWalk(body, input, jump, grounded, dt, swimming, input.running); return; }

  const into = Math.max(0, -away);
  const speed = EXPLORE_SPEED * .7 * (input.running ? EXPLORE_RUN : 1);
  // The same directional input is split between the wall's tangent and vertical axis.
  const tx = input.x - away * contact.nx, tz = input.z - away * contact.nz;
  const atLip = body.py > contact.top + .002;
  // Once the centre clears the lip, pull over it while continuing the ascent.
  const grip = atLip ? into * speed : Math.max(0, contact.distance - contact.extent * .85) * 12;
  body.vx = tx * speed - contact.nx * grip;
  body.vz = tz * speed - contact.nz * grip;
  body.vy = into * speed;
  body.yaw = lerpAngle(body.yaw, faceYaw(-contact.nx, -contact.nz), 1 - Math.exp(-8 * dt));
  body.walking = !!(input.x || input.z);
  body.asleep = false; body.sleepTimer = 0;
}

export function releaseMascotControl(body: JellyBody): void {
  body.control = null; body.climbing = null; body.walking = false;
}
