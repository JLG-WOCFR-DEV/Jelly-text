import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CAMERA } from "./constants.ts";
import { normalizeChar } from "./sdf/glyphs.ts";
import { raycastField, type BodySample, type Tether } from "./sdf/field.ts";
import { raycastSolid, type SolidBody } from "./physics/solids.ts";
import type { GrabState } from "./physics/world.ts";
import type { InteractionMode } from "./app/types.ts";
import { exploreConsumes, exploreKey, type ExploreInput } from "./explore.ts";

type PointerSample = { t: number; x: number; y: number; z: number };
type PendingPointer = {
  decoration?: string;
  id: number;
  clientX: number;
  clientY: number;
  atMs: number;
  additive: boolean;
  precise: boolean;
  hit: { x: number; y: number; z: number; nearest: number; solidId?: string } | null;
  controlsEnabled: boolean;
};
type GesturePhase = "rest" | "candidate" | "lift" | "admitting" | "active";
const THROW_MEMORY_MS = 80;
/** Holding still this long before dragging lifts the object for precise placement instead of a throw. */
export const LONG_PRESS_MS = 380;

function isThenable<T>(value: unknown): value is PromiseLike<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "then" in value &&
    typeof (value as PromiseLike<T>).then === "function"
  );
}

function isHtmlInput(editor: Element | null): editor is HTMLInputElement {
  if (!editor) return false;
  const Input = globalThis.HTMLInputElement;
  if (typeof Input !== "function") return editor.tagName === "INPUT";
  return editor instanceof Input;
}

function emptySceneCaptureShortcut(editor: Element | null, event: KeyboardEvent): boolean {
  return (
    isHtmlInput(editor) &&
    editor.dataset.jellyTextCapture === "true" &&
    editor.value === "" &&
    (event.key === "Backspace" || event.key === "Escape")
  );
}

function keyboardCandidates(event: KeyboardEvent): unknown[] {
  return [event.target, document.activeElement, ...(event.composedPath?.() ?? [])];
}

/** Fields keep native editing; empty type-capture Backspace/Escape stay scene shortcuts. */
export function editableKeyboardContext(event: KeyboardEvent): boolean {
  const candidates = keyboardCandidates(event);
  for (const candidate of candidates) {
    if (!(candidate instanceof Element)) continue;
    if (emptySceneCaptureShortcut(candidate.closest("input,textarea,select,[contenteditable]"), event)) return false;
  }
  for (const candidate of candidates) {
    if (!(candidate instanceof Element)) continue;
    if (candidate.closest("input,textarea,select,[contenteditable]")) return true;
  }
  return false;
}

function nodeHidden(node: Element): boolean {
  if (node.hasAttribute("hidden")) return true;
  return "hidden" in node && (node as HTMLElement).hidden === true;
}

function ancestorOpenMenu(node: Element): boolean {
  let current: Element | null = node;
  while (current) {
    if (current.getAttribute("role") === "menu" && !nodeHidden(current)) return true;
    current = current.parentElement;
  }
  return false;
}

/** A visible menu popup owns Escape. Query covers a menu left open after focus falls to the page. */
export function openMenuOwnsEscape(event: KeyboardEvent): boolean {
  const query = typeof document.querySelectorAll === "function" ? document.querySelectorAll.bind(document) : null;
  if (query) {
    for (const node of query('[role="menu"]')) {
      if (node instanceof Element && !nodeHidden(node)) return true;
    }
  }
  for (const candidate of keyboardCandidates(event)) {
    if (candidate instanceof Element && ancestorOpenMenu(candidate)) return true;
  }
  return false;
}

/** Arrow and ZQSD keys stay with the scene unless a field or a control that navigates with them has focus. */
export function movementKeyOwned(event: KeyboardEvent): boolean {
  if (editableKeyboardContext(event)) return true;
  for (const candidate of keyboardCandidates(event)) {
    if (
      candidate instanceof Element &&
      candidate.closest(
        '[role="slider"],[role="menu"],[role="menuitem"],[role="radiogroup"],[role="radio"],[role="listbox"],[role="option"],[role="tablist"],[role="tab"],[role="dialog"]',
      )
    )
      return true;
  }
  return false;
}

