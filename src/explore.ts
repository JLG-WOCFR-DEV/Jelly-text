export type ExploreButtons = {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  run: boolean;
};
export type ExploreControl = keyof ExploreButtons;

const FORWARD = new Set(["z", "w", "arrowup"]);
const BACK = new Set(["s", "arrowdown"]);
const LEFT = new Set(["q", "a", "arrowleft"]);
const RIGHT = new Set(["d", "arrowright"]);

export function exploreKey(key: string): ExploreControl | "leave" | null {
  const k = key.toLowerCase();
  if (FORWARD.has(k)) return "forward";
  if (BACK.has(k)) return "back";
  if (LEFT.has(k)) return "left";
  if (RIGHT.has(k)) return "right";
  if (k === " " || k === "spacebar" || k === "space") return "jump";
  if (k === "shift") return "run";
  if (k === "escape") return "leave";
  return null;
}

/** The keyboard fields the explorer reads; a DOM `KeyboardEvent` satisfies it, and pure code can import this file. */
export type KeyStroke = { readonly key: string; readonly code?: string; readonly repeat?: boolean };

export function exploreConsumes(event: KeyStroke): boolean {
  return exploreKey(event.key) !== null;
}

export class ExploreInput {
  private held = new Map<string, ExploreControl>();
  private jumpPressed = false;
  private controls = new Set<ExploreControl>();
  private stick: { x: number; y: number } | undefined;
  enabled = false;

  /** A centred stick yields to the independent keyboard and accessible buttons. */
  setStick(x: number, y: number): void {
    const length = Math.hypot(x, y);
    this.stick =
      this.enabled && Number.isFinite(length) && length >= 0.12
        ? { x: x / Math.max(1, length), y: y / Math.max(1, length) }
        : undefined;
  }

  buttons(): ExploreButtons & { stick?: { x: number; y: number } } {
    const held = new Set(this.held.values());
    return {
      forward: held.has("forward") || this.controls.has("forward"),
      back: held.has("back") || this.controls.has("back"),
      left: held.has("left") || this.controls.has("left"),
      right: held.has("right") || this.controls.has("right"),
      ...(this.stick ? { stick: { ...this.stick } } : {}),
      jump: this.jumpPressed,
      run: held.has("run") || this.controls.has("run"),
    };
  }

  /** Pointer controls stay independent of keyboard releases. Jump is an edge, never auto-repeat. */
  control(action: ExploreControl, pressed: boolean): void {
    if (!pressed) {
      this.controls.delete(action);
      return;
    }
    if (!this.enabled || this.controls.has(action)) return;
    this.controls.add(action);
    if (action === "jump") this.jumpPressed = true;
  }

  down(event: KeyStroke): boolean {
    if (!this.enabled) return false;
    const action = exploreKey(event.key);
    if (!action || action === "leave") return false;
    if (action === "jump") {
      if (!event.repeat) this.jumpPressed = true;
      return true;
    }
    this.held.set(event.code || event.key.toLowerCase(), action);
    return true;
  }

  up(event: KeyStroke): void {
    this.held.delete(event.code || event.key.toLowerCase());
  }

  consumeJump(): boolean {
    const jump = this.jumpPressed;
    this.jumpPressed = false;
    return jump;
  }

  clear(): void {
    this.stick = undefined;
    this.held.clear();
    this.controls.clear();
    this.jumpPressed = false;
  }
}

export function walkVector(
  buttons: Pick<ExploreButtons, "forward" | "back" | "left" | "right"> & Partial<ExploreButtons>,
  cameraForwardX: number,
  cameraForwardZ: number,
): { x: number; z: number } {
  let ix = 0,
    iz = 0;
  if (buttons.forward) iz += 1;
  if (buttons.back) iz -= 1;
  if (buttons.left) ix -= 1;
  if (buttons.right) ix += 1;
  if (ix === 0 && iz === 0) return { x: 0, z: 0 };
  const len = Math.hypot(ix, iz) || 1;
  ix /= len;
  iz /= len;
  const fl = Math.hypot(cameraForwardX, cameraForwardZ) || 1;
  const fx = cameraForwardX / fl,
    fz = cameraForwardZ / fl;
  const rx = -fz,
    rz = fx;
  return { x: rx * ix + fx * iz, z: rz * ix + fz * iz };
}

export const EXPLORE_SPEED = 0.22;
export const EXPLORE_ACCEL = 2.4;
export const EXPLORE_BRAKE = 3.2;
export const EXPLORE_JUMP = 0.92;
export const EXPLORE_RUN = 2;
/** In the basin, walking becomes swimming: slower, gliding, and a jump is a small hop that splashes. */
export const SWIM = { speed: 0.6, accel: 0.7, brake: 0.5, hop: 0.5 } as const;

export function faceYaw(x: number, z: number): number {
  if (x === 0 && z === 0) return 0;
  return Math.atan2(x, z);
}

export function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export type WalkBody = {
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  squashV: number;
  asleep: boolean;
  walking?: boolean;
};

export function applyWalk(
  body: WalkBody,
  walk: { x: number; z: number },
  jump: boolean,
  grounded: boolean,
  dt: number,
  swimming = false,
  running = false,
): void {
  const moving = !!(walk.x || walk.z);
  const rate = swimming
    ? moving
      ? EXPLORE_ACCEL * SWIM.accel
      : EXPLORE_BRAKE * SWIM.brake
    : grounded
      ? moving
        ? EXPLORE_ACCEL
        : EXPLORE_BRAKE
      : EXPLORE_ACCEL * 0.4;
  const k = 1 - Math.exp(-rate * dt);
  const speed = EXPLORE_SPEED * (swimming ? SWIM.speed : 1) * (running ? EXPLORE_RUN : 1);
  body.vx += (walk.x * speed - body.vx) * k;
  body.vz += (walk.z * speed - body.vz) * k;
  body.walking = !!(walk.x || walk.z);
  if (jump && swimming) {
    body.vy = Math.max(body.vy, EXPLORE_JUMP * SWIM.hop);
    body.squashV += 0.5;
  } else if (jump && grounded) {
    body.vy = EXPLORE_JUMP;
    body.squashV += 0.8;
  }
  if (!Number.isFinite(body.yaw)) body.yaw = 0;
  if (walk.x || walk.z) body.yaw = lerpAngle(body.yaw, faceYaw(walk.x, walk.z), 1 - Math.exp(-8 * dt));
  body.asleep = false;
}

/** Stick screen Y points down; camera forward points into the scene. Preserve its magnitude. */
export function stickWalk(
  stick: { x: number; y: number },
  cameraForwardX: number,
  cameraForwardZ: number,
): { x: number; z: number } {
  const length = Math.hypot(cameraForwardX, cameraForwardZ) || 1;
  const fx = cameraForwardX / length,
    fz = cameraForwardZ / length;
  return { x: -fz * stick.x - fx * stick.y, z: fx * stick.x - fz * stick.y };
}
