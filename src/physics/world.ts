import { BLOB_RADIUS, LETTER, PHYS, SMOOTH } from "../constants.ts";
import type { FlavorName } from "../flavors.ts";
import { DEFAULT_FLAVOR } from "../flavors.ts";
import { glyphAdvance, normalizeChar } from "../sdf/glyphs.ts";
import { bodyHalfHeight, glyphVerticalBounds, type BodySample, type Tether } from "../sdf/field.ts";
import {
  pairDistance,
  shouldBreak,
  physicalNeckRadius,
  localAnchor,
  worldAnchor,
  surfaceContact,
  canFuseIdentities,
  perchedAbove,
  type SurfaceContact,
  type Link,
} from "../sdf/topology.ts";
import { clamp, mix } from "../sdf/ops.ts";
import { createCage, stepCage, settleCage, cageEnergy, type CageState } from "./cage.ts";
import { resolveSolid, heightOnSolid, type SolidBody } from "./solids.ts";
import {
  BASIN,
  applyBuoyancy,
  basinFloor,
  basinFootprint,
  inBasin,
  overCoping,
  resolveBasin,
  submergedFraction,
} from "./water.ts";
import { WaveMachine, type WaveMachineSnapshot, type WaveMode } from "./wave-machine.ts";
import { WaterField, type WaterFieldSnapshot } from "./water-field.ts";
import { yawWorldXZ, unyawWorldXZ } from "../sdf/mascot-profile.ts";
import { mascotShapeBounds, type MascotShape } from "../sdf/mascot-shapes.ts";
import type { SurfaceTouch } from "../gel-touch.ts";
import { bodyFootprint, updateSolidContacts, type SolidDent } from "./solid-contact.ts";
import { stepMascotControl, type MascotControl, type ClimbContact } from "./mascot-control.ts";
import { FreeBubblePool, type FreeBubbleSnapshot } from "./free-bubbles.ts";

export type WorldConfig = {
  fusionMode: "off" | "contact" | "slow";
  softness: number;
  adhesion: number;
  melt: number;
  preserveLetters: number;
  size: number;
  spacing: number;
  thickness: number;
  roundness: number;
};
export const DEFAULT_WORLD_CONFIG: Readonly<WorldConfig> = Object.freeze({
  fusionMode: "contact",
  softness: 0.45,
  adhesion: 0.55,
  melt: 0.25,
  preserveLetters: 0.85,
  size: 1,
  spacing: LETTER.cursorGap,
  thickness: 1,
  roundness: 1,
});
export type BodyEventKind =
  | "grab"
  | "release"
  | "impact"
  | "settled"
  | "crouch"
  | "launch"
  | "gulp"
  | "swallow"
  | "waveLift"
  | "waveHit"
  | "waterEnter"
  | "graft"
  | "tear";
/** A letter stuck this long to a mascot, without strain, becomes part of it. */
export const GRAFT_SECONDS = 1.5;
/** Pulling a grafted letter this far from its seat tears it off. */
export const GRAFT_TEAR = 0.035;
/** Shallow water one wades in: a river reach carrying its current (m/s along x and z), or a still round pool. */
export type WaterRegion =
  | { kind: "reach"; x0: number; x1: number; z0: number; z1: number; level: number; fx: number; fz: number }
  | { kind: "pool"; x: number; z: number; radius: number; level: number };
const RIVER_DRAG = 1.6;
const NO_SOLIDS: readonly SolidBody[] = [];
/** A part grafted within this angle of the face slides to the nearest side, never covering it. */
export const FACE_CLEAR = (55 * Math.PI) / 180;
const SIDE_SEAT = (72 * Math.PI) / 180,
  SEAT_RATE = 8;

/** Seat a graft beside the face: keep its distance and height, turn it around the body if it sits in front. */
export function seatBesideFace(
  lx: number,
  lz: number,
  yaw: number,
  faceForward = false,
): { sx: number; sz: number; syaw: number } {
  const angle = Math.atan2(lx, lz),
    radius = Math.hypot(lx, lz);
  // A second mascot is a second head: beside the first, both faces looking the same way.
  const forward = (value: number) => (faceForward ? 0 : value);
  if (radius < 1e-6) return { sx: lx, sz: lz, syaw: forward(yaw) };
  if (Math.abs(angle) >= FACE_CLEAR && !(faceForward && Math.abs(angle) > Math.PI / 2))
    return { sx: lx, sz: lz, syaw: forward(yaw) };
  const side = (angle < 0 ? -1 : 1) * (faceForward ? Math.PI / 2 : SIDE_SEAT);
  return { sx: Math.sin(side) * radius, sz: Math.cos(side) * radius, syaw: forward(yaw + side - angle) };
}
/** `speed` is the closing speed of an impact, in m/s. `letter` is the body a mascot gulps or swallowed. */
export type BodyEvent = { type: BodyEventKind; id: number; speed?: number; intensity?: number; letter?: number };
export type BodySnapshot = Omit<JellyBody, "makeCage" | "toSample">;
export type WorldSnapshot = {
  version: 1;
  bodies: BodySnapshot[];
  links: Link[];
  cursorX: number;
  time: number;
  nextId: number;
  config: WorldConfig;
  cooldowns: [string, number][];
  contactAges: [string, number][];
  topologyTime: number;
  basin?: boolean;
  water?: WaterFieldSnapshot;
  waterTracks?: [number, WaterTrack][];
  waveMachine?: WaveMachineSnapshot;
  freeBubbles?: FreeBubbleSnapshot;
};

