import { checkAbort } from "./abort.ts";

export type Vector3Tuple = [number, number, number];
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type RecordedCommandIntent = {
  type: "command";
  command: { type: string; [key: string]: JsonValue };
  /** Optional in v1 for compatibility. New recordings freeze effective targets before mutation. */
  selection?: string[];
};
export type RecordedIntent =
  | { type: "grab-start"; objectId: string; localPoint: Vector3Tuple; target: Vector3Tuple }
  | { type: "grab-move"; objectId: string; target: Vector3Tuple }
  | { type: "grab-end"; objectId: string }
  | { type: "walk"; objectId: string; x: number; z: number; running?: boolean; active?: boolean }
  | { type: "jump"; objectId: string }
  | { type: "bounce"; objectId: string }
  | RecordedCommandIntent;
export interface TimedIntent {
  atMs: number;
  intent: RecordedIntent;
}
export interface RecordedClip<Scene = unknown> {
  format: "jelly-clip";
  version: 1;
  scene: Scene;
  durationMs: number;
  sampleHz: number;
  events: TimedIntent[];
  /** Free simulation is never labelled a perfect loop. */
  loop: false;
}

const MAX_DURATION_MS = 120_000;
const MAX_EVENTS = 50_000;
const MAX_CLIP_BYTES = 32 * 1024 * 1024;

function isJson(value: unknown, depth = 0): value is JsonValue {
  if (depth > 24) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((item) => isJson(item, depth + 1));
  return (
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.values(value).every((item) => isJson(item, depth + 1))
  );
}

function isVector(value: unknown): value is Vector3Tuple {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((item) => typeof item === "number" && Number.isFinite(item))
  );
}

function validIntent(value: unknown): value is RecordedIntent {
  if (!value || typeof value !== "object") return false;
  const intent = value as Record<string, unknown>;
  if (intent.type === "command") {
    return (
      isJson(intent.command) &&
      !!intent.command &&
      typeof intent.command === "object" &&
      !Array.isArray(intent.command) &&
      typeof intent.command.type === "string" &&
      intent.command.type.length > 0 &&
      (intent.selection === undefined ||
        (Array.isArray(intent.selection) &&
          intent.selection.length <= 128 &&
          intent.selection.every((id) => typeof id === "string" && id.length > 0 && id.length <= 256) &&
          new Set(intent.selection).size === intent.selection.length))
    );
  }
  if (typeof intent.objectId !== "string" || !intent.objectId || intent.objectId.length > 256) return false;
  if (intent.type === "grab-start") return isVector(intent.localPoint) && isVector(intent.target);
  if (intent.type === "grab-move") return isVector(intent.target);
  if (intent.type === "walk") {
    return (
      typeof intent.x === "number" &&
      Number.isFinite(intent.x) &&
      typeof intent.z === "number" &&
      Number.isFinite(intent.z) &&
      Math.hypot(intent.x, intent.z) <= 1.01 &&
      (intent.running === undefined || typeof intent.running === "boolean") &&
      (intent.active === undefined || typeof intent.active === "boolean")
    );
  }
  if (intent.type === "jump" || intent.type === "bounce") return true;
  return intent.type === "grab-end";
}

function assertTimestamp(atMs: number): void {
  if (!Number.isFinite(atMs) || atMs < 0 || atMs > MAX_DURATION_MS)
    throw new Error("Recording time must be between 0 and 120 seconds");
}

/** Times are elapsed clip milliseconds, anchors are object-local, targets are world-space. */
export class GestureRecorder<Scene> {
  private readonly scene: Scene;
  private readonly sampleHz: number;
  private events: TimedIntent[] = [];
  private pendingMove: TimedIntent | null = null;
  private activeObject: string | null = null;
  private lastWalk: Extract<RecordedIntent, { type: "walk" }> | null = null;
  private lastInputMs = 0;
  private finished = false;

  constructor(scene: Scene, sampleHz = 60) {
    if (!Number.isFinite(sampleHz) || sampleHz < 1 || sampleHz > 120)
      throw new Error("Invalid gesture sample frequency");
    if (!isJson(scene)) throw new Error("Recording scene must be portable JSON data");
    this.scene = structuredClone(scene);
    this.sampleHz = sampleHz;
  }