/** Chrome and dialogs own keys; empty type-capture Backspace/Escape stay scene shortcuts. */
export function protectedKeyboardContext(event: KeyboardEvent): boolean {
  const candidates = keyboardCandidates(event);
  for (const candidate of candidates) {
    if (!(candidate instanceof Element)) continue;
    if (emptySceneCaptureShortcut(candidate.closest("input,textarea,select,[contenteditable]"), event)) return false;
  }
  if (editableKeyboardContext(event)) return true;
  for (const candidate of candidates) {
    if (!(candidate instanceof Element)) continue;
    if (candidate.closest('button,a[href],[role="button"],[role="dialog"],[data-jelly-ui]')) return true;
  }
  return false;
}

export class PlayInput {
  typed: ((char: string) => void) | null = null;
  slurp: (() => void) | null = null;
  onEscape: (() => void) | null = null;
  undo: (() => void) | null = null;
  redo: (() => void) | null = null;
  onSelect: ((id: number | null, additive: boolean, objectId?: string | null) => void) | null = null;
  /** A press and release on a jelly body without travel, whether or not a grab was admitted. */
  onTap: ((id: number) => void) | null = null;
  pickDecoration: ((raycaster: THREE.Raycaster) => string | null) | null = null;
  /**
   * The game bends what the camera shows (graphics/world-bend.ts): casts a pointer ray against the true world
   * for what it shows on screen. Unset, rays are cast as they are.
   */
  bend: (<T extends { z: number }>(ray: THREE.Ray, pick: (ray: THREE.Ray) => T | null) => T | null) | null = null;
  private seen<T extends { z: number }>(pick: (ray: THREE.Ray) => T | null): T | null {
    return this.bend ? this.bend(this.raycaster.ray, pick) : pick(this.raycaster.ray);
  }
  onDecorationTap: ((id: string) => void) | null = null;
  onBounce: (() => void) | null = null;
  explore: ExploreInput | null = null;
  /** `precise` is a lift for placement (long press or Alt) rather than a grab that can be thrown. */
  onGrabBegin:
    | ((id: number, x: number, y: number, z: number, precise: boolean) => boolean | void | Promise<boolean | void>)
    | null = null;
  /** A movement key pressed outside Incarner. Returns true once the scene has entered Incarner. */
  onExploreKey: (() => boolean) | null = null;
  /** A press on a shape while embodying: leave Incarner, then the press continues as a touch. */
  onExploreTouch: (() => void) | null = null;
  /** Desktop right click on a shape or an obstacle: its object, or null for the background, and the screen point. */
  onContextPick:
    | ((pick: { bodyId: number | null; solidId: string | null }, clientX: number, clientY: number) => void)
    | null = null;
  onGrabEnd: ((cancelled: boolean) => void) | null = null;
  onDragMove: ((id: number, delta: readonly [number, number, number]) => void) | null = null;
  mode: InteractionMode = "move";

  grab: GrabState | null = null;
  hoverNdc: { x: number; y: number } | null = null;
  readonly controls: OrbitControls;
  private readonly canvas: HTMLCanvasElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly plane = new THREE.Plane();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private history: PointerSample[] = [];
  private lastMotionAt = 0;
  private pending: PendingPointer | null = null;
  private liftTimer: ReturnType<typeof setTimeout> | null = null;
  private admitToken = 0;
  private admitting = false;
  private bodies: () => readonly BodySample[] = () => [];
  private tethers: () => readonly Tether[] = () => [];
  private solids: () => readonly SolidBody[] = () => [];

  constructor(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
    this.camera = camera;
    this.canvas = canvas;
    this.controls = new OrbitControls(camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = CAMERA.minDistance;
    this.controls.maxDistance = CAMERA.maxDistance;
    this.controls.minPolarAngle = 0.55;
    this.controls.maxPolarAngle = 1.38;
    this.controls.target.set(0, 0.034, 0);
    this.controls.saveState();

    canvas.addEventListener("pointerdown", this.onPointerDown, { capture: true });
    canvas.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerCancel);
    canvas.addEventListener("pointerleave", this.onPointerLeave);
    canvas.addEventListener("lostpointercapture", this.onPointerCancel);
    window.addEventListener("blur", this.onWindowBlur);
    window.addEventListener("keydown", this.onKeyDown, { capture: true });
    window.addEventListener("keyup", this.onKeyUp, { capture: true });
  }

  setFieldSource(
    bodies: () => readonly BodySample[],
    tethers: () => readonly Tether[],
    solids: () => readonly SolidBody[] = () => [],
  ): void {
    this.bodies = bodies;
    this.tethers = tethers;
    this.solids = solids;
  }

