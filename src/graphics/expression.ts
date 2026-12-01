import { unyawWorldXZ } from "../sdf/mascot-profile.ts";

export type FaceSituation =
  | "impact"
  | "grab"
  | "lift"
  | "fall"
  | "gulp"
  | "boop"
  | "cuddle"
  | "joy"
  | "curious"
  | "walk"
  | "rest"
  | "drowsy";

/** Display order for the expression board: rest first, then the reactions. */
export const FACE_BOARD: readonly FaceSituation[] = [
  "rest",
  "curious",
  "walk",
  "grab",
  "lift",
  "fall",
  "impact",
  "joy",
  "boop",
  "cuddle",
  "gulp",
  "drowsy",
];

export type FacePose = {
  eyeOpen: number;
  lookX: number;
  lookY: number;
  pupil: number;
  mouthOpen: number;
  smile: number;
  browHeight: number;
  browTilt: number;
  browCurve: number;
  browAsymmetry: number;
  sway: number;
};

export type FaceCues = {
  time: number;
  grabbing: boolean;
  /** Crouching before a bounce: the effort face, before the body moves. */
  windup?: number;
  /** Swallowing a letter: 1 at the gulp, fading to 0. */
  gulp?: number;
  stretch?: number;
  compression?: number;
  impactAge?: number;
  vy?: number;
  vx?: number;
  vz?: number;
  yaw?: number;
  walking?: boolean;
  pointer?: { x: number; y: number } | null;
  /** A pointer pass across the body, as reported by the gel touch. */
  caress?: boolean;
  /** Seconds since the last tap on the body, and taps within the tickle window. */
  pokeAge?: number;
  pokeCount?: number;
  /** Lasting mood: shapes the resting and curious faces only. */
  mood?: { joy: number; energy: number; fright: number };
  companion?: {
    kind: "hello" | "yawn" | "read" | "dodo" | "miam" | "delight";
    progress: number;
    look?: { x: number; y: number };
  };
  reduced: boolean;
};

/** Three taps this close together are a tickle, not three boops. */
export const TICKLE = { taps: 3, window: 1.2 } as const;

export type BodyFaceSample = {
  grabbing: boolean;
  windup?: number;
  gulp?: number;
  impactAge?: number;
  vy?: number;
  vx?: number;
  vz?: number;
  yaw?: number;
  walking?: boolean;
  grabDispX?: number;
  grabDispY?: number;
  grabDispZ?: number;
  radius: number;
  squash?: number;
};

export function walkingFromVelocity(vx = 0, vz = 0): boolean {
  return Math.hypot(vx, vz) > 0.04;
}

export function grabStretch(body: BodyFaceSample): number {
  if (!body.grabbing) return 0;
  return Math.min(
    1,
    Math.hypot(body.grabDispX ?? 0, body.grabDispY ?? 0, body.grabDispZ ?? 0) / Math.max(1e-6, body.radius * 0.6),
  );
}

/** Runtime and tests share one cue mapping; the mesh owner only wraps and draws. */
export function faceCuesFromBody(
  body: BodyFaceSample,
  time: number,
  reduced: boolean,
  pointer: FaceCues["pointer"] = null,
): FaceCues {
  return {
    time,
    grabbing: body.grabbing,
    windup: body.windup,
    gulp: body.gulp,
    reduced,
    impactAge: body.impactAge,
    vy: body.vy,
    vx: body.vx,
    vz: body.vz,
    yaw: body.yaw,
    walking: body.walking === true || walkingFromVelocity(body.vx, body.vz),
    stretch: grabStretch(body),
    compression: clamp((1 - (body.squash ?? 1)) / 0.45, 0, 1),
    pointer,
  };
}

const RANK: Record<FaceSituation, number> = {
  impact: 0,
  grab: 1,
  fall: 2,
  lift: 3,
  gulp: 4,
  boop: 5,
  cuddle: 6,
  joy: 7,
  curious: 8,
  walk: 9,
  rest: 10,
  drowsy: 11,
};
const HOLD: Record<FaceSituation, number> = {
  impact: 0.18,
  grab: 0.04,
  lift: 0.22,
  fall: 0.1,
  gulp: 0.2,
  boop: 0.35,
  cuddle: 0.5,
  joy: 0.7,
  curious: 0.12,
  walk: 0.08,
  rest: 0,
  drowsy: 0.4,
};

/** Glance along body-local +X, so a yawed walk looks forward instead of world +X. */
export function walkLookX(vx = 0, vz = 0, yaw = 0): number {
  const [localX] = unyawWorldXZ(vx, vz, yaw);
  return clamp(localX * 8, -0.65, 0.65);
}