  record(intent: RecordedIntent, atMs: number): void {
    if (this.finished) throw new Error("Recording has finished");
    assertTimestamp(atMs);
    if (atMs < this.lastInputMs) throw new Error("Recording timestamps must be monotonic");
    if (!validIntent(intent)) throw new Error("Invalid recorded intent");
    if (intent.type === "grab-start" && this.activeObject) throw new Error("A gesture is already active");
    if ((intent.type === "grab-move" || intent.type === "grab-end") && this.activeObject !== intent.objectId) {
      throw new Error("Gesture does not target the active object");
    }
    this.lastInputMs = atMs;
    const event = { atMs, intent: structuredClone(intent) };
    if (intent.type === "walk") {
      if (
        this.lastWalk &&
        intent.objectId === this.lastWalk.objectId &&
        intent.x === this.lastWalk.x &&
        intent.z === this.lastWalk.z &&
        !!intent.running === !!this.lastWalk.running &&
        (intent.active !== false) === (this.lastWalk.active !== false)
      )
        return;
      this.flushMove();
      this.append(event);
      this.lastWalk = { ...intent };
      return;
    }
    if (intent.type === "grab-move") {
      if (
        this.pendingMove &&
        Math.floor((this.pendingMove.atMs * this.sampleHz) / 1000) !== Math.floor((atMs * this.sampleHz) / 1000)
      ) {
        this.flushMove();
      }
      this.pendingMove = event;
      return;
    }
    this.flushMove();
    this.append(event);
    if (intent.type === "grab-start") this.activeObject = intent.objectId;
    if (intent.type === "grab-end") this.activeObject = null;
  }

  finish(durationMs = this.lastInputMs): RecordedClip<Scene> {
    if (this.finished) throw new Error("Recording has finished");
    assertTimestamp(durationMs);
    if (durationMs < this.lastInputMs) throw new Error("Duration precedes the final gesture");
    this.flushMove();
    if (this.activeObject) this.append({ atMs: durationMs, intent: { type: "grab-end", objectId: this.activeObject } });
    this.activeObject = null;
    this.finished = true;
    return {
      format: "jelly-clip",
      version: 1,
      scene: structuredClone(this.scene),
      durationMs,
      sampleHz: this.sampleHz,
      events: structuredClone(this.events),
      loop: false,
    };
  }

  private append(event: TimedIntent): void {
    if (this.events.length >= MAX_EVENTS) throw new Error("Recording event limit reached");
    this.events.push(event);
  }
  private flushMove(): void {
    if (this.pendingMove) {
      this.append(this.pendingMove);
      this.pendingMove = null;
    }
  }
}

/** Scene validation is delegated to the versioned application document codec. */
export function parseClip<Scene = unknown>(json: string, parseScene?: (scene: unknown) => Scene): RecordedClip<Scene> {
  if (json.length > MAX_CLIP_BYTES) throw new Error("Recording file is too large");
  const clip = JSON.parse(json) as RecordedClip<unknown>;
  if (!clip || clip.format !== "jelly-clip" || clip.version !== 1 || clip.loop !== false)
    throw new Error("Unsupported recording format/version");
  assertTimestamp(clip.durationMs);
  if (
    !Number.isFinite(clip.sampleHz) ||
    clip.sampleHz < 1 ||
    clip.sampleHz > 120 ||
    !Array.isArray(clip.events) ||
    clip.events.length > MAX_EVENTS ||
    !isJson(clip.scene)
  )
    throw new Error("Invalid recording data");
  let previous = 0;
  let active: string | null = null;
  for (const event of clip.events) {
    if (
      !event ||
      !Number.isFinite(event.atMs) ||
      event.atMs < previous ||
      event.atMs > clip.durationMs ||
      !validIntent(event.intent)
    ) {
      throw new Error("Invalid recording event");
    }
    const intent = event.intent;
    if (intent.type === "grab-start") {
      if (active) throw new Error("Overlapping recorded grabs");
      active = intent.objectId;
    } else if (intent.type === "grab-move" || intent.type === "grab-end") {
      if (active !== intent.objectId) throw new Error("Unpaired recorded grab");
      if (intent.type === "grab-end") active = null;
    }
    previous = event.atMs;
  }
  if (active) throw new Error("Unclosed recorded grab");
  return { ...clip, scene: parseScene ? parseScene(clip.scene) : (clip.scene as Scene) };
}