  get pickedSolidId(): string | null {
    return this.pending?.hit?.solidId ?? null;
  }

  setMode(mode: InteractionMode): void {
    this.finishPointer(true);
    this.mode = mode;
    this.canvas.dataset.tool = mode;
    this.paintGesture();
  }

  /** Hit held inside the 3 px deadzone, before a grab or a move owns the pointer. */
  pressedBody(): { id: number; x: number; y: number; z: number } | null {
    const hit = this.pending?.hit;
    if (!hit || this.grab || hit.nearest < 0 || hit.solidId) return null;
    return { id: hit.nearest, x: hit.x, y: hit.y, z: hit.z };
  }

  /** True from the object click through admission, including the 3 px deadzone. */
  ownsPointer(bodyId?: number): boolean {
    if (!this.pending) return false;
    if (bodyId === undefined) return true;
    if (this.grab) return this.grab.bodyId === bodyId;
    return this.pending.hit?.nearest === bodyId;
  }

  /** Bumps on each grab attempt and on pointer end. Stale waiters must not reuse this. */
  admissionGeneration(): number {
    return this.admitToken;
  }

  /** True only while this admission generation still owns the pointer. */
  ownsAdmission(generation: number, bodyId?: number): boolean {
    return this.admitToken === generation && this.ownsPointer(bodyId);
  }

  gesturePhase(): GesturePhase {
    if (this.grab && this.admitting) return "admitting";
    if (this.grab) return "active";
    if (this.pending?.precise && this.pending.hit) return "lift";
    if (this.pending) return "candidate";
    return "rest";
  }

  private paintGesture(): void {
    this.canvas.dataset.gesture = this.gesturePhase();
  }

  follow(x: number, y: number, z: number): void {
    if (this.grab) return;
    const target = this.controls.target;
    const desiredY = Math.max(0.02, y);
    const dx = x - target.x;
    const dy = desiredY - target.y;
    const dz = z - target.z;
    const k = 0.08;
    target.x += dx * k;
    target.y += dy * k;
    target.z += dz * k;
    this.camera.position.x += dx * k;
    this.camera.position.y += dy * k;
    this.camera.position.z += dz * k;
    const lag = desiredY - target.y;
    if (Math.abs(lag) > 0.07) {
      const correction = lag - Math.sign(lag) * 0.07;
      target.y += correction;
      this.camera.position.y += correction;
    }
    // A portrait framing cannot contain a climbing body and the apex of its jump.
    const ox = this.camera.position.x - target.x,
      oy = this.camera.position.y - target.y,
      oz = this.camera.position.z - target.z;
    const distance = Math.hypot(ox, oy, oz);
    if (distance > 1e-6 && distance < 0.5)
      this.camera.position.set(
        target.x + (ox * 0.5) / distance,
        target.y + (oy * 0.5) / distance,
        target.z + (oz * 0.5) / distance,
      );
    if (this.camera.position.y < 0.08) this.camera.position.y = 0.08;
  }

  update(): void {
    if (this.grab && this.history.length && performance.now() - this.lastMotionAt > THROW_MEMORY_MS)
      this.grab.velX = this.grab.velY = this.grab.velZ = 0;
    if (!this.grab) {
      this.controls.update();
    }
  }

  escape(): void {
    if (this.pending || this.grab) this.finishPointer(true);
    else this.onEscape?.();
  }

