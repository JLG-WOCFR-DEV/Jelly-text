export type FaceSituation = "impact" | "grab" | "lift" | "joy" | "curious" | "rest" | "drowsy";

export type FacePose = {
  eyeOpen: number;
  lookX: number;
  lookY: number;
  pupil: number;
  mouthOpen: number;
  smile: number;
  cheek: number;
  sway: number;
};

export type FaceCues = {
  time: number;
  grabbing: boolean;
  stretch?: number;
  impactAge?: number;
  vy?: number;
  vx?: number;
  vz?: number;
  walking?: boolean;
  pointer?: { x: number; y: number } | null;
  reduced: boolean;
};

const RANK: Record<FaceSituation, number> = {
  impact: 0, grab: 1, lift: 2, joy: 3, curious: 4, rest: 5, drowsy: 6,
};
const HOLD: Record<FaceSituation, number> = {
  impact: 0.18, grab: 0.04, lift: 0.22, joy: 0.7, curious: 0.12, rest: 0, drowsy: 0.4,
};

export const REST_POSE: FacePose = {
  eyeOpen: 1, lookX: 0, lookY: 0, pupil: 1, mouthOpen: 0.08, smile: 0.55, cheek: 0.18, sway: 0,
};

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hashPhase(id: string): number {
  return [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 31 / 10;
}

export function blinkWeight(time: number, phase: number): number {
  const span = 4.6;
  const blinkTime = ((time + phase) % span + span) % span;
  if (blinkTime < 4.38) return 0;
  return Math.sin((blinkTime - 4.38) / 0.22 * Math.PI) ** 2;
}

export function situationPose(situation: FaceSituation, cues: FaceCues, phase = 0): FacePose {
  const blink = cues.reduced ? 0 : blinkWeight(cues.time, phase);
  const pointer = cues.pointer;
  const walk = cues.walking === true;
  const lookWalkX = walk ? clamp((cues.vx ?? 0) * 8, -0.65, 0.65) : 0;
  const sway = walk ? Math.sin(cues.time * 7 + phase) * 0.7 : 0;
  const idleLook = cues.reduced ? 0 : Math.sin(cues.time * 0.7 + phase) * 0.08;
  switch (situation) {
    case "impact":
      return { eyeOpen: 0.08, lookX: 0, lookY: -0.12, pupil: 0.85, mouthOpen: 0.22, smile: 0, cheek: 0.72, sway: 0 };
    case "grab": {
      const stretch = clamp(cues.stretch ?? 0, 0, 1);
      return { eyeOpen: 0.42 - stretch * 0.08, lookX: 0, lookY: 0.06, pupil: 0.9, mouthOpen: 1, smile: 0.08, cheek: 0.38 + stretch * 0.2, sway: 0 };
    }
    case "lift":
      return { eyeOpen: 1, lookX: lookWalkX, lookY: 0.22, pupil: 1.05, mouthOpen: 0.52, smile: 0.12, cheek: 0.1, sway };
    case "joy":
      return { eyeOpen: 0.96 - blink * 0.2, lookX: idleLook, lookY: 0.04, pupil: 1, mouthOpen: 0.16, smile: 1, cheek: 0.58, sway: sway * 0.4 };
    case "curious":
      return {
        eyeOpen: 1 - blink * 0.85,
        lookX: clamp(pointer?.x ?? idleLook, -1, 1),
        lookY: clamp(pointer?.y ?? 0.08, -0.6, 0.6),
        pupil: 1.08,
        mouthOpen: 0.12,
        smile: 0.42,
        cheek: 0.22,
        sway: sway * 0.3,
      };
    case "drowsy":
      return { eyeOpen: 0.3 - blink * 0.12, lookX: idleLook * 0.4, lookY: -0.18, pupil: 0.92, mouthOpen: 0.04, smile: 0.22, cheek: 0.08, sway: 0 };
    default:
      return {
        eyeOpen: cues.reduced ? 1 : 1 - 0.92 * blink,
        lookX: idleLook + lookWalkX * 0.7,
        lookY: walk ? 0.06 : 0,
        pupil: 1,
        mouthOpen: walk ? 0.14 : 0.08,
        smile: 0.55,
        cheek: 0.18,
        sway,
      };
  }
}

export function pickSituation(cues: FaceCues, joyUntil: number, lastActive: number): FaceSituation {
  if (cues.reduced) return "rest";
  if ((cues.impactAge ?? 99) < 0.16) return "impact";
  if (cues.grabbing) return "grab";
  if ((cues.vy ?? 0) > 0.18) return "lift";
  if (cues.time < joyUntil) return "joy";
  if (cues.pointer) return "curious";
  if (cues.time - lastActive > 7.5) return "drowsy";
  return "rest";
}

/** Keep the smile tube on the front of the drop. */
export function mouthCurveY(x: number, restY: number, pose: Pick<FacePose, "smile" | "mouthOpen">): number {
  const t = x / 0.0065;
  const y = restY + pose.smile * 0.0048 * t * t + pose.mouthOpen * 0.0036 * Math.max(0, 1 - Math.abs(t));
  return Math.min(-0.0022, Math.max(-0.0125, y));
}

export function expressionBoard(time = 1.2): Record<FaceSituation, FacePose> {
  const rest: FaceCues = { time, grabbing: false, reduced: false };
  return {
    impact: situationPose("impact", { ...rest, impactAge: 0 }),
    grab: situationPose("grab", { ...rest, grabbing: true, stretch: 0.5 }),
    lift: situationPose("lift", { ...rest, vy: 0.4 }),
    joy: situationPose("joy", rest),
    curious: situationPose("curious", { ...rest, pointer: { x: 0.6, y: 0.2 } }),
    rest: situationPose("rest", rest),
    drowsy: situationPose("drowsy", rest),
  };
}

export class FaceController {
  pose: FacePose = { ...REST_POSE };
  situation: FaceSituation = "rest";
  readonly phase: number;
  private holdUntil = 0;
  private joyUntil = 0;
  private lastActive: number | null = null;
  private lastStepTime = -1;
  private wasGrabbing = false;

  constructor(id: string) {
    this.phase = hashPhase(id);
  }

  step(cues: FaceCues, dt: number): FacePose {
    if (cues.reduced) {
      this.situation = "rest";
      this.pose = situationPose("rest", cues, this.phase);
      this.wasGrabbing = cues.grabbing;
      this.lastStepTime = cues.time;
      return this.pose;
    }
    const rewind = this.lastStepTime >= 0 && cues.time + 1e-6 < this.lastStepTime;
    if (rewind) {
      this.joyUntil = 0;
      this.holdUntil = 0;
      this.lastActive = cues.time;
      this.wasGrabbing = cues.grabbing;
    } else {
      if (this.lastActive === null) this.lastActive = cues.time;
      const active = cues.grabbing || cues.walking === true || !!cues.pointer || (cues.impactAge ?? 99) < 0.2;
      if (active) this.lastActive = cues.time;
      if (this.wasGrabbing && !cues.grabbing) this.joyUntil = cues.time + 0.85;
      this.wasGrabbing = cues.grabbing;
    }

    const next = pickSituation(cues, this.joyUntil, this.lastActive ?? cues.time);
    if (rewind || RANK[next] < RANK[this.situation] || cues.time >= this.holdUntil) {
      this.situation = next;
      this.holdUntil = cues.time + HOLD[next];
    }

    const target = situationPose(this.situation, cues, this.phase);
    if (rewind) {
      this.pose = { ...target };
      this.lastStepTime = cues.time;
      return this.pose;
    }
    const rate = this.situation === "impact" ? 28 : 12;
    const k = 1 - Math.exp(-rate * Math.max(0, dt));
    this.pose = {
      eyeOpen: lerp(this.pose.eyeOpen, target.eyeOpen, k),
      lookX: lerp(this.pose.lookX, target.lookX, k),
      lookY: lerp(this.pose.lookY, target.lookY, k),
      pupil: lerp(this.pose.pupil, target.pupil, k),
      mouthOpen: lerp(this.pose.mouthOpen, target.mouthOpen, k),
      smile: lerp(this.pose.smile, target.smile, k),
      cheek: lerp(this.pose.cheek, target.cheek, k),
      sway: lerp(this.pose.sway, target.sway, k),
    };
    this.lastStepTime = cues.time;
    return this.pose;
  }
}