export function serializeClip<Scene>(clip: RecordedClip<Scene>): string {
  const json = JSON.stringify(clip);
  parseClip(json);
  return json;
}

export interface ReplayAdapter {
  apply(intent: RecordedIntent): void | Promise<void>;
  /** Advance by exactly this many seconds; do not drop wall-clock backlog. */
  step(seconds: number): void | Promise<void>;
}

/** Fixed simulation ticks + event boundaries. Seeking backwards requires a newly prepared engine. */
export class ReplayClock {
  private readonly clip: RecordedClip;
  private readonly adapter: ReplayAdapter;
  private readonly stepMs: number;
  private cursor = 0;
  private elapsed = 0;
  private active: { objectId: string; atMs: number; target: Vector3Tuple } | null = null;
  private advancing = false;

  constructor(clip: RecordedClip, adapter: ReplayAdapter, stepHz = 240) {
    if (!Number.isFinite(stepHz) || stepHz < 1 || stepHz > 1000) throw new Error("Invalid simulation frequency");
    this.clip = parseClip(serializeClip(clip));
    this.adapter = adapter;
    this.stepMs = 1000 / stepHz;
  }

  get elapsedMs(): number {
    return this.elapsed;
  }
  get complete(): boolean {
    return this.elapsed >= this.clip.durationMs && this.cursor >= this.clip.events.length;
  }

  async advanceTo(targetMs: number, signal = new AbortController().signal): Promise<void> {
    if (!Number.isFinite(targetMs) || targetMs < this.elapsed - 1e-7) {
      throw new Error("Replay target is outside the forward timeline");
    }
    if (targetMs > this.clip.durationMs) targetMs = this.clip.durationMs;
    if (this.advancing) throw new Error("Replay is already advancing");
    this.advancing = true;
    try {
      while (true) {
        checkAbort(signal);
        while (this.cursor < this.clip.events.length && this.clip.events[this.cursor].atMs <= this.elapsed + 1e-7) {
          const event = this.clip.events[this.cursor++];
          await this.adapter.apply(structuredClone(event.intent));
          if (event.intent.type === "grab-start" || event.intent.type === "grab-move") {
            this.active = { objectId: event.intent.objectId, atMs: event.atMs, target: [...event.intent.target] };
          } else if (event.intent.type === "grab-end") this.active = null;
          checkAbort(signal);
        }
        if (this.elapsed >= targetMs - 1e-7) {
          this.elapsed = targetMs;
          break;
        }
        const nextEvent = this.clip.events[this.cursor]?.atMs ?? Infinity;
        const nextTick = (Math.floor((this.elapsed + 1e-7) / this.stepMs) + 1) * this.stepMs;
        const next = Math.min(targetMs, nextEvent, nextTick);
        await this.interpolateGrab(next);
        checkAbort(signal);
        await this.adapter.step((next - this.elapsed) / 1000);
        this.elapsed = next;
      }
    } finally {
      this.advancing = false;
    }
  }

  private async interpolateGrab(atMs: number): Promise<void> {
    if (!this.active) return;
    for (let i = this.cursor; i < this.clip.events.length; i += 1) {
      const event = this.clip.events[i];
      const intent = event.intent;
      if (intent.type === "grab-end" || intent.type === "grab-start") return;
      if (intent.type !== "grab-move" || intent.objectId !== this.active.objectId) continue;
      const alpha = Math.min(1, Math.max(0, (atMs - this.active.atMs) / (event.atMs - this.active.atMs || 1)));
      await this.adapter.apply({
        type: "grab-move",
        objectId: this.active.objectId,
        target: this.active.target.map((value, axis) => value + (intent.target[axis] - value) * alpha) as Vector3Tuple,
      });
      return;
    }
  }
}