export const REST_POSE: FacePose = {
  eyeOpen: 1,
  lookX: 0,
  lookY: 0,
  pupil: 1,
  mouthOpen: 0.08,
  smile: 0.55,
  browHeight: 0,
  browTilt: 0,
  browCurve: 0.4,
  browAsymmetry: 0,
  sway: 0,
};

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hashPhase(id: string): number {
  return ([...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 31) / 10;
}

function smoothUnit(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function slotNoise(slot: number, salt: number): number {
  const s = Math.sin(slot * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Idle glances, as a pet scans the room: hold a point for 0.9–4.5 s, then
 * jump. About a third of the holds return to the viewer. Simulation time only. */
export function idleGaze(time: number, phase: number): { x: number; y: number } {
  const slot = Math.floor((time + phase * 3.7) / 0.9);
  let change = slot;
  for (let back = 0; back < 4 && slotNoise(change, phase) > 0.45; back++) change--;
  const pick = slotNoise(change, phase + 1);
  if (pick < 0.34) return { x: 0, y: 0 };
  return { x: (((pick - 0.34) / 0.66) * 2 - 1) * 0.55, y: (slotNoise(change, phase + 2) - 0.45) * 0.32 };
}

/** 75 ms close, 40 ms fully shut, 155 ms open. Evaluated once, on simulation time. */
export function blinkWeight(time: number, phase: number): number {
  const t = ((((time + phase) % 4.7) + 4.7) % 4.7) - 4.38;
  if (t < 0) return 0;
  if (t < 0.075) return smoothUnit(t / 0.075);
  if (t < 0.115) return 1;
  return 1 - smoothUnit((t - 0.115) / 0.155);
}

function baseSituationPose(situation: FaceSituation, cues: FaceCues, phase = 0): FacePose {
  const pointer = cues.pointer;
  const walk = cues.walking === true || situation === "walk";
  const lookX = walk ? walkLookX(cues.vx, cues.vz, cues.yaw) : 0;
  const sway = walk && !cues.reduced ? Math.sin(cues.time * 7 + phase) * 0.7 : 0;
  const gaze = cues.reduced ? { x: 0, y: 0 } : idleGaze(cues.time, phase);
  const idleLook = gaze.x;
  switch (situation) {
    case "impact":
      return {
        eyeOpen: 0,
        lookX: 0,
        lookY: -0.12,
        pupil: 0.85,
        mouthOpen: 0.16 + 0.25 * (cues.compression ?? 0.5),
        smile: 0,
        browHeight: -0.2 - 0.5 * (cues.compression ?? 0.5),
        browTilt: -0.65,
        browCurve: 0.2,
        browAsymmetry: 0,
        sway: 0,
      };
    case "grab": {
      const stretch = clamp(cues.stretch ?? 0, 0, 1);
      return {
        eyeOpen: 0.42 - stretch * 0.08,
        lookX: 0,
        lookY: 0.06,
        pupil: 0.9,
        mouthOpen: 0.55 + stretch * 0.45,
        smile: 0.08,
        browHeight: -0.3,
        browTilt: -0.55,
        browCurve: 0.2,
        browAsymmetry: 0,
        sway: 0,
      };
    }
    case "lift":
      return {
        eyeOpen: 1,
        lookX,
        lookY: 0.22,
        pupil: 1.05,
        mouthOpen: 0.45 + 0.4 * clamp((cues.vy ?? 0.4) / 0.8, 0, 1),
        smile: 0.12,
        browHeight: 0.9,
        browTilt: 0,
        browCurve: 0.4,
        browAsymmetry: 0,
        sway,
      };
    case "fall":
      return {
        eyeOpen: 1,
        lookX: 0,
        lookY: -0.36,
        pupil: 1.12,
        mouthOpen: 0.48 + 0.25 * clamp(-(cues.vy ?? -0.5) / 1.2, 0, 1),
        smile: 0.02,
        browHeight: 0.7,
        browTilt: 0.12,
        browCurve: 0.65,
        browAsymmetry: 0,
        sway: 0,
      };
    case "gulp":
      // Mouth wide, eyes squeezed: a letter going down.
      return {
        eyeOpen: 0.25,
        lookX: 0,
        lookY: 0.15,
        pupil: 1,
        mouthOpen: 1,
        smile: 0.35,
        browHeight: 0.55,
        browTilt: 0,
        browCurve: 0.6,
        browAsymmetry: 0,
        sway: 0,
      };
    case "boop":
      // Wide eyes, raised brows, a small round "o".
      return {
        eyeOpen: 1,
        lookX: 0,
        lookY: 0.1,
        pupil: 1.18,
        mouthOpen: 0.66,
        smile: 0,
        browHeight: 1,
        browTilt: 0.1,
        browCurve: 0.7,
        browAsymmetry: 0,
        sway: 0,
      };
    case "cuddle":
      // Closed, upturned lids and a soft wide smile: being petted.
      return {
        eyeOpen: 0,
        lookX: 0,
        lookY: 0.02,
        pupil: 1,
        mouthOpen: 0.22,
        smile: 1,
        browHeight: 0.45,
        browTilt: 0,
        browCurve: 0.7,
        browAsymmetry: 0,
        sway: sway * 0.5,
      };
    case "joy":
      return {
        eyeOpen: 0.32,
        lookX: idleLook * 0.3,
        lookY: 0.04,
        pupil: 1,
        mouthOpen: 0.68,
        smile: 1,
        browHeight: 0.35,
        browTilt: 0,
        browCurve: 0.65,
        browAsymmetry: 0,
        sway: sway * 0.4,
      };
    case "curious":
      return {
        eyeOpen: 1,
        lookX: clamp(pointer?.x ?? idleLook, -1, 1),
        lookY: clamp(pointer?.y ?? 0.08, -0.6, 0.6),
        pupil: 1.08,
        mouthOpen: 0.12,
        smile: 0.42,
        browHeight: 0.25,
        browTilt: 0.15,
        browCurve: 0.5,
        browAsymmetry: 0.45,
        sway: sway * 0.3,
      };
    case "walk":
      return {
        eyeOpen: 1,
        lookX: idleLook * 0.35 + lookX,
        lookY: 0.07,
        pupil: 1,
        mouthOpen: 0.16,
        smile: 0.48,
        browHeight: 0,
        browTilt: 0,
        browCurve: 0.4,
        browAsymmetry: 0,
        sway,
      };
    case "drowsy":
      return {
        eyeOpen: 0.18,
        lookX: idleLook * 0.4,
        lookY: -0.18,
        pupil: 0.92,
        mouthOpen: 0.04,
        smile: 0.22,
        browHeight: 0,
        browTilt: 0,
        browCurve: 0.4,
        browAsymmetry: 0,
        sway: 0,
      };
    default:
      return {
        eyeOpen: 1,
        lookX: idleLook,
        lookY: gaze.y,
        pupil: 1,
        mouthOpen: 0.08,
        smile: 0.55,
        // A side glance lifts the leading brow a little, like a small head tilt.
        browHeight: Math.max(0, gaze.y) * 0.6,
        browTilt: 0,
        browCurve: 0.4,
        browAsymmetry: gaze.x * 0.35,
        sway: 0,
      };
  }
}

export function pickSituation(cues: FaceCues, joyUntil: number, lastActive: number): FaceSituation {
  if ((cues.impactAge ?? 99) < 0.16) return "impact";
  if (cues.grabbing || (cues.windup ?? 0) > 0) return "grab";
  if ((cues.vy ?? 0) > 0.18) return "lift";
  if ((cues.vy ?? 0) < -0.32) return "fall";
  if ((cues.gulp ?? 0) > 0) return "gulp";
  const poked = (cues.pokeAge ?? 99) < 0.45;
  if (poked && (cues.pokeCount ?? 0) >= TICKLE.taps) return "joy";
  if (poked) return "boop";
  if (cues.caress) return "cuddle";
  if (cues.companion) {
    const kind = cues.companion.kind;
    if (kind === "dodo" || (kind === "yawn" && !cues.reduced)) return "drowsy";
    if (kind === "miam") return "gulp";
    return kind === "read" ? "curious" : "joy";
  }
  if (cues.time < joyUntil) return "joy";
  if (cues.pointer) return "curious";
  if (cues.walking === true) return "walk";
  // Idle long enough she dozes, unless her mood is lively (playing in a swell).
  if (!cues.reduced && cues.time - lastActive > 7.5 && (cues.mood?.energy ?? 0) < 0.5) return "drowsy";
  return "rest";
}

/** Same contour helpers are consumed by the 3D face and its UI board. */
export function eyelidCurveY(x: number, eyeOpen: number): number {
  return (1 - eyeOpen) * 0.0017 * Math.max(0, 1 - (x / 0.0035) ** 2);
}
export function eyebrowY(x: number, side: number, pose: FacePose): number {
  return (
    0.016 +
    0.002 * (pose.browHeight + side * pose.browAsymmetry) +
    x * side * pose.browTilt * 0.4 +
    0.0013 * pose.browCurve * (1 - (x / 0.0042) ** 2)
  );
}
export function mouthCurveY(x: number, restY: number, pose: Pick<FacePose, "smile" | "mouthOpen">): number {
  return clamp(restY + pose.smile * 0.0035 * (x / 0.0065) ** 2, -0.0125, -0.0022);
}
export function mouthOpening(pose: Pick<FacePose, "mouthOpen">): number {
  return smoothUnit((pose.mouthOpen - 0.18) / 0.82);
}
/** A smile widens the mouth; an opening without a smile narrows it into an "o". */
export function mouthWidth(pose: Pick<FacePose, "smile"> & Partial<Pick<FacePose, "mouthOpen">>): number {
  const smile = clamp(pose.smile, 0, 1);
  return 1 + 0.2 * smile - 0.42 * mouthOpening({ mouthOpen: pose.mouthOpen ?? 0 }) * (1 - smile);
}
/** Blush grows with the smile; effort and impact stay restrained. */
export function cheekWarmth(pose: Pick<FacePose, "smile">): number {
  return 0.35 + 0.65 * clamp(pose.smile, 0, 1);
}
export function tongueReveal(pose: Pick<FacePose, "smile" | "mouthOpen">): number {
  return smoothUnit((mouthOpening(pose) - 0.18) / 0.5) * smoothUnit((pose.smile - 0.45) / 0.45);
}
/** A content mascot rests with a wider smile, a tired one with heavy lids, a
 * startled one with raised brows. Reactions keep their own faces. */
export function moodTone(pose: FacePose, situation: FaceSituation, mood: FaceCues["mood"]): FacePose {
  if (!mood || (situation !== "rest" && situation !== "curious" && situation !== "walk")) return pose;
  const happy = clamp((mood.joy - 0.45) / 0.55, 0, 1),
    glum = clamp((0.35 - mood.joy) / 0.35, 0, 1);
  const sleepy = clamp((0.35 - mood.energy) / 0.35, 0, 1);
  return {
    ...pose,
    smile: clamp(pose.smile + 0.35 * happy - 0.45 * glum, 0, 1),
    eyeOpen: pose.eyeOpen * (1 - 0.32 * sleepy) * (1 - 0.25 * happy * (1 - sleepy)),
    browHeight: pose.browHeight + 0.8 * mood.fright - 0.25 * sleepy,
    browTilt: pose.browTilt + 0.35 * glum,
    pupil: pose.pupil * (1 + 0.12 * mood.fright),
  };
}

function expressionTarget(situation: FaceSituation, cues: FaceCues, phase = 0): FacePose {
  const pose = moodTone(baseSituationPose(situation, cues, phase), situation, cues.mood);
  if (cues.companion?.kind === "yawn" && situation === "drowsy" && !cues.reduced) {
    pose.mouthOpen = 0.12 + 0.8 * Math.sin(Math.PI * cues.companion.progress);
    pose.smile = 0.12;
  }
  if (cues.companion?.kind === "hello" && situation === "joy") {
    pose.lookX = 0;
    pose.lookY = 0.22;
    pose.mouthOpen = 0.22;
  }
  if (cues.companion?.look && ["joy", "curious", "gulp", "drowsy"].includes(situation)) {
    pose.lookX = clamp(cues.companion.look.x, -1, 1);
    pose.lookY = clamp(cues.companion.look.y, -0.6, 0.6);
  }
  if (cues.companion?.kind === "miam" && situation === "gulp") {
    pose.mouthOpen = 0.9;
    pose.smile = 0.55;
  }
  return pose;
}

export function situationPose(situation: FaceSituation, cues: FaceCues, phase = 0): FacePose {
  const pose = expressionTarget(situation, cues, phase);
  pose.eyeOpen *= 1 - (cues.reduced ? 0 : blinkWeight(cues.time, phase));
  return pose;
}

export function expressionBoard(time = 1.2): Record<FaceSituation, FacePose> {
  const rest: FaceCues = { time, grabbing: false, reduced: false };
  return {
    impact: situationPose("impact", { ...rest, impactAge: 0 }),
    grab: situationPose("grab", { ...rest, grabbing: true, stretch: 1 }),
    lift: situationPose("lift", { ...rest, vy: 0.4 }),
    fall: situationPose("fall", { ...rest, vy: -0.65 }),
    joy: situationPose("joy", rest),
    curious: situationPose("curious", { ...rest, pointer: { x: 0.6, y: 0.2 } }),
    boop: situationPose("boop", { ...rest, pokeAge: 0, pokeCount: 1 }),
    cuddle: situationPose("cuddle", { ...rest, caress: true }),
    gulp: situationPose("gulp", { ...rest, gulp: 1 }),
    walk: situationPose("walk", { ...rest, walking: true, vx: 0.05, vz: 0, yaw: 0 }),
    rest: situationPose("rest", rest),
    drowsy: situationPose("drowsy", rest),
  };
}

export class FaceController {
  pose: FacePose = { ...REST_POSE };
  situation: FaceSituation = "rest";
  readonly phase: number;
  private basePose: FacePose = { ...REST_POSE };
  private holdUntil = 0;
  private joyUntil = 0;
  private lastActive: number | null = null;
  private lastStepTime = -1;
  private wasGrabbing = false;
  private wasImpact = false;
  private wasGulping = false;
  private lastCompanion: NonNullable<FaceCues["companion"]>["kind"] | undefined;

  constructor(id: string) {
    this.phase = hashPhase(id);
  }

  step(cues: FaceCues, dt: number): FacePose {
    const companionChanged = cues.companion?.kind !== this.lastCompanion;
    if (companionChanged) {
      this.holdUntil = 0;
      if (!cues.companion) this.joyUntil = 0;
      this.lastCompanion = cues.companion?.kind;
    }
    if (dt <= 0 && this.lastStepTime >= 0 && cues.time >= this.lastStepTime) return this.pose;
    const rewind = this.lastStepTime >= 0 && cues.time + 1e-6 < this.lastStepTime;
    const impacting = (cues.impactAge ?? 99) < 0.16;
    if (rewind) {
      this.joyUntil = 0;
      this.holdUntil = 0;
      this.lastActive = cues.time;
      this.wasGrabbing = cues.grabbing;
      this.wasImpact = impacting;
      this.wasGulping = (cues.gulp ?? 0) > 0;
    } else {
      if (this.lastActive === null) this.lastActive = cues.time;
      const active =
        !!cues.companion ||
        cues.grabbing ||
        (cues.windup ?? 0) > 0 ||
        (cues.gulp ?? 0) > 0 ||
        !!cues.caress ||
        (cues.pokeAge ?? 99) < 0.45 ||
        cues.walking === true ||
        !!cues.pointer ||
        impacting ||
        Math.abs(cues.vy ?? 0) > 0.12;
      if (active) this.lastActive = cues.time;
      if (this.wasGrabbing && !cues.grabbing) this.joyUntil = cues.time + 0.85;
      if (this.wasImpact && !impacting && !cues.grabbing) this.joyUntil = Math.max(this.joyUntil, cues.time + 0.72);
      // A swallowed letter is a treat.
      if (this.wasGulping && !(cues.gulp ?? 0)) this.joyUntil = Math.max(this.joyUntil, cues.time + 1.2);
      this.wasGulping = (cues.gulp ?? 0) > 0;
      // A tickle keeps giggling a moment after the last tap.
      if ((cues.pokeCount ?? 0) >= TICKLE.taps && (cues.pokeAge ?? 99) < 0.45)
        this.joyUntil = Math.max(this.joyUntil, cues.time + 1.1);
      this.wasGrabbing = cues.grabbing;
      this.wasImpact = impacting;
    }

    const next = pickSituation(cues, this.joyUntil, this.lastActive ?? cues.time);
    // The third tap of a tickle turns the boop into a giggle at once.
    const giggle = next === "joy" && this.situation === "boop" && (cues.pokeCount ?? 0) >= TICKLE.taps;
    if (rewind || companionChanged || giggle || RANK[next] < RANK[this.situation] || cues.time >= this.holdUntil) {
      this.situation = next;
      this.holdUntil = cues.time + HOLD[next];
    }

    const target = expressionTarget(this.situation, cues, this.phase);
    if (rewind) {
      this.basePose = { ...target };
      this.pose = situationPose(this.situation, cues, this.phase);
      this.lastStepTime = cues.time;
      return this.pose;
    }
    // A boop is a startle: it snaps like an impact instead of easing in.
    const rate = this.situation === "impact" || this.situation === "boop" ? 28 : 12;
    const k = 1 - Math.exp(-rate * Math.max(0, dt));
    // Smooth expression only. A blink is a separate envelope, so it reaches zero
    // at every cadence and interruptions keep the current expression trajectory.
    for (const key of Object.keys(target) as (keyof FacePose)[]) {
      this.basePose[key] = lerp(this.basePose[key], target[key], k);
    }
    this.pose = { ...this.basePose };
    this.pose.eyeOpen *= 1 - (cues.reduced ? 0 : blinkWeight(cues.time, this.phase));
    this.lastStepTime = cues.time;
    return this.pose;
  }
}