  dispose(): void {
    this.finishPointer(true);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown, { capture: true });
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.canvas.removeEventListener("lostpointercapture", this.onPointerCancel);
    window.removeEventListener("blur", this.onWindowBlur);
    window.removeEventListener("keydown", this.onKeyDown, { capture: true });
    window.removeEventListener("keyup", this.onKeyUp, { capture: true });
    this.controls.dispose();
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.defaultPrevented || event.button !== 0 || event.isPrimary === false || this.pending) return;
    this.setNdc(event);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.seen(({ origin: o, direction: d }) =>
      raycastField(o.x, o.y, o.z, d.x, d.y, d.z, this.bodies(), this.tethers(), this.camera.far),
    );
    const solid = !hit
      ? this.seen(({ origin: o, direction: d }) =>
          raycastSolid(o.x, o.y, o.z, d.x, d.y, d.z, this.solids(), this.camera.far),
        )
      : null;
    this.origin.copy(this.raycaster.ray.origin);
    this.dir.copy(this.raycaster.ray.direction);
    const picked = hit
      ? { ...hit }
      : solid
        ? { x: solid.x, y: solid.y, z: solid.z, nearest: -1, solidId: solid.id }
        : null;
    const decoration = !picked ? this.pickDecoration?.(this.raycaster) : null;
    this.canvas.dataset.hit = decoration ?? (picked ? (picked.solidId ?? String(picked.nearest)) : "miss");
    // Touching a shape while embodying hands the pointer back to the touch tool.
    if (picked && this.mode === "explore" && this.onExploreTouch) this.onExploreTouch();
    this.pending = {
      decoration: decoration ?? undefined,
      id: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      atMs: event.timeStamp,
      additive: event.shiftKey,
      precise: !!event.altKey,
      hit: picked,
      controlsEnabled: this.controls.enabled,
    };
    this.paintGesture();
    if (decoration) {
      this.controls.enabled = false;
      event.preventDefault();
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        /* synthetic pointer */
      }
      return;
    }
    if (!picked || this.mode === "explore") return;
    const pending = this.pending;
    this.liftTimer = setTimeout(() => {
      this.liftTimer = null;
      if (this.pending !== pending || this.grab) return;
      pending.precise = true;
      this.paintGesture();
    }, LONG_PRESS_MS);
    // Capture runs before OrbitControls' bubble listener. Disabling controls here
    // gives the object ownership without preventing unrelated canvas listeners.
    this.controls.enabled = false;
    event.preventDefault();
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      /* no capture on synthetic events */
    }
    this.plane.setFromNormalAndCoplanarPoint(
      this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(-1).normalize(),
      new THREE.Vector3(picked.x, picked.y, picked.z),
    );
  };

  private onContextMenu = (event: MouseEvent): void => {
    if (!this.onContextPick) return;
    // A touch long press also fires contextmenu: it belongs to the lift, not to the colour menu.
    event.preventDefault();
    if (this.pending || this.grab) return;
    this.setNdc(event);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.seen(({ origin: o, direction: d }) =>
      raycastField(o.x, o.y, o.z, d.x, d.y, d.z, this.bodies(), this.tethers(), this.camera.far),
    );
    const solid = !hit
      ? this.seen(({ origin: o, direction: d }) =>
          raycastSolid(o.x, o.y, o.z, d.x, d.y, d.z, this.solids(), this.camera.far),
        )
      : null;
    this.onContextPick(
      { bodyId: hit && hit.nearest >= 0 ? hit.nearest : null, solidId: solid?.id ?? null },
      event.clientX,
      event.clientY,
    );
  };

  private onPointerLeave = (): void => {
    this.hoverNdc = null;
  };

  private trackHover(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const right = rect.left + rect.width;
    const bottom = rect.top + rect.height;
    if (event.clientX < rect.left || event.clientX > right || event.clientY < rect.top || event.clientY > bottom) {
      this.hoverNdc = null;
      return;
    }
    this.setNdc(event);
    this.hoverNdc = { x: this.ndc.x, y: this.ndc.y };
  }

  private onPointerMove = (event: PointerEvent): void => {
    this.trackHover(event);
    const pending = this.pending;
    if (!pending || pending.id !== event.pointerId || !pending.hit) return;
    if (!this.grab) {
      if (Math.hypot(event.clientX - pending.clientX, event.clientY - pending.clientY) < 3) return;
      const hit = pending.hit;
      this.grab = { bodyId: hit.nearest, targetX: hit.x, targetY: hit.y, targetZ: hit.z, velX: 0, velY: 0, velZ: 0 };
      this.history = [{ t: pending.atMs, x: hit.x, y: Math.max(0.01, hit.y), z: hit.z }];
      this.lastMotionAt = pending.atMs;
      // Admission may await the app queue. Keep this point, and every later
      // point while waiting, instead of restarting at the original hit.
      this.trackPointer(event, pending);
      const token = ++this.admitToken;
      this.clearLift();
      const admitted = this.onGrabBegin?.(
        hit.nearest,
        hit.x,
        hit.y,
        hit.z,
        pending.precise || event.timeStamp - pending.atMs >= LONG_PRESS_MS,
      );
      if (admitted === false) {
        this.grab = null;
        this.finishPointer(true);
        return;
      }
      if (isThenable(admitted)) {
        this.admitting = true;
        this.paintGesture();
        void Promise.resolve(admitted).then(
          (ok) => this.finishAdmission(token, pending, ok !== false),
          () => this.finishAdmission(token, pending, false),
        );
        return;
      }
      // Begin the checkpoint before selection queues an application command.
      this.onSelect?.(hit.nearest, pending.additive);
      this.paintGesture();
    } else this.trackPointer(event, pending);
    if (this.admitting) return;
    this.emitDrag(pending);
  };

  private onPointerUp = (event: PointerEvent): void => {
    const pending = this.pending;
    if (!pending || pending.id !== event.pointerId) return;
    const still = Math.hypot(event.clientX - pending.clientX, event.clientY - pending.clientY) < 3;
    if (pending.decoration) {
      const id = pending.decoration;
      this.finishPointer(false);
      if (still) this.onDecorationTap?.(id);
      return;
    }
    // The up event can carry the last turn of a flick, even when no move was
    // dispatched at that point. A held-still release must also age momentum.
    if (this.grab && !this.admitting) {
      this.trackPointer(event, pending);
      this.emitDrag(pending);
    }
    if (!this.grab && still)
      this.onSelect?.(
        pending.hit?.solidId ? null : (pending.hit?.nearest ?? null),
        pending.additive,
        pending.hit?.solidId ?? null,
      );
    const tapped =
      !this.grab &&
      still &&
      !pending.hit?.solidId &&
      typeof pending.hit?.nearest === "number" &&
      pending.hit.nearest >= 0
        ? pending.hit.nearest
        : null;
    this.finishPointer(this.admitting);
    if (tapped !== null) this.onTap?.(tapped);
  };
  private onPointerCancel = (event: PointerEvent): void => {
    if (this.pending?.id === event.pointerId) this.finishPointer(true);
  };
  private onKeyUp = (event: KeyboardEvent): void => {
    this.explore?.up(event);
  };

  private onWindowBlur = (): void => {
    this.hoverNdc = null;
    this.explore?.clear();
    this.finishPointer(true);
    if (this.mode === "explore") this.onEscape?.();
  };
  private finishAdmission(token: number, pending: PendingPointer, ok: boolean): void {
    if (this.admitToken !== token || this.pending !== pending || !this.grab) return;
    this.admitting = false;
    if (!ok) {
      this.finishPointer(true);
      return;
    }
    if (pending.hit)
      this.onSelect?.(pending.hit.solidId ? null : pending.hit.nearest, pending.additive, pending.hit.solidId ?? null);
    this.paintGesture();
    this.emitDrag(pending);
  }

  private trackPointer(event: PointerEvent, pending: PendingPointer): void {
    if (!this.grab || !pending.hit) return;
    this.setNdc(event);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    // The grabbed body is drawn lower than it is: the ray is lifted by the drop at its depth.
    {
      const z = this.grab.targetZ;
      this.seen(() => ({ z }));
    }
    if (!this.raycaster.ray.intersectPlane(this.plane, this.hit)) return;
    const now = event.timeStamp;
    this.grab.targetX = this.hit.x;
    this.grab.targetY = Math.max(0.01, this.hit.y);
    this.grab.targetZ = this.hit.z;
    const sample = { t: now, x: this.grab.targetX, y: this.grab.targetY, z: this.grab.targetZ };
    const last = this.history.at(-1),
      before = this.history.at(-2);
    const moving = !last || Math.hypot(sample.x - last.x, sample.y - last.y, sample.z - last.z) > 0.00001;
    if (moving) {
      if (last && now - this.lastMotionAt > THROW_MEMORY_MS) this.history = [last];
      this.lastMotionAt = now;
    }
    if (last && before) {
      const dx = sample.x - last.x,
        dy = sample.y - last.y,
        dz = sample.z - last.z;
      // A new stroke owns the throw. Averaging it with the outward swing can
      // cancel a return stroke or send the body in the opposite direction.
      if (
        Math.hypot(dx, dy, dz) > 0.0001 &&
        dx * (last.x - before.x) + dy * (last.y - before.y) + dz * (last.z - before.z) < 0
      )
        this.history = [last];
    }
    this.history.push(sample);
    // Keep one boundary point before the window: low-frequency input still
    // supplies a useful velocity, instead of being mistaken for a stopped hand.
    while (this.history.length > 2 && (now - this.history[1]!.t > THROW_MEMORY_MS || this.history.length > 16))
      this.history.shift();
    if (now - this.lastMotionAt > THROW_MEMORY_MS) {
      this.grab.velX = this.grab.velY = this.grab.velZ = 0;
      return;
    }
    const first = this.history[0] ?? sample;
    const dt = Math.max(0.008, (now - first.t) / 1000);
    const clampVelocity = (v: number) => Math.max(-1.5, Math.min(1.5, v));
    this.grab.velX = clampVelocity((sample.x - first.x) / dt);
    this.grab.velY = clampVelocity((sample.y - first.y) / dt);
    this.grab.velZ = clampVelocity((sample.z - first.z) / dt);
  }

  private emitDrag(pending: PendingPointer): void {
    if (!this.grab || !pending.hit || this.admitting) return;
    this.onDragMove?.(this.grab.bodyId, [
      this.grab.targetX - pending.hit.x,
      this.grab.targetY - pending.hit.y,
      this.grab.targetZ - pending.hit.z,
    ]);
  }

  private clearLift(): void {
    if (this.liftTimer !== null) {
      clearTimeout(this.liftTimer);
      this.liftTimer = null;
    }
  }

  private finishPointer(cancelled: boolean): void {
    const pending = this.pending;
    this.clearLift();
    // Invalidate first: a late admission must not open a transaction after release.
    this.admitToken += 1;
    this.admitting = false;
    this.pending = null;
    this.paintGesture();
    try {
      if (this.grab) this.onGrabEnd?.(cancelled);
    } finally {
      this.grab = null;
      this.history = [];
      this.paintGesture();
      if (pending) {
        this.controls.enabled = pending.controlsEnabled;
        try {
          if (this.canvas.hasPointerCapture(pending.id)) this.canvas.releasePointerCapture(pending.id);
        } catch {
          /* already released */
        }
      }
    }
  }

  /** Explorer still owns Escape while its canvas or toolbar command is focused. */
  private exploreCommandHasFocus(): boolean {
    if (this.mode !== "explore") return false;
    const active = document.activeElement;
    if (active === this.canvas) return true;
    return active instanceof Element && active.getAttribute("data-testid") === "tool-explore";
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    if (editableKeyboardContext(event)) {
      this.explore?.clear();
      return;
    }
    if (event.key === "Escape") {
      if (this.pending || this.grab) {
        event.preventDefault();
        this.finishPointer(true);
        return;
      }
      if (!this.exploreCommandHasFocus() && openMenuOwnsEscape(event)) return;
      if (this.onEscape) {
        event.preventDefault();
        this.onEscape();
      }
      return;
    }
    if (event.altKey) return;
    if (event.metaKey || event.ctrlKey) {
      if (event.key.toLowerCase() === "z") {
        const action = event.shiftKey ? this.redo : this.undo;
        if (action) {
          event.preventDefault();
          action();
        }
      }
      return;
    }
    if (this.mode !== "explore" && this.onBounce && (event.key === " " || event.key === "Spacebar") && !event.repeat) {
      if (protectedKeyboardContext(event)) return;
      event.preventDefault();
      this.onBounce();
      return;
    }
    if (this.mode === "explore" && this.explore && exploreConsumes(event)) {
      if (this.explore.down(event)) {
        event.preventDefault();
        return;
      }
    }
    // The keyboard plays straight away: a direction takes control of the mascot without a click.
    const direction = exploreKey(event.key);
    if (
      this.mode !== "explore" &&
      this.explore &&
      !event.repeat &&
      direction &&
      direction !== "jump" &&
      direction !== "run" &&
      direction !== "leave" &&
      !movementKeyOwned(event) &&
      this.onExploreKey?.() &&
      (this.mode as InteractionMode) === "explore"
    ) {
      if (this.explore.down(event)) event.preventDefault();
      return;
    }
    if (protectedKeyboardContext(event)) return;
    if (event.key === "Backspace") {
      if (this.slurp) {
        event.preventDefault();
        this.slurp();
      }
      return;
    }
    const char = normalizeChar(event.key);
    if (char && this.typed) {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && active.dataset.jellyTextCapture === "true") return;
      const target = event.target;
      const fromScene =
        target === this.canvas || target === document.body || target === document.documentElement || target === window;
      if (!fromScene) return;
      event.preventDefault();
      this.typed(char);
    }
  };

  private setNdc(event: PointerEvent | MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }
}