let nextId = 1;
/** Crouch before Faire rebondir, about the time a squash reaches its trough. */
export const BOUNCE_WINDUP = 0.13;
const BOUNCE_CROUCH = 0.84;
/** A letter dropped on a mascot's top is drawn in over this long. */
export const SWALLOW_SECONDS = 0.45;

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
  /** A walking resident yields: in a contact with a body that does not yield, only the resident moves. */
  yielding = false;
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
  cage: CageState;
  mascot = false;
  mascotShape: MascotShape = "drop";
  impactAge = 1;
  /** Seconds left in a bounce crouch; the impulse leaves when it reaches zero. */
  windup = 0;
  windupStrength = 0;
  /** Mascot id swallowing this letter, and its 0–1 progress. */
  swallowedBy = 0;
  swallow = 0;
  /** Mascot only: 1 when a gulp starts, decays as it swallows. */
  gulp = 0;
  yaw = 0;
  walking = false;
  control: MascotControl | null = null;
  climbing: ClimbContact | null = null;
  climbCooldown = 0;
  dents: SolidDent[] = [];
  config: WorldConfig = { ...DEFAULT_WORLD_CONFIG };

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
    this.cage = this.makeCage();
  }

  makeCage(): CageState {
    const size = this.config.size;
    if (this.char === "blob" && this.mascot) {
      const bounds = mascotShapeBounds(this.mascotShape);
      const half = bounds.max.map((value, i) => Math.max(value, -bounds.min[i]!) * LETTER.height * size);
      this.radius = Math.max(...half) * 1.15;
      return createCage(half[0]!, half[1]!, half[2]!);
    }
    return this.char === "blob"
      ? createCage(BLOB_RADIUS * size, BLOB_RADIUS * size, BLOB_RADIUS * size)
      : createCage(
          LETTER.height * glyphAdvance(this.char) * 0.58 * size,
          LETTER.height * Math.max(0.58, ...glyphVerticalBounds(this.char).map(Math.abs)) * size +
            LETTER.round * this.config.roundness * size,
          LETTER.thick * 0.6 * this.config.thickness * size,
        );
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
      radius: this.radius * this.config.size * this.scale * (1 - this.slurp * 0.7),
      cage: this.cage,
      geometry: { size: this.config.size, thickness: this.config.thickness, roundness: this.config.roundness },
      shapeBlend:
        this.config.fusionMode === "off"
          ? 0
          : 0.0005 + this.fusion * this.config.melt * (1 - this.config.preserveLetters) * 0.035,
      mascot: this.mascot || undefined,
      mascotShape: this.mascot ? this.mascotShape : undefined,
      vx: this.vx,
      vy: this.vy,
      vz: this.vz,
      impactAge: this.impactAge,
      windup: this.windup > 0 ? this.windup : undefined,
      gulp: this.gulp > 0 ? this.gulp : undefined,
      yaw: this.mascot ? this.yaw : undefined,
      walking: this.mascot && this.walking ? true : undefined,
      dents: this.dents.length ? this.dents : undefined,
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

type WaterTrack = {
  x: number;
  z: number;
  fraction: number;
  crestAt: number;
  entryAt: number;
  beat?: number;
  bubbleAt?: number;
};
/** A calm floating mascot paddles: one small ring per breath. */
export const PADDLE = { period: 1.7, amount: 0.02 } as const;

export class JellyWorld {
  bodies: JellyBody[] = [];
  links: Link[] = [];
  cursorX = 0.08;
  private time = 0;
  config: WorldConfig = { ...DEFAULT_WORLD_CONFIG };
  private cooldowns = new Map<string, number>();
  private contactAges = new Map<string, number>();
  private topologyTime = 0;
  private contactCache = new Map<string, { signature: string; contact: SurfaceContact }>();
  solids: SolidBody[] = [];
  /** Solids bucketed on a 25 cm grid, padded by a hop's reach, rebuilt whenever `solids` is replaced. */
  private solidCells: { source: SolidBody[]; count: number; cells: Map<string, SolidBody[]> } | null = null;
  /** Solids that can touch, support or be climbed by a body at (x, z) this step, in their original order. */
  solidsNear(x: number, z: number): readonly SolidBody[] {
    const size = 0.25,
      pad = 0.2;
    if (this.solidCells?.source !== this.solids || this.solidCells.count !== this.solids.length) {
      const cells = new Map<string, SolidBody[]>();
      for (const solid of this.solids) {
        for (
          let i = Math.floor((solid.px - solid.hx - pad) / size);
          i <= Math.floor((solid.px + solid.hx + pad) / size);
          i++
        )
          for (
            let j = Math.floor((solid.pz - solid.hz - pad) / size);
            j <= Math.floor((solid.pz + solid.hz + pad) / size);
            j++
          ) {
            const key = `${i},${j}`,
              list = cells.get(key);
            if (list) list.push(solid);
            else cells.set(key, [solid]);
          }
      }
      this.solidCells = { source: this.solids, count: this.solids.length, cells };
    }
    return this.solidCells.cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? NO_SOLIDS;
  }
  basin = false;
  water: WaterField | null = null;
  waveMachine = new WaveMachine();
  readonly freeBubbles = new FreeBubblePool();
  private waterTracks = new Map<number, WaterTrack>();
  lastEvent: BodyEvent | null = null;
  onBodyEvent: ((event: BodyEvent) => void) | null = null;

  /** Shallow waters: bodies wade in them, slowed down, and carried by a reach's current. */
  waters: WaterRegion[] = [];
  setWaters(waters: readonly WaterRegion[]): void {
    if (JSON.stringify(this.waters) === JSON.stringify(waters)) return;
    this.waters = waters.map((water) => ({ ...water }));
    for (const body of this.bodies) this.wake(body);
  }
  private waterAt(x: number, z: number): WaterRegion | null {
    return (
      this.waters.find((water) =>
        water.kind === "reach"
          ? x >= water.x0 && x <= water.x1 && z >= water.z0 && z <= water.z1
          : Math.hypot(x - water.x, z - water.z) <= water.radius,
      ) ?? null
    );
  }
  /** 0 to 1: how deep in the water the body stands. */
  wading(body: JellyBody): number {
    const water = this.waters.length ? this.waterAt(body.px, body.pz) : null;
    if (!water) return 0;
    const half = bodyHalfHeight(body.toSample());
    return clamp((water.level - (body.py - half)) / (2 * half), 0, 1);
  }
  private wade(body: JellyBody, dt: number): void {
    const depth = this.wading(body);
    if (!depth) return;
    // Water drags the stride, and a current carries the body along whatever its feet do:
    // floor grip or an idle mascot's brake would otherwise cancel a velocity-only push.
    const drag = Math.exp(-RIVER_DRAG * depth * dt);
    body.vx *= drag;
    body.vz *= drag;
    const water = this.waterAt(body.px, body.pz);
    if (water?.kind === "reach") {
      body.px += water.fx * depth * dt;
      body.pz += water.fz * depth * dt;
    }
  }

  setBasin(active: boolean): void {
    if (this.basin === active) return;
    this.basin = active;
    this.water = active ? new WaterField() : null;
    this.waterTracks.clear();
    this.waveMachine = new WaveMachine();
    this.freeBubbles.reset();
    for (const body of this.bodies) this.wake(body);
  }

  setWaveMachine(mode: WaveMode, reduced = false): void {
    if (!this.basin) throw new Error("La machine nécessite le bassin.");
    this.waveMachine.setMode(mode, this.time, reduced);
  }

  setWaterQuality(quality: string): void {
    const nx = quality === "eco" ? 64 : 96;
    if (nx === 64) this.freeBubbles.clear();
    if (!this.water || this.water.nx === nx) return;
    const old = this.water,
      next = new WaterField(quality === "eco" ? "eco" : "high");
    for (const i of next.active) {
      const sample = old.sample((i % next.nx) * next.sx - BASIN.rx, Math.floor(i / next.nx) * next.sz - BASIN.rz);
      next.heights[i] = sample.height - BASIN.level;
      next.velocities[i] = sample.vy;
    }
    next.ticks = old.ticks;
    this.water = next;
  }

  private coupleWater(reduced: boolean): void {
    const water = this.water;
    if (!water) return;
    const live = new Set<number>();
    for (const body of this.bodies) {
      if (body.slurp > 0.8) continue;
      live.add(body.id);
      // Measure displacement against the mean waterline: a rising wave must not
      // inject itself back as displaced body volume (positive feedback).
      const fraction = inBasin(body.px, body.pz) ? submergedFraction(body.toSample()) : 0;
      const old = this.waterTracks.get(body.id);
      if (old && fraction > 0.01) {
        const travel = Math.min(0.025, Math.hypot(body.px - old.x, body.pz - old.z));
        const volume = Math.max(-0.15, Math.min(0.15, fraction - old.fraction));
        const amount = (volume * 0.025 + travel * 60 * fraction) * (reduced ? 0.35 : 1);
        if (Math.abs(amount) > 1e-8)
          water.addImpulse(old.x, old.z, Math.min(0.05, Math.max(0.025, body.radius * 1.2)), amount);
      }
      let crestAt = old?.crestAt ?? -10,
        entryAt = old?.entryAt ?? -10;
      if (fraction > 0.01 && old && old.fraction <= 0.01 && this.time - entryAt > 0.6) {
        entryAt = this.time;
        this.emit({ type: "waterEnter", id: body.id, intensity: Math.min(1, Math.abs(body.vy) / 0.4) });
      }
      const sample = water.sample(body.px, body.pz);
      let bubbleAt = old?.bubbleAt ?? -10;
      const fastEntry = old && old.fraction <= 0.01 && fraction > 0.01 && Math.abs(body.vy) > 0.2;
      const dive = old && old.fraction < 0.55 && fraction >= 0.55;
      if (body.mascot && !reduced && water.nx !== 64 && (fastEntry || dive) && this.time - bubbleAt > 0.8) {
        bubbleAt = this.time;
        this.freeBubbles.emit(
          {
            x: body.px,
            y: body.py,
            z: body.pz,
            radius: bodyFootprint(body.toSample(), Math.sin(body.yaw), Math.cos(body.yaw)),
            yaw: body.yaw,
            id: body.id,
          },
          sample.height,
          Math.abs(body.vy) / 0.4,
        );
      }
      if (
        fraction > 0.03 &&
        !body.grabbing &&
        sample.height > BASIN.level + 0.00015 &&
        sample.vy > 0.0008 &&
        this.time - crestAt > 0.8
      ) {
        crestAt = this.time;
        const intensity = Math.min(1, sample.vy / 0.04);
        this.emit({
          type: sample.vy > 0.018 && !reduced ? "waveHit" : "waveLift",
          id: body.id,
          intensity,
          speed: sample.vy * 12,
        });
      }
      // Paddling: a calm floating mascot stirs the water once per breath, on the
      // physics clock, so clips and undo replay the same rings.
      let beat = old?.beat ?? -1;
      if (body.mascot && fraction > 0.03 && !body.grabbing && !reduced && Math.hypot(body.vx, body.vz) < 0.02) {
        const now = Math.floor((this.time + ((body.id * 0.37) % PADDLE.period)) / PADDLE.period);
        if (beat >= 0 && now !== beat)
          water.addImpulse(body.px, body.pz, Math.min(0.05, Math.max(0.025, body.radius * 1.3)), PADDLE.amount);
        beat = now;
      } else beat = -1;
      this.waterTracks.set(body.id, { x: body.px, z: body.pz, fraction, crestAt, entryAt, beat, bubbleAt });
    }
    for (const id of this.waterTracks.keys()) if (!live.has(id)) this.waterTracks.delete(id);
  }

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
    if (char !== "blob") {
      const normalized = normalizeChar(char);
      if (!normalized) return undefined;
      char = normalized;
    }
    const width = (char === "blob" ? BLOB_RADIUS * 2 : glyphAdvance(char) * LETTER.height) * this.config.size;
    const x = this.cursorX + width * 0.5;
    const body = new JellyBody(char, flavor, x, LETTER.spawnY, 0, reduced);
    body.config = { ...this.config };
    body.cage = body.makeCage();
    if (reduced) {
      body.py = bodyHalfHeight(body.toSample()) + 0.002;
    }
    this.bodies.push(body);
    this.cursorX += width + this.config.spacing;
    this.wake(body);
    return body;
  }

  spawnBlob(flavor: FlavorName = DEFAULT_FLAVOR, reduced = false): JellyBody {
    const body = new JellyBody("blob", flavor, -0.046, reduced ? BLOB_RADIUS : LETTER.spawnY, 0, reduced);
    body.config = { ...this.config };
    body.cage = body.makeCage();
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
    this.water = this.basin ? new WaterField() : null;
    this.waterTracks.clear();
    this.waveMachine = new WaveMachine();
    this.freeBubbles.reset();
    this.topologyTime = 0;
    this.cooldowns.clear();
    this.contactAges.clear();
    this.contactCache.clear();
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
    const anchor = localAnchor(body.toSample(), [hitX, hitY, hitZ]);
    body.grabLocalX = anchor[0];
    body.grabLocalY = anchor[1];
    body.grabLocalZ = anchor[2];
    body.grabDispX = 0;
    body.grabDispY = 0;
    body.grabDispZ = 0;
    this.emit({ type: "grab", id: body.id });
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
    const cap = 0.52;
    body.vx = clamp(grab.velX, -cap, cap);
    body.vy = clamp(grab.velY, -0.2, cap);
    body.vz = clamp(grab.velZ, -cap, cap);
    body.grabDispX = 0;
    body.grabDispY = 0;
    body.grabDispZ = 0;
    if (body.vy > 0.08) body.squashV += 0.55 + Math.min(0.9, body.vy);
    this.wake(body);
    this.emit({ type: "release", id: body.id });
  }

  bounce(ids?: readonly number[], strength = 0.62): void {
    for (const body of this.bodies) {
      if (ids && !ids.includes(body.id)) continue;
      this.wake(body);
      if (body.windup > 0) continue;
      // A grounded mascot crouches first: anticipation reads as intent, not a kick.
      if (body.mascot && !body.grabbing && this.grounded(body)) {
        body.windup = BOUNCE_WINDUP;
        body.windupStrength = strength;
        body.squashV -= 1.2;
        this.emit({ type: "crouch", id: body.id });
        continue;
      }
      this.launch(body, strength);
    }
  }

  private launch(body: JellyBody, strength: number): void {
    body.vy = Math.max(body.vy, 0) + strength;
    body.squashV += 1.1;
    this.emit({ type: "launch", id: body.id });
  }

  /** Afloat in the basin: Explorer swims instead of walking. */
  swimming(body: JellyBody): boolean {
    return this.basin && inBasin(body.px, body.pz) && submergedFraction(body.toSample()) > 0.15;
  }

  grounded(body: JellyBody): boolean {
    const half = bodyHalfHeight(body.toSample());
    if (body.py - half <= (this.basin ? basinFloor(body.px, body.pz) : PHYS.floor) + 0.004) return true;
    if (
      this.basin &&
      Math.abs(body.py - half - BASIN.rim) < 0.006 &&
      overCoping(body.px, body.pz, basinFootprint(body.toSample()))
    )
      return true;
    for (const solid of this.solidsNear(body.px, body.pz)) {
      const top = heightOnSolid(solid, body.px, body.pz);
      if (top !== null && Math.abs(body.py - half - top) < 0.006) return true;
    }
    for (const other of this.bodies) {
      if (other.id === body.id || other.slurp > 0.5) continue;
      const otherHalf = bodyHalfHeight(other.toSample());
      const top = other.py + otherHalf;
      if (
        Math.hypot(body.px - other.px, body.pz - other.pz) < body.radius + other.radius &&
        body.py - half <= top + 0.006 &&
        body.py > other.py
      )
        return true;
    }
    return false;
  }

  private emit(event: BodyEvent): void {
    this.lastEvent = event;
    this.onBodyEvent?.(event);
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

  step(grab: GrabState | null, reduced: boolean, touch: SurfaceTouch | null = null): void {
    const dt = PHYS.step;
    this.time += dt;
    if (this.water) {
      this.coupleWater(reduced);
      this.freeBubbles.step(this.water, dt, !reduced && this.water.nx !== 64);
      if (!reduced) this.water.addImpulse(-0.23, -0.04, 0.045, Math.sin(this.time * 1.1) * 0.000003);
      this.waveMachine.step(this.water, this.time, reduced);
      this.water.step();
    }
    const samples = this.samples();

    this.topologyTime += dt;
    if (this.topologyTime >= 1 / 60 - 1e-9) {
      this.updateLinks(samples, reduced, this.topologyTime);
      this.topologyTime = 0;
    }
    this.applyLinkSprings(dt);
    this.updateFusion();
    const carried = new Set(this.links.filter((link) => link.graft).map((link) => link.graft!.guest));
    // Embodying either head of a two-mascot chimera walks the whole creature.
    for (const link of this.links) {
      const graft = link.graft;
      if (!graft) continue;
      const guest = this.bodies.find((body) => body.id === graft.guest),
        host = this.bodies.find((body) => body.id === graft.host);
      if (!guest?.mascot || !host) continue;
      if (guest.control) {
        host.control = guest.control;
        graft.relay = true;
      } else if (graft.relay) {
        host.control = null;
        host.climbing = null;
        host.walking = false;
        graft.relay = false;
      }
    }

    for (const body of this.bodies) {
      if (body.gulp > 0) body.gulp = Math.max(0, body.gulp - dt / (SWALLOW_SECONDS + 0.25));
      if (body.swallowedBy) {
        const mascot = this.bodies.find((other) => other.id === body.swallowedBy);
        if (!mascot) {
          body.swallowedBy = 0;
          body.swallow = 0;
          body.slurp = 0;
        } else {
          // Drawn toward the mouth then the centre, shrinking as it goes.
          body.swallow = reduced ? 1 : Math.min(1, body.swallow + dt / SWALLOW_SECONDS);
          const k = 1 - Math.exp(-14 * dt);
          body.px += (mascot.px - body.px) * k;
          body.py += (mascot.py - body.py) * k;
          body.pz += (mascot.pz - body.pz) * k;
          body.vx = body.vy = body.vz = 0;
          // Hidden at .99 but kept until the document removes the letter, so the
          // engine never loses a body the document still lists. One event only.
          if (body.slurp >= 0.99) continue;
          body.slurp = Math.min(0.97, body.swallow);
          if (body.swallow >= 1) {
            body.slurp = 0.99;
            this.emit({ type: "swallow", id: mascot.id, letter: body.id });
          }
          continue;
        }
      }
      if (body.slurping) {
        body.slurp = Math.min(1, body.slurp + dt / (reduced ? 0.12 : 0.28));
        body.scale = mix(body.scale, 0.08, reduced ? 0.4 : 0.12);
        continue;
      }
      // A grafted part moves with its mascot (below), unless a hand is pulling it off.
      if (carried.has(body.id) && !(grab && grab.bodyId === body.id)) {
        this.integrateSquash(body, dt, reduced);
        continue;
      }
      const poked = !!touch && touch.bodyId === body.id && !(grab && grab.bodyId === body.id);
      if (body.control)
        stepMascotControl(
          body,
          this.solidsNear(body.px, body.pz),
          this.grounded(body),
          this.swimming(body),
          dt,
          this.basin,
        );
      // A finger poke has to wake a sleeper, otherwise the cage never leans and never relaxes.
      // No poke keeps the previous sleep skip.
      if (body.asleep && !(grab && grab.bodyId === body.id)) {
        if (!poked && !body.dents.length && !(this.basin && inBasin(body.px, body.pz))) continue;
        body.asleep = false;
        body.sleepTimer = 0;
      }

      const previousBottom = body.py - bodyHalfHeight(body.toSample());
      const previousX = body.px,
        previousZ = body.pz;
      if (grab && grab.bodyId === body.id) {
        this.integrateGrab(body, grab, dt);
      } else {
        if (!body.climbing) body.vy -= PHYS.gravity * dt;
        if (this.basin) applyBuoyancy(body, dt, this.time, reduced, this.water);
        if (this.waters.length) this.wade(body, dt);
        const damp = Math.exp(-PHYS.airDamping * dt);
        body.vx *= damp;
        body.vy *= damp;
        body.vz *= damp;
        body.px += body.vx * dt;
        body.py += body.vy * dt;
        body.pz += body.vz * dt;
      }

      if (this.basin) resolveBasin(body, previousX, previousZ, previousBottom);
      this.floorContact(body, dt);
      const beforeVy = body.vy;
      for (const solid of this.solidsNear(body.px, body.pz)) {
        if (
          resolveSolid(body, bodyHalfHeight(body.toSample()), solid, previousBottom) &&
          beforeVy < -0.035 &&
          body.impactAge > 0.04
        ) {
          body.squashV += -beforeVy * 3.4;
          body.impactAge = 0;
          this.emit({ type: "impact", id: body.id, speed: -beforeVy });
        }
      }
      body.impactAge = Math.min(4, body.impactAge + dt);
      if (body.windup > 0) {
        body.windup = body.grabbing ? 0 : body.windup - dt;
        // Reduced motion skips the crouch; the bounce itself still happens.
        if (!body.grabbing && (body.windup <= 1e-9 || reduced)) {
          body.windup = 0;
          this.launch(body, body.windupStrength);
          body.squashV += 0.6;
        }
      }
      this.integrateSquash(body, dt, reduced);
      this.integrateScale(body, dt, reduced);
      stepCage(
        body.cage,
        dt,
        body.config,
        body.grabbing
          ? {
              point: [body.grabLocalX, body.grabLocalY, body.grabLocalZ],
              displacement: [body.grabDispX, body.grabDispY, body.grabDispZ],
            }
          : poked && touch
            ? { point: touch.point, displacement: touch.displacement }
            : undefined,
      );
      updateSolidContacts(body, this.solidsNear(body.px, body.pz), dt, reduced);
      this.sleepCheck(body, grab);
    }

    for (const link of [...this.links]) if (link.graft) this.carryGraft(link, grab, dt, reduced);
    this.bodies = this.bodies.filter((b) => b.slurp < 0.98 || b.swallowedBy);
    const live = new Set(this.bodies.map((b) => b.id));
    this.links = this.links.filter((l) => live.has(l.a) && live.has(l.b));
  }

  /** The guest sits where it was grafted, turned with the host; a hand pulling it far enough tears it off. */
  private carryGraft(link: Link, grab: GrabState | null, dt: number, reduced: boolean): void {
    const graft = link.graft!,
      host = this.bodies.find((body) => body.id === graft.host),
      guest = this.bodies.find((body) => body.id === graft.guest);
    if (!host || !guest) return;
    // Slide around the body towards the seat beside the face (instantly in reduced motion).
    if (graft.sx !== undefined && graft.sz !== undefined && graft.syaw !== undefined) {
      const k = reduced ? 1 : 1 - Math.exp(-SEAT_RATE * dt),
        radius = Math.hypot(graft.lx, graft.lz);
      const from = Math.atan2(graft.lx, graft.lz),
        to = Math.atan2(graft.sx, graft.sz);
      const angle = from + (to - from) * k;
      graft.lx = Math.sin(angle) * radius;
      graft.lz = Math.cos(angle) * radius;
      graft.yaw += (graft.syaw - graft.yaw) * k;
      if (Math.abs(to - angle) < 1e-4) {
        graft.lx = graft.sx;
        graft.lz = graft.sz;
        graft.yaw = graft.syaw;
        delete graft.sx;
        delete graft.sz;
        delete graft.syaw;
      }
    }
    const [ox, oz] = yawWorldXZ(graft.lx, graft.lz, host.yaw);
    const x = host.px + ox,
      y = host.py + graft.ly,
      z = host.pz + oz;
    if (grab && grab.bodyId === guest.id) {
      if (Math.hypot(guest.px - x, guest.py - y, guest.pz - z) <= GRAFT_TEAR) return;
      this.links = this.links.filter((other) => other !== link);
      this.cooldowns.set(this.pairKey(host.id, guest.id), 0.8);
      this.contactAges.delete(this.pairKey(host.id, guest.id));
      this.wake(host);
      this.emit({ type: "tear", id: host.id, letter: guest.id });
      return;
    }
    const half = bodyHalfHeight(guest.toSample()),
      floor = this.basin ? basinFloor(x, z) : PHYS.floor;
    guest.px = x;
    guest.py = Math.max(y, floor + half);
    guest.pz = z;
    guest.vx = host.vx;
    guest.vy = host.vy;
    guest.vz = host.vz;
    guest.yaw = host.yaw + graft.yaw;
    guest.asleep = host.asleep;
    guest.sleepTimer = host.sleepTimer;
    // One rigid creature: a wall or a sofa pushing the part pushes the mascot just as much.
    updateSolidContacts(guest, this.solidsNear(guest.px, guest.pz), dt, reduced);
    const dx = guest.px - x,
      dz = guest.pz - z,
      push = Math.hypot(dx, dz);
    if (push > 1e-7) {
      host.px += dx;
      host.pz += dz;
      const nx = dx / push,
        nz = dz / push,
        into = host.vx * nx + host.vz * nz;
      if (into < 0) {
        host.vx -= nx * into;
        host.vz -= nz * into;
        guest.vx = host.vx;
        guest.vz = host.vz;
      }
    }
  }

  /**
   * Who carries whom. A mascot hosts; between two mascots, the embodied one (else the older) hosts.
   * No chains: a part never hosts, and a host is never carried.
   */
  private graftPair(a: JellyBody, b: JellyBody): { host: JellyBody; guest: JellyBody } | null {
    const guests = new Set(this.links.filter((link) => link.graft).map((link) => link.graft!.guest));
    const hosts = new Set(this.links.filter((link) => link.graft).map((link) => link.graft!.host));
    const candidates: [JellyBody, JellyBody][] =
      a.mascot && b.mascot
        ? a.control && !b.control
          ? [[a, b]]
          : b.control && !a.control
            ? [[b, a]]
            : hosts.has(b.id)
              ? [
                  [b, a],
                  [a, b],
                ]
              : a.id < b.id
                ? [
                    [a, b],
                    [b, a],
                  ]
                : [
                    [b, a],
                    [a, b],
                  ]
        : a.mascot
          ? [[a, b]]
          : b.mascot
            ? [[b, a]]
            : [];
    for (const [host, guest] of candidates) {
      if (guest.swallowedBy || guests.has(host.id) || guests.has(guest.id) || hosts.has(guest.id)) continue;
      return { host, guest };
    }
    return null;
  }

  /** Live chimeras, guest and host ids with the seat they settle into. */
  grafts(): { host: number; guest: number; seat: [number, number, number, number] }[] {
    return this.links
      .filter((link) => link.graft)
      .map(({ graft }) => ({
        host: graft!.host,
        guest: graft!.guest,
        seat: [graft!.sx ?? graft!.lx, graft!.ly, graft!.sz ?? graft!.lz, graft!.syaw ?? graft!.yaw],
      }));
  }

  /** Makes the live chimeras match a composition: seats the listed parts, frees the others. */
  setGrafts(list: readonly { host: number; guest: number; seat: readonly [number, number, number, number] }[]): void {
    const wanted = new Map(list.map((item) => [this.pairKey(item.host, item.guest), item]));
    for (const link of this.links) {
      if (!link.graft || wanted.has(this.pairKey(link.a, link.b))) continue;
      // Freed parts step away a little so they do not graft straight back.
      const host = this.bodies.find((body) => body.id === link.graft!.host),
        guest = this.bodies.find((body) => body.id === link.graft!.guest);
      if (host && guest) {
        const dx = guest.px - host.px,
          dz = guest.pz - host.pz,
          len = Math.hypot(dx, dz) || 1;
        guest.px += (dx / len) * 0.008;
        guest.pz += (dz / len) * 0.008;
        this.wake(guest);
        this.cooldowns.set(this.pairKey(host.id, guest.id), 2);
        this.contactAges.delete(this.pairKey(host.id, guest.id));
      }
    }
    this.links = this.links.filter((link) => !link.graft || wanted.has(this.pairKey(link.a, link.b)));
    for (const item of list) {
      const host = this.bodies.find((body) => body.id === item.host),
        guest = this.bodies.find((body) => body.id === item.guest);
      if (
        !host?.mascot ||
        !guest ||
        host === guest ||
        list.some((other) => other.guest === host.id) ||
        list.some((other) => other.host === guest.id)
      )
        continue;
      const [lx, ly, lz, yaw] = item.seat;
      const current = this.links.find(
        (link) => link.graft && this.pairKey(link.a, link.b) === this.pairKey(host.id, guest.id),
      )?.graft;
      if (
        current &&
        Math.abs((current.sx ?? current.lx) - lx) +
          Math.abs(current.ly - ly) +
          Math.abs((current.sz ?? current.lz) - lz) +
          Math.abs((current.syaw ?? current.yaw) - yaw) <
          1e-9
      )
        continue;
      const [ox, oz] = yawWorldXZ(lx, lz, host.yaw);
      guest.px = host.px + ox;
      guest.py = host.py + ly;
      guest.pz = host.pz + oz;
      guest.yaw = host.yaw + yaw;
      guest.vx = host.vx;
      guest.vy = host.vy;
      guest.vz = host.vz;
      guest.asleep = host.asleep;
      const a = host.toSample(),
        b = guest.toSample(),
        mid: [number, number, number] = [(a.px + b.px) / 2, (a.py + b.py) / 2, (a.pz + b.pz) / 2];
      this.links = this.links.filter((link) => this.pairKey(link.a, link.b) !== this.pairKey(host.id, guest.id));
      this.links.push({
        a: host.id,
        b: guest.id,
        rest: Math.max(0.008, pairDistance(a, b)),
        neckSteps: 0,
        anchorA: localAnchor(a, mid),
        anchorB: localAnchor(b, mid),
        age: GRAFT_SECONDS,
        growth: 1,
        damage: 0,
        state: "adhesion",
        adhered: GRAFT_SECONDS,
        graft: { host: host.id, guest: guest.id, lx, ly, lz, yaw },
      });
    }
    this.updateFusion();
  }

  /** Authoring drags also conform while paused; this changes no simulation time. */
  previewSolidContacts(): void {
    for (const body of this.bodies) updateSolidContacts(body, this.solids, 0, true);
  }

  private integrateGrab(body: JellyBody, grab: GrabState, dt: number): void {
    const sy = Math.max(0.42, body.squash);
    const sxz = Math.sqrt(sy);
    // Centre motion follows the rest anchor. Cage displacement is driven by
    // the remaining pull below; including it here would feed it back twice.
    const [anchorX, anchorZ] = yawWorldXZ(body.grabLocalX / sxz, body.grabLocalZ / sxz, body.yaw);
    const desiredX = grab.targetX - anchorX;
    const desiredY = Math.max(bodyHalfHeight(body.toSample()), grab.targetY - body.grabLocalY * sy);
    const desiredZ = grab.targetZ - anchorZ;
    const dx = desiredX - body.px;
    const dy = desiredY - body.py;
    const dz = desiredZ - body.pz;
    const dist = Math.hypot(dx, dy, dz);
    // A rapid sweep must carry the centre as well as stretch the skin. The
    // former 1 mm/tick floor left it near the first lift while the hand moved
    // elsewhere. Catch up by distance (also available in replay), with the
    // existing 15 mm/tick ceiling keeping the motion continuous.
    const catchUp = dist * (1 - Math.exp(-28 * dt));
    const maxLeap = Math.min(0.015, Math.max(0.001, (PHYS.maxGrabForce / body.mass) * dt * dt, catchUp));
    const leap = dist > maxLeap && dist > 1e-8 ? maxLeap / dist : 1;
    body.px += dx * leap;
    body.py += dy * leap;
    body.pz += dz * leap;
    body.vx = grab.velX;
    body.vy = grab.velY;
    body.vz = grab.velZ;
    const stretch = 1 - leap * 0.84;
    const deformation = 0.15 + body.config.softness * 0.65;
    const [localX, localZ] = unyawWorldXZ(
      dx * stretch + grab.velX * dt * 1.6,
      dz * stretch + grab.velZ * dt * 1.6,
      body.yaw,
    );
    body.grabDispX = clamp(localX * sxz * deformation, -0.08, 0.08);
    body.grabDispY = clamp(((dy * stretch + grab.velY * dt * 1.6) / sy) * deformation, -0.08, 0.08);
    body.grabDispZ = clamp(localZ * sxz * deformation, -0.08, 0.08);
    body.asleep = false;
  }

  private floorContact(body: JellyBody, dt: number): void {
    const half = bodyHalfHeight(body.toSample());
    const bottom = body.py - half;
    const floor = this.basin ? basinFloor(body.px, body.pz) : PHYS.floor;
    if (bottom < floor) {
      body.py = floor + half;
      if (body.vy < 0) {
        if (body.vy < -0.035) {
          body.squashV += -body.vy * 4.2;
          body.impactAge = 0;
          this.emit({ type: "impact", id: body.id, speed: -body.vy });
        }
        const bounce = mix(PHYS.restitution + 0.28, 0.06, body.config.melt);
        body.vy = Math.abs(body.vy) < 0.035 ? 0 : -body.vy * bounce;
        // Friction stops sliding objects. A walking mascot already brakes through its own control,
        // and floor grip used to cap its stride at a fifth of the speed it keeps on furniture.
        const walking = !!body.control && (body.control.x !== 0 || body.control.z !== 0);
        if (!walking) {
          const grip = Math.exp(-PHYS.friction * 18 * dt);
          body.vx *= grip;
          body.vz *= grip;
        }
      }
    }
  }

  private integrateSquash(body: JellyBody, dt: number, reduced: boolean): void {
    if (reduced) {
      body.squash = mix(body.squash, 1, 0.4);
      body.squashV = 0;
      return;
    }
    // The bounce crouch holds a lower rest, then the release springs past it.
    const target = body.windup > 0 ? BOUNCE_CROUCH : 1;
    body.squashV += (target - body.squash) * mix(240, 75, body.config.softness) * dt;
    body.squashV *= Math.exp(-(mix(11, 7, body.config.softness) + body.config.melt * 8) * dt);
    body.squash += body.squashV * dt;
    body.squash = clamp(body.squash, 0.52, 1.55);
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
    if (this.basin && inBasin(body.px, body.pz)) {
      body.asleep = false;
      body.sleepTimer = 0;
      return;
    }
    // The current never lets a wading body rest.
    if (this.wading(body) > 0) {
      body.asleep = false;
      body.sleepTimer = 0;
      return;
    }
    if (grab && grab.bodyId === body.id) {
      body.sleepTimer = 0;
      body.asleep = false;
      return;
    }
    const speed = Math.hypot(body.vx, body.vy, body.vz);
    const grounded = body.py - bodyHalfHeight(body.toSample()) <= PHYS.floor + 0.003;
    if (
      grounded &&
      !body.dents.length &&
      speed < PHYS.sleepSpeed &&
      Math.abs(body.squashV) < 0.04 &&
      Math.abs(body.scaleV) < 0.04 &&
      cageEnergy(body.cage) < 0.0001
    ) {
      body.sleepTimer += PHYS.step;
      if (body.sleepTimer > PHYS.sleepTime) {
        body.asleep = true;
        body.vx = 0;
        body.vy = 0;
        body.vz = 0;
        body.squash = 1;
        body.squashV = 0;
        body.scale = 1;
        body.scaleV = 0;
        settleCage(body.cage);
        body.py = bodyHalfHeight(body.toSample()) + PHYS.floor;
        this.emit({ type: "settled", id: body.id });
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

  setMascotShape(id: number, shape: MascotShape): void {
    const body = this.bodies.find((value) => value.id === id);
    if (!body?.mascot || body.mascotShape === shape) return;
    const bottom = body.py - bodyHalfHeight(body.toSample());
    body.mascotShape = shape;
    body.cage = body.makeCage();
    body.dents = [];
    body.py = Math.max(0, bottom) + bodyHalfHeight(body.toSample());
    body.asleep = false;
    body.sleepTimer = 0;
    this.dropLinks(id);
    this.contactCache.clear();
  }

  /** Immutable JSON-safe checkpoint; no references to mutable live arrays. */
  snapshot(): WorldSnapshot {
    return structuredClone({
      version: 1 as const,
      bodies: this.bodies,
      links: this.links,
      cursorX: this.cursorX,
      time: this.time,
      nextId,
      config: this.config,
      cooldowns: [...this.cooldowns],
      contactAges: [...this.contactAges],
      topologyTime: this.topologyTime,
      basin: this.basin,
      ...(this.water
        ? {
            water: this.water.snapshot(),
            waterTracks: [...this.waterTracks],
            waveMachine: this.waveMachine.snapshot(),
            freeBubbles: this.freeBubbles.snapshot(),
          }
        : {}),
    });
  }

  captureSnapshot(): WorldSnapshot {
    return this.snapshot();
  }
  restoreSnapshot(snapshot: WorldSnapshot): void {
    this.restore(snapshot);
  }

  restore(snapshot: WorldSnapshot): void {
    if (snapshot.version !== 1) throw new Error("Unsupported world snapshot version");
    const copy = structuredClone(snapshot);
    this.bodies = copy.bodies.map((data) => Object.assign(Object.create(JellyBody.prototype) as JellyBody, data));
    for (const body of this.bodies) {
      if (!Number.isFinite(body.yaw)) body.yaw = 0;
      body.walking = body.walking === true;
      body.control ??= null;
      body.climbing ??= null;
      body.climbCooldown = Number.isFinite(body.climbCooldown) ? body.climbCooldown : 0;
      body.windup = Number.isFinite(body.windup) ? body.windup : 0;
      body.windupStrength = Number.isFinite(body.windupStrength) ? body.windupStrength : 0;
      body.swallowedBy = Number.isFinite(body.swallowedBy) ? body.swallowedBy : 0;
      body.swallow = Number.isFinite(body.swallow) ? body.swallow : 0;
      body.gulp = Number.isFinite(body.gulp) ? body.gulp : 0;
      body.dents ??= [];
      body.mascotShape ??= "drop";
    }
    this.links = copy.links;
    this.cursorX = copy.cursorX;
    this.time = copy.time;
    nextId = copy.nextId;
    this.basin = copy.basin === true;
    this.water = this.basin
      ? new WaterField(copy.water?.nx === 64 ? "eco" : "high", copy.water?.reflection, copy.water?.damping)
      : null;
    if (this.water && copy.water) this.water.restore(copy.water);
    this.waterTracks = new Map(copy.waterTracks ?? []);
    this.freeBubbles.restore(this.basin ? copy.freeBubbles : undefined);
    this.waveMachine = new WaveMachine();
    if (copy.waveMachine) this.waveMachine.restore(copy.waveMachine);
    this.contactCache.clear();
    this.config = copy.config;
    this.cooldowns = new Map(copy.cooldowns);
    this.contactAges = new Map(copy.contactAges);
    this.topologyTime = copy.topologyTime;
    this.lastEvent = null;
  }

  private normalizeConfig(patch: Partial<WorldConfig>): Partial<WorldConfig> {
    const normalized = { ...patch };
    for (const key of ["softness", "adhesion", "melt", "preserveLetters"] as const)
      if (normalized[key] !== undefined)
        normalized[key] = clamp(Number.isFinite(normalized[key]) ? normalized[key] : this.config[key], 0, 1);
    for (const [key, lo, hi] of [
      ["size", 0.25, 3],
      ["spacing", 0, 0.08],
      ["thickness", 0.3, 3],
      ["roundness", 0.2, 2],
    ] as const)
      if (normalized[key] !== undefined)
        normalized[key] = clamp(Number.isFinite(normalized[key]) ? normalized[key] : this.config[key], lo, hi);
    if (normalized.fusionMode && !["off", "contact", "slow"].includes(normalized.fusionMode))
      throw new Error("Invalid fusion mode");
    return normalized;
  }
  configureDefaults(patch: Partial<WorldConfig>): void {
    this.config = { ...this.config, ...this.normalizeConfig(patch) };
  }
  configure(patch: Partial<WorldConfig>, ids?: readonly number[]): void {
    const normalized = this.normalizeConfig(patch);
    if (!ids) this.config = { ...this.config, ...normalized };
    for (const body of this.bodies) {
      if (ids && !ids.includes(body.id)) continue;
      const geometryChanged = (["size", "thickness", "roundness"] as const).some(
        (key) => normalized[key] !== undefined && normalized[key] !== body.config[key],
      );
      body.config = { ...body.config, ...normalized };
      if (geometryChanged) {
        body.cage = body.makeCage();
        this.dropLinks(body.id);
      }
      if (body.config.fusionMode === "off") this.dropLinks(body.id);
      this.wake(body);
    }
  }
  setFlavor(ids: readonly number[], flavor: FlavorName): void {
    for (const body of this.bodies) if (ids.includes(body.id)) body.flavor = flavor;
  }
  removeBodies(ids: readonly number[]): void {
    this.bodies = this.bodies.filter((body) => !ids.includes(body.id));
    for (const id of ids) this.dropLinks(id);
  }
  cancelGrab(grab: GrabState | null): void {
    if (!grab) return;
    const body = this.bodies.find((b) => b.id === grab.bodyId);
    if (body) {
      body.grabbing = false;
      body.grabDispX = body.grabDispY = body.grabDispZ = 0;
      body.vx = body.vy = body.vz = 0;
      this.wake(body);
    }
  }

  /** A letter landing on a mascot's top half is eaten; sideways bumps and stacks under it are not. */
  private trySwallow(bodyA: JellyBody, bodyB: JellyBody, a: BodySample, b: BodySample): boolean {
    const [mascot, letter, ms, ls] = bodyA.mascot
      ? ([bodyA, bodyB, a, b] as const)
      : bodyB.mascot
        ? ([bodyB, bodyA, b, a] as const)
        : ([null, null, null, null] as const);
    if (
      !mascot ||
      !letter ||
      !ms ||
      !ls ||
      letter.mascot ||
      letter.char === "blob" ||
      letter.grabbing ||
      mascot.grabbing ||
      letter.swallowedBy ||
      mascot.gulp > 0
    )
      return false;
    // From above: the letter sits higher than it is off to the side.
    const rise = ls.py - ms.py,
      side = Math.hypot(ls.px - ms.px, ls.pz - ms.pz);
    const above = rise >= bodyHalfHeight(ms) * 0.35 && rise >= side && letter.vy <= 0.05;
    // Afloat, a letter drifting against her is eaten too, from the front or the
    // side, never from behind nor from below.
    const afloat =
      this.basin &&
      inBasin(ms.px, ms.pz) &&
      inBasin(ls.px, ls.pz) &&
      submergedFraction(ms) > 0.02 &&
      submergedFraction(ls) > 0.02;
    const [fx, fz] = yawWorldXZ(0, 1, mascot.yaw ?? 0);
    const mouth =
      afloat &&
      side > 1e-6 &&
      ((ls.px - ms.px) * fx + (ls.pz - ms.pz) * fz) / side > -0.2 &&
      rise >= -bodyHalfHeight(ms) * 0.3;
    if (!above && !mouth) return false;
    letter.swallowedBy = mascot.id;
    letter.swallow = 0;
    letter.asleep = false;
    mascot.gulp = 1;
    this.wake(mascot);
    this.dropLinks(letter.id);
    this.emit({ type: "gulp", id: mascot.id, letter: letter.id });
    return true;
  }

  private pairKey(a: number, b: number): string {
    return a < b ? `${a}:${b}` : `${b}:${a}`;
  }
  private updateLinks(samples: BodySample[], reduced: boolean, dt: number): void {
    const byId = new Map(this.bodies.map((b) => [b.id, b])),
      sampleById = new Map(samples.map((b) => [b.id, b]));
    const grafted = new Set(this.links.filter((link) => link.graft).map((link) => this.pairKey(link.a, link.b)));
    for (const [key, time] of this.cooldowns) {
      if (time <= dt) this.cooldowns.delete(key);
      else this.cooldowns.set(key, time - dt);
    }
    // Spatial hash broad phase; cell size bounds every body's diameter.
    const reach = (s: BodySample) => Math.max(s.radius, bodyHalfHeight(s) + 0.008);
    const cell = Math.max(0.05, ...samples.map((s) => reach(s) * 2.6));
    const buckets = new Map<string, BodySample[]>();
    const currentContact = new Set<string>();
    for (const a of samples) {
      const gx = Math.floor(a.px / cell),
        gy = Math.floor(a.py / cell),
        gz = Math.floor(a.pz / cell);
      for (let x = gx - 1; x <= gx + 1; x++)
        for (let y = gy - 1; y <= gy + 1; y++)
          for (let z = gz - 1; z <= gz + 1; z++)
            for (const b of buckets.get(`${x},${y},${z}`) ?? []) {
              if (a.slurp > 0.5 || b.slurp > 0.5 || pairDistance(a, b) > reach(a) + reach(b) + 0.012) continue;
              const bodyA = byId.get(a.id)!,
                bodyB = byId.get(b.id)!,
                key = this.pairKey(a.id, b.id);
              if (bodyA.swallowedBy || bodyB.swallowedBy || grafted.has(key)) continue;
              const linked = this.links.some((l) => this.pairKey(l.a, l.b) === key);
              const signatureOf = (s: BodySample) =>
                [
                  s.px,
                  s.py,
                  s.pz,
                  s.scale,
                  s.squash,
                  s.slurp,
                  s.geometry?.size,
                  s.geometry?.thickness,
                  s.geometry?.roundness,
                  ...(s.cage?.displacements ?? []),
                ].join(",");
              const signature = signatureOf(a) + "|" + signatureOf(b),
                cached = this.contactCache.get(key);
              const contact = cached?.signature === signature ? cached.contact : surfaceContact(a, b);
              if (cached?.signature !== signature) this.contactCache.set(key, { signature, contact });
              if (contact.gap <= 0.004 && this.trySwallow(bodyA, bodyB, a, b)) continue;
              const identities = canFuseIdentities(bodyA, bodyB);
              const stacked = perchedAbove(a, b) || perchedAbove(b, a);
              const enabled =
                bodyA.config.fusionMode !== "off" && bodyB.config.fusionMode !== "off" && identities && !stacked;
              const mascotMix = !!bodyA.mascot || !!bodyB.mascot;
              const melting = Math.min(
                bodyA.config.melt * (1 - bodyA.config.preserveLetters),
                bodyB.config.melt * (1 - bodyB.config.preserveLetters),
              );
              const soak = enabled && linked ? melting * 0.012 : 0;
              this.resolveContact(bodyA, bodyB, contact, soak);
              if (contact.gap > 0.003) continue;
              currentContact.add(key);
              if (linked || !enabled || this.cooldowns.has(key)) continue;
              const age = (this.contactAges.get(key) ?? 0) + dt;
              this.contactAges.set(key, age);
              const slow = bodyA.config.fusionMode === "slow" || bodyB.config.fusionMode === "slow";
              if (age < (slow ? 0.4 : mascotMix ? 0.01 : 0.025)) continue;
              this.links.push({
                a: a.id,
                b: b.id,
                rest: Math.max(0.008, pairDistance(a, b)),
                neckSteps: 0,
                anchorA: localAnchor(a, contact.anchorA),
                anchorB: localAnchor(b, contact.anchorB),
                age: 0,
                growth: 0,
                damage: 0,
                state: "adhesion",
              });
              this.wake(bodyA);
              this.wake(bodyB);
            }
      const key = `${gx},${gy},${gz}`;
      const bucket = buckets.get(key) ?? [];
      bucket.push(a);
      buckets.set(key, bucket);
    }
    for (const key of this.contactAges.keys()) if (!currentContact.has(key)) this.contactAges.delete(key);
    const tethers = this.tethersFrom(samples),
      keep: Link[] = [];
    for (const link of this.links) {
      const a = sampleById.get(link.a),
        b = sampleById.get(link.b),
        bodyA = byId.get(link.a),
        bodyB = byId.get(link.b);
      if (!a || !b || !bodyA || !bodyB) continue;
      if (bodyA.config.fusionMode === "off" || bodyB.config.fusionMode === "off" || !canFuseIdentities(bodyA, bodyB))
        continue;
      link.age = (link.age ?? 0) + dt;
      if (link.graft) {
        link.growth = 1;
        link.damage = 0;
        link.neckSteps = 0;
        link.state = "adhesion";
        keep.push(link);
        continue;
      }
      const slow = bodyA.config.fusionMode === "slow" || bodyB.config.fusionMode === "slow";
      const mascotMix = !!bodyA.mascot || !!bodyB.mascot;
      link.growth = clamp(link.age / (slow ? 0.85 : mascotMix ? 0.12 : 0.22), 0, 1);
      const stretch = pairDistance(a, b) / Math.max(0.008, link.rest);
      const adhesion = (bodyA.config.adhesion + bodyB.config.adhesion) * 0.5;
      const threshold = 1.55 + adhesion * 1.4;
      const neckThin = physicalNeckRadius(a, b, link.rest) < 0.0014;
      const strained = stretch > threshold || (neckThin && stretch > 1.4) || shouldBreak(a, b, samples, tethers);
      link.damage = clamp((link.damage ?? 0) + (strained ? dt / (0.055 + adhesion * 0.09) : -dt / 0.2), 0, 1);
      link.neckSteps = Math.round(link.damage * SMOOTH.neckHoldSteps);
      link.state = strained ? "stretched" : link.growth < 1 ? "growing" : "adhesion";
      // Chimera: a letter that stays against the mascot becomes part of it, whether the surfaces touch
      // or rest a few millimetres apart on a short neck. Dragged behind on a long neck, it is only
      // following, and walking away still breaks the joint.
      const touching = currentContact.has(this.pairKey(a.id, b.id)) || stretch <= 1.3;
      const settledTogether =
        mascotMix && touching && link.state === "adhesion" && link.damage < 0.05 && !bodyA.grabbing && !bodyB.grabbing;
      link.adhered = settledTogether ? (link.adhered ?? 0) + dt : 0;
      if (link.adhered >= GRAFT_SECONDS) {
        const pair = this.graftPair(bodyA, bodyB);
        if (pair) {
          const { host, guest } = pair;
          const [lx, lz] = unyawWorldXZ(guest.px - host.px, guest.pz - host.pz, host.yaw);
          link.graft = {
            host: host.id,
            guest: guest.id,
            lx,
            ly: guest.py - host.py,
            lz,
            yaw: guest.yaw - host.yaw,
            ...seatBesideFace(lx, lz, guest.yaw - host.yaw, !!guest.mascot),
          };
          this.emit({ type: "graft", id: host.id, letter: guest.id });
        }
      }
      if (link.damage >= 1) {
        this.cooldowns.set(this.pairKey(a.id, b.id), 0.45 + adhesion * 0.35);
        this.contactAges.delete(this.pairKey(a.id, b.id));
        const dist = pairDistance(a, b) || 1;
        const impulse = reduced ? 0.035 : 0.09;
        bodyA.vx -= ((b.px - a.px) / dist) * impulse;
        bodyA.vy -= ((b.py - a.py) / dist) * impulse;
        bodyA.vz -= ((b.pz - a.pz) / dist) * impulse;
        bodyB.vx += ((b.px - a.px) / dist) * impulse;
        bodyB.vy += ((b.py - a.py) / dist) * impulse;
        bodyB.vz += ((b.pz - a.pz) / dist) * impulse;
        this.wake(bodyA);
        this.wake(bodyB);
        continue;
      }
      keep.push(link);
    }
    this.links = keep;
  }
  private resolveContact(a: JellyBody, b: JellyBody, contact: SurfaceContact, allowed: number): void {
    const depth = Math.min(0.006, contact.penetration - allowed);
    if (depth < 0.0004) return;
    const dx = b.px - a.px,
      dy = b.py - a.py,
      dz = b.pz - a.pz,
      len = Math.hypot(dx, dy, dz) || 1;
    const wa = a.grabbing || (b.yielding && !a.yielding) ? 0 : 1 / a.mass,
      wb = b.grabbing || (a.yielding && !b.yielding) ? 0 : 1 / b.mass,
      total = wa + wb;
    if (total === 0) return;
    a.px -= ((dx / len) * depth * wa) / total;
    a.py -= ((dy / len) * depth * wa) / total;
    a.pz -= ((dz / len) * depth * wa) / total;
    b.px += ((dx / len) * depth * wb) / total;
    b.py += ((dy / len) * depth * wb) / total;
    b.pz += ((dz / len) * depth * wb) / total;
    const speed = ((b.vx - a.vx) * dx + (b.vy - a.vy) * dy + (b.vz - a.vz) * dz) / len;
    if (speed < 0) {
      const j = -speed / total;
      a.vx -= (dx / len) * j * wa;
      a.vy -= (dy / len) * j * wa;
      a.vz -= (dz / len) * j * wa;
      b.vx += (dx / len) * j * wb;
      b.vy += (dy / len) * j * wb;
      b.vz += (dz / len) * j * wb;
    }
    this.wake(a);
    this.wake(b);
  }
  private applyLinkSprings(dt: number): void {
    const byId = new Map(this.bodies.map((b) => [b.id, b]));
    for (const link of this.links) {
      const a = byId.get(link.a),
        b = byId.get(link.b);
      if (!a || !b || (a.asleep && b.asleep)) continue;
      const dx = b.px - a.px,
        dy = b.py - a.py,
        dz = b.pz - a.pz,
        dist = Math.hypot(dx, dy, dz) || 1e-8;
      const stretch = Math.max(0, dist - link.rest),
        strength = (link.growth ?? 1) * (1 - (link.damage ?? 0));
      const impulse = Math.min(
        0.02,
        (stretch * (2 + 4 * (a.config.adhesion + b.config.adhesion)) * dt * strength) / (a.mass + b.mass),
      );
      if (!a.grabbing) {
        a.vx += (dx / dist) * impulse * b.mass;
        a.vy += (dy / dist) * impulse * b.mass;
        a.vz += (dz / dist) * impulse * b.mass;
      }
      if (!b.grabbing) {
        b.vx -= (dx / dist) * impulse * a.mass;
        b.vy -= (dy / dist) * impulse * a.mass;
        b.vz -= (dz / dist) * impulse * a.mass;
      }
    }
  }
  private updateFusion(): void {
    for (const body of this.bodies) body.fusion = 0;
    const byId = new Map(this.bodies.map((b) => [b.id, b]));
    for (const link of this.links) {
      const a = byId.get(link.a),
        b = byId.get(link.b);
      if (!a || !b) continue;
      const amount = (link.growth ?? 1) * (1 - (link.damage ?? 0));
      a.fusion = Math.max(a.fusion, amount);
      b.fusion = Math.max(b.fusion, amount);
    }
  }
  private tethersFrom(samples: readonly BodySample[]): Tether[] {
    const byId = new Map(samples.map((s) => [s.id, s])),
      bodies = new Map(this.bodies.map((b) => [b.id, b])),
      out: Tether[] = [];
    for (const link of this.links) {
      const a = byId.get(link.a),
        b = byId.get(link.b);
      if (!a || !b || a.slurp > 0.5 || b.slurp > 0.5) continue;
      const ca = bodies.get(a.id)!.config,
        cb = bodies.get(b.id)!.config;
      const mascotMix = bodies.get(a.id)!.mascot || bodies.get(b.id)!.mascot;
      // A graft melts the seam further: one creature rather than two bodies touching.
      const preserve =
        (mascotMix
          ? Math.min(ca.preserveLetters, cb.preserveLetters) * 0.28
          : Math.max(ca.preserveLetters, cb.preserveLetters)) * (link.graft ? 0.4 : 1);
      const aa = worldAnchor(a, link.anchorA ?? [0, 0, 0]),
        bb = worldAnchor(b, link.anchorB ?? [0, 0, 0]);
      const growth = Math.sqrt(link.growth ?? 1),
        damage = link.damage ?? 0;
      const base = Math.min(a.radius, b.radius) * mix(0.17, 0.52, 1 - preserve);
      const stretch = Math.max(1, pairDistance(a, b) / Math.max(link.rest, 1e-4));
      const physical = physicalNeckRadius(a, b, link.rest) * growth * (1 - damage);
      const radius = ((base * growth) / Math.sqrt(stretch)) * Math.sqrt(1 - damage);
      if (radius < 0.00015) continue;
      out.push({
        a: a.id,
        b: b.id,
        ax: aa[0],
        ay: aa[1],
        az: aa[2],
        bx: bb[0],
        by: bb[1],
        bz: bb[2],
        radius,
        physicalRadius: physical,
        blend: 0.0005 + radius * (1 - preserve) * 0.8,
        flavorA: a.flavor,
        flavorB: b.flavor,
      });
    }
    return out;
  }
  private dropLinks(id: number): void {
    this.links = this.links.filter((l) => l.a !== id && l.b !== id);
    for (const map of [this.contactCache, this.contactAges, this.cooldowns])
      for (const key of map.keys()) if (key.split(":").includes(String(id))) map.delete(key);
  }
}
