import { BLOB_RADIUS, LETTER, PHYS, SMOOTH } from "../constants.ts";
import type { FlavorName } from "../flavors.ts";
import { DEFAULT_FLAVOR } from "../flavors.ts";
import { glyphAdvance } from "../sdf/glyphs.ts";
import {
  bodyHalfHeight,
  type BodySample,
  type Tether,
} from "../sdf/field.ts";
import {
  pairDistance,
  shouldBreak,
  shouldMerge,
  taffyRadius,
  type Link,
} from "../sdf/topology.ts";
import { clamp, mix } from "../sdf/ops.ts";

let nextId = 1;

export class JellyBody {
  readonly id: number;
  char: string;
  flavor: FlavorName;
  px: number;
  py: number;
  pz: number;
  vx = 0;
  vy = 0;
  vz = 0;
  squash = 1;
  squashV = 0;
  scale: number;
  scaleV = 0;
  slurp = 0;
  slurping = false;
  grabbing = false;
  grabLocalX = 0;
  grabLocalY = 0;
  grabLocalZ = 0;
  grabDispX = 0;
  grabDispY = 0;
  grabDispZ = 0;
  fusion = 0;
  radius: number;
  sleepTimer = 0;
  asleep = false;
  mass: number;

  constructor(char: string, flavor: FlavorName, x: number, y: number, z: number, reduced: boolean) {
    this.id = nextId++;
    this.char = char;
    this.flavor = flavor;
    this.px = x;
    this.py = y;
    this.pz = z;
    this.scale = reduced ? 1 : 0.22;
    this.radius = char === "blob" ? BLOB_RADIUS * 1.15 : LETTER.height * Math.max(0.34, glyphAdvance(char) * 0.52);
    const volume = (4 / 3) * Math.PI * this.radius ** 3;
    this.mass = Math.max(0.012, volume * PHYS.density);
  }

  toSample(): BodySample {
    return {
      id: this.id,
      char: this.char,
      flavor: this.flavor,
      px: this.px,
      py: this.py,
      pz: this.pz,
      squash: this.squash,
      scale: this.scale,
      slurp: this.slurp,
      grabbing: this.grabbing,
      grabLocalX: this.grabLocalX,
      grabLocalY: this.grabLocalY,
      grabLocalZ: this.grabLocalZ,
      grabDispX: this.grabDispX,
      grabDispY: this.grabDispY,
      grabDispZ: this.grabDispZ,
      fusion: this.fusion,
      radius: this.radius * this.scale * (1 - this.slurp * 0.7),
    };
  }
}

export type GrabState = {
  bodyId: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  velX: number;
  velY: number;
  velZ: number;
};

export class JellyWorld {
  bodies: JellyBody[] = [];
  links: Link[] = [];
  cursorX = 0.08;
  private time = 0;
  private lastSpawnAt = 0;
  private lastSpawnChar = "";

  samples(): BodySample[] {
    return this.bodies.map((b) => b.toSample());
  }

  tethers(): Tether[] {
    return this.tethersFrom(this.samples());
  }

  centroid(): { x: number; y: number; z: number } {
    let x = 0;
    let y = 0;
    let z = 0;
    let n = 0;
    for (const body of this.bodies) {
      if (body.slurp > 0.7) {
        continue;
      }
      x += body.px;
      y += body.py;
      z += body.pz;
      n += 1;
    }
    if (n === 0) {
      return { x: 0, y: 0.03, z: 0 };
    }
    return { x: x / n, y: y / n, z: z / n };
  }

  spawn(char: string, flavor: FlavorName, reduced: boolean): JellyBody | undefined {
    if (char === " ") {
      this.cursorX += LETTER.height * 0.42;
      return undefined;
    }
    const now = performance.now();
    if (char === this.lastSpawnChar && now - this.lastSpawnAt < 90) {
      return undefined;
    }
    this.lastSpawnChar = char;
    this.lastSpawnAt = now;
    const width = char === "blob" ? BLOB_RADIUS * 2 : glyphAdvance(char) * LETTER.height;
    const x = this.cursorX + width * 0.5;
    const body = new JellyBody(char, flavor, x, LETTER.spawnY, 0, reduced);
    if (reduced) {
      body.py = bodyHalfHeight(body.toSample()) + 0.002;
    }
    this.bodies.push(body);
    this.cursorX += width + LETTER.cursorGap;
    this.wake(body);
    return body;
  }

