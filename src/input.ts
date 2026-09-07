import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CAMERA } from "./constants.ts";
import { normalizeChar } from "./sdf/glyphs.ts";
import { raycastField, type BodySample, type Tether } from "./sdf/field.ts";
import type { GrabState } from "./physics/world.ts";

type PointerSample = { t: number; x: number; y: number; z: number };

export class PlayInput {
  flavorChanged: ((name: import("./flavors.ts").FlavorName) => void) | null = null;
  typed: ((char: string) => void) | null = null;
  slurp: (() => void) | null = null;
  reset: (() => void) | null = null;

  grab: GrabState | null = null;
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
  private bodies: () => readonly BodySample[] = () => [];
  private tethers: () => readonly Tether[] = () => [];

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

    canvas.addEventListener("pointerdown", this.onPointerDown, true);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("keydown", this.onKeyDown, true);
  }

  setFieldSource(
    bodies: () => readonly BodySample[],
    tethers: () => readonly Tether[],
  ): void {
    this.bodies = bodies;
    this.tethers = tethers;
  }

  follow(x: number, y: number, z: number): void {
    if (this.grab) {
      return;
    }
    const target = this.controls.target;
    target.x += (x - target.x) * 0.05;
    target.y += (y * 0.4 + 0.018 - target.y) * 0.05;
    target.z += (z - target.z) * 0.05;
  }

  resetView(): void {
    this.grab = null;
    this.controls.enabled = true;
    this.controls.reset();
    this.controls.update();
  }

  update(): void {
    if (!this.grab) {
      this.controls.update();
    }
  }

  dispose(): void {
    this.canvas.removeEventListener("pointerdown", this.onPointerDown, true);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    window.removeEventListener("keydown", this.onKeyDown, true);
    this.controls.dispose();
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    this.setNdc(event);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.origin.copy(this.raycaster.ray.origin);
    this.dir.copy(this.raycaster.ray.direction);
    const hit = raycastField(
      this.origin.x,
      this.origin.y,
      this.origin.z,
      this.dir.x,
      this.dir.y,
      this.dir.z,
      this.bodies(),
      this.tethers(),
    );
    this.canvas.dataset.hit = hit ? String(hit.nearest) : "miss";
    this.canvas.dataset.ndc = `${this.ndc.x.toFixed(3)},${this.ndc.y.toFixed(3)}`;
    if (!hit) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events and some pointer types cannot capture.
    }
    this.controls.enabled = false;
    this.plane.setFromNormalAndCoplanarPoint(
      this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(-1).normalize(),
      new THREE.Vector3(hit.x, hit.y, hit.z),
    );
    this.grab = {
      bodyId: hit.nearest,
      targetX: hit.x,
      targetY: hit.y,
      targetZ: hit.z,
      velX: 0,
      velY: 0,
      velZ: 0,
    };
    this.history = [{ t: performance.now(), x: hit.x, y: hit.y, z: hit.z }];
    this.onGrabBegin?.(hit.nearest, hit.x, hit.y, hit.z);
  };

  onGrabBegin: ((id: number, x: number, y: number, z: number) => void) | null = null;
  onGrabEnd: (() => void) | null = null;

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.grab) {
      return;
    }
    this.setNdc(event);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.plane, this.hit)) {
      return;
    }
    const now = performance.now();
    this.grab.targetX = this.hit.x;
    this.grab.targetY = Math.max(0.01, this.hit.y);
    this.grab.targetZ = this.hit.z;
    this.history.push({ t: now, x: this.hit.x, y: this.hit.y, z: this.hit.z });
    if (this.history.length > 6) {
      this.history.shift();
    }
    const first = this.history[0]!;
    const dt = Math.max(0.008, (now - first.t) / 1000);
    this.grab.velX = (this.hit.x - first.x) / dt;
    this.grab.velY = (this.hit.y - first.y) / dt;
    this.grab.velZ = (this.hit.z - first.z) / dt;
  };

  private onPointerUp = (): void => {
    if (!this.grab) {
      return;
    }
    this.onGrabEnd?.();
    this.grab = null;
    this.controls.enabled = true;
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      if (target.dataset.testid === "type-capture") {
        if (event.key !== "Backspace" && event.key !== "Escape") {
          return;
        }
      } else {
        return;
      }
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      this.slurp?.();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      this.reset?.();
      return;
    }
    const char = normalizeChar(event.key);
    if (char) {
      event.preventDefault();
      this.typed?.(char);
    }
  };

  private setNdc(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }
}