  spawnBlob(flavor: FlavorName = DEFAULT_FLAVOR, reduced = false): JellyBody {
    const body = new JellyBody("blob", flavor, -0.046, reduced ? BLOB_RADIUS : LETTER.spawnY, 0, reduced);
    this.bodies.push(body);
    this.cursorX = body.px + body.radius + LETTER.cursorGap + LETTER.height * 0.28;
    return body;
  }

  slurpLast(): void {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const body = this.bodies[i]!;
      if (body.char === "blob" || body.slurping || body.slurp >= 0.98) {
        continue;
      }
      body.slurping = true;
      body.asleep = false;
      body.vy += 0.08;
      this.dropLinks(body.id);
      return;
    }
  }

  reset(reduced: boolean): void {
    this.bodies = [];
    this.links = [];
    this.cursorX = 0.08;
    this.time = 0;
    nextId = 1;
    this.spawnBlob(DEFAULT_FLAVOR, reduced);
  }

  beginGrab(bodyId: number, hitX: number, hitY: number, hitZ: number): void {
    const body = this.bodies.find((b) => b.id === bodyId);
    if (!body) {
      return;
    }
    this.wake(body);
    body.grabbing = true;
    const sy = Math.max(0.42, body.squash);
    const sxz = Math.sqrt(sy);
    body.grabLocalX = (hitX - body.px) * sxz;
    body.grabLocalY = (hitY - body.py) / sy;
    body.grabLocalZ = (hitZ - body.pz) * sxz;
    body.grabDispX = 0;
    body.grabDispY = 0;
    body.grabDispZ = 0;
  }

  endGrab(grab: GrabState | null): void {
    if (!grab) {
      return;
    }
    const body = this.bodies.find((b) => b.id === grab.bodyId);
    if (!body) {
      return;
    }
    body.grabbing = false;
    body.vx = grab.velX;
    body.vy = grab.velY;
    body.vz = grab.velZ;
    body.grabDispX = 0;
    body.grabDispY = 0;
    body.grabDispZ = 0;
    this.wake(body);
  }

  recolorGrabbed(flavor: FlavorName, grab: GrabState | null): void {
    if (!grab) {
      return;
    }
    const body = this.bodies.find((b) => b.id === grab.bodyId);
    if (body) {
      body.flavor = flavor;
    }
  }

  step(grab: GrabState | null, reduced: boolean): void {
    const dt = PHYS.step;
    this.time += dt;
    const samples = this.samples();

    this.updateLinks(samples, reduced);
    this.applyLinkSprings(dt);
    this.updateFusion();

    for (const body of this.bodies) {
      if (body.slurping) {
        body.slurp = Math.min(1, body.slurp + dt / (reduced ? 0.12 : 0.28));
        body.scale = mix(body.scale, 0.08, reduced ? 0.4 : 0.12);
        continue;
      }
      if (body.asleep && !(grab && grab.bodyId === body.id)) {
        this.idleSquash(body, reduced);
        continue;
      }

      if (grab && grab.bodyId === body.id) {
        this.integrateGrab(body, grab, dt);
      } else {
        body.vy -= PHYS.gravity * dt;
        const damp = Math.exp(-PHYS.airDamping * dt);
        body.vx *= damp;
        body.vy *= damp;
        body.vz *= damp;
        body.px += body.vx * dt;
        body.py += body.vy * dt;
        body.pz += body.vz * dt;
      }

      this.floorContact(body, dt);
      this.integrateSquash(body, dt, reduced);
      this.integrateScale(body, dt, reduced);
      this.sleepCheck(body, grab);
    }

    this.bodies = this.bodies.filter((b) => b.slurp < 0.98);
    const live = new Set(this.bodies.map((b) => b.id));
    this.links = this.links.filter((l) => live.has(l.a) && live.has(l.b));
  }

  private integrateGrab(body: JellyBody, grab: GrabState, dt: number): void {
    const sy = Math.max(0.42, body.squash);
    const sxz = Math.sqrt(sy);
    const desiredX = grab.targetX - body.grabLocalX / sxz;
    const desiredY = Math.max(bodyHalfHeight(body.toSample()), grab.targetY - body.grabLocalY * sy);
    const desiredZ = grab.targetZ - body.grabLocalZ / sxz;
    const dx = desiredX - body.px;
    const dy = desiredY - body.py;
    const dz = desiredZ - body.pz;
    const dist = Math.hypot(dx, dy, dz);
    const maxLeap = Math.max(0.06, (PHYS.maxGrabForce / body.mass) * dt);
    const leap = dist > maxLeap && dist > 1e-8 ? maxLeap / dist : 1;
    body.px += dx * leap;
    body.py += dy * leap;
    body.pz += dz * leap;
    body.vx = grab.velX;
    body.vy = grab.velY;
    body.vz = grab.velZ;
    const stretch = 1 - leap * 0.84;
    body.grabDispX = dx * stretch + grab.velX * dt * 1.6;
    body.grabDispY = dy * stretch + grab.velY * dt * 1.6;
    body.grabDispZ = dz * stretch + grab.velZ * dt * 1.6;
    body.asleep = false;
  }

  private floorContact(body: JellyBody, dt: number): void {
    const half = bodyHalfHeight(body.toSample());
    const bottom = body.py - half;
    if (bottom < PHYS.floor) {
      body.py = PHYS.floor + half;
      if (body.vy < 0) {
        body.squashV += -body.vy * 4.2;
        body.vy *= -PHYS.restitution;
        const grip = Math.exp(-PHYS.friction * 18 * dt);
        body.vx *= grip;
        body.vz *= grip;
      }
    }
  }

  private integrateSquash(body: JellyBody, dt: number, reduced: boolean): void {
    if (reduced) {
      body.squash = mix(body.squash, 1, 0.4);
      body.squashV = 0;
      return;
    }
    const target = 1;
    body.squashV += (target - body.squash) * 140 * dt;
    body.squashV *= Math.exp(-7.2 * dt);
    body.squash += body.squashV * dt;
    body.squash = clamp(body.squash, 0.52, 1.55);
  }

  private idleSquash(body: JellyBody, reduced: boolean): void {
    if (reduced) {
      body.squash = 1;
      return;
    }
    body.squash = 1 + 0.016 * Math.sin(this.time * 2.3 + body.id * 0.7);
  }

  private integrateScale(body: JellyBody, dt: number, reduced: boolean): void {
    if (reduced) {
      body.scale = mix(body.scale, 1, 0.5);
      body.scaleV = 0;
      return;
    }
    body.scaleV += (1 - body.scale) * 210 * dt;
    body.scaleV *= Math.exp(-9 * dt);
    body.scale += body.scaleV * dt;
  }

  private sleepCheck(body: JellyBody, grab: GrabState | null): void {
    if (grab && grab.bodyId === body.id) {
      body.sleepTimer = 0;
      body.asleep = false;
      return;
    }
    const speed = Math.hypot(body.vx, body.vy, body.vz);
    const grounded = body.py - bodyHalfHeight(body.toSample()) <= PHYS.floor + 0.003;
    if (grounded && speed < PHYS.sleepSpeed && Math.abs(body.squashV) < 0.4) {
      body.sleepTimer += PHYS.step;
      if (body.sleepTimer > PHYS.sleepTime) {
        body.asleep = true;
        body.vx = 0;
        body.vy = 0;
        body.vz = 0;
      }
    } else {
      body.sleepTimer = 0;
      body.asleep = false;
    }
  }

  private wake(body: JellyBody): void {
    body.asleep = false;
    body.sleepTimer = 0;
  }

  private updateLinks(samples: BodySample[], reduced: boolean): void {
    const byId = new Map(this.bodies.map((b) => [b.id, b]));
    const sampleOf = (id: number) => samples.find((s) => s.id === id);

    for (let i = 0; i < samples.length; i++) {
      for (let j = i + 1; j < samples.length; j++) {
        const a = samples[i]!;
        const b = samples[j]!;
        if (a.slurp > 0.5 || b.slurp > 0.5) {
          continue;
        }
        const linked = this.links.some(
          (l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id),
        );
        if (!linked && shouldMerge(a, b)) {
          this.links.push({
            a: a.id,
            b: b.id,
            rest: pairDistance(a, b) * 0.9,
            neckSteps: 0,
          });
          byId.get(a.id)!.squashV += reduced ? 0.2 : 0.9;
          byId.get(b.id)!.squashV += reduced ? 0.2 : 0.9;
          this.wake(byId.get(a.id)!);
          this.wake(byId.get(b.id)!);
        }
      }
    }

    const tethers = this.tethersFrom(samples);
    const keep: Link[] = [];
    for (const link of this.links) {
      const a = sampleOf(link.a);
      const b = sampleOf(link.b);
      const bodyA = byId.get(link.a);
      const bodyB = byId.get(link.b);
      if (!a || !b || !bodyA || !bodyB) {
        continue;
      }
      if (shouldBreak(a, b, samples, tethers)) {
        link.neckSteps += 1;
        const hold = reduced ? 3 : SMOOTH.neckHoldSteps;
        if (link.neckSteps >= hold) {
          const dist = pairDistance(a, b) || 1;
          const ix = ((b.px - a.px) / dist) * 0.22;
          const iy = ((b.py - a.py) / dist) * 0.08;
          const iz = ((b.pz - a.pz) / dist) * 0.22;
          bodyA.vx -= ix;
          bodyA.vy -= iy;
          bodyA.vz -= iz;
          bodyB.vx += ix;
          bodyB.vy += iy;
          bodyB.vz += iz;
          bodyA.squashV += reduced ? 0.15 : 1.35;
          bodyB.squashV += reduced ? 0.15 : 1.35;
          this.wake(bodyA);
          this.wake(bodyB);
          continue;
        }
      } else {
        link.neckSteps = 0;
      }
      keep.push(link);
    }
    this.links = keep;
  }

  private applyLinkSprings(dt: number): void {
    const byId = new Map(this.bodies.map((b) => [b.id, b]));
    for (const link of this.links) {
      const a = byId.get(link.a);
      const b = byId.get(link.b);
      if (!a || !b) {
        continue;
      }
      const dx = b.px - a.px;
      const dy = b.py - a.py;
      const dz = b.pz - a.pz;
      const dist = Math.hypot(dx, dy, dz) || 1e-8;
      const stretch = dist - link.rest;
      const k = 8.5;
      const impulse = (stretch * k * dt) / (a.mass + b.mass);
      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;
      a.vx += nx * impulse * b.mass;
      a.vy += ny * impulse * b.mass;
      a.vz += nz * impulse * b.mass;
      b.vx -= nx * impulse * a.mass;
      b.vy -= ny * impulse * a.mass;
      b.vz -= nz * impulse * a.mass;
    }
  }

  private updateFusion(): void {
    for (const body of this.bodies) {
      body.fusion = 0;
    }
    const samples = this.samples();
    const byId = new Map(this.bodies.map((b) => [b.id, b]));
    for (let i = 0; i < samples.length; i++) {
      for (let j = i + 1; j < samples.length; j++) {
        const a = samples[i]!;
        const b = samples[j]!;
        const dist = pairDistance(a, b);
        const reach = a.radius + b.radius;
        const linked = this.links.some(
          (l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id),
        );
        const pull = clamp(dist / Math.max(1e-6, reach * SMOOTH.breakDistance), 0, 1);
        const local = linked ? mix(1, 0.32, pull) : 1 - pull;
        const bodyA = byId.get(a.id)!;
        const bodyB = byId.get(b.id)!;
        bodyA.fusion = Math.max(bodyA.fusion, local);
        bodyB.fusion = Math.max(bodyB.fusion, local);
      }
    }
  }

  private tethersFrom(samples: readonly BodySample[]): Tether[] {
    const byId = new Map(samples.map((s) => [s.id, s]));
    const out: Tether[] = [];
    for (const link of this.links) {
      const a = byId.get(link.a);
      const b = byId.get(link.b);
      if (!a || !b || a.slurp > 0.5 || b.slurp > 0.5) {
        continue;
      }
      out.push({
        a: a.id,
        b: b.id,
        ax: a.px,
        ay: a.py,
        az: a.pz,
        bx: b.px,
        by: b.py,
        bz: b.pz,
        radius: taffyRadius(a, b, link.rest),
        flavorA: a.flavor,
        flavorB: b.flavor,
      });
    }
    return out;
  }

  private dropLinks(id: number): void {
    this.links = this.links.filter((l) => l.a !== id && l.b !== id);
  }
}
