import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CAMERA } from "./constants.ts";
import { normalizeChar } from "./sdf/glyphs.ts";
import { raycastField, type BodySample, type Tether } from "./sdf/field.ts";
import type { GrabState } from "./physics/world.ts";

type PointerSample = { t: number; x: number; y: number; z: number };
type PendingPointer = { id: number; clientX: number; clientY: number; additive: boolean; hit: {x:number;y:number;z:number;nearest:number}|null; controlsEnabled: boolean };

/** All known contexts participate, including composed paths and the focused editor. */
export function protectedKeyboardContext(event: KeyboardEvent): boolean {
  const candidates: unknown[] = [event.target, document.activeElement, ...(event.composedPath?.() ?? [])];
  for (const candidate of candidates) {
    if (!(candidate instanceof Element)) continue;
    const editor = candidate.closest('input,textarea,select,[contenteditable]');
    if (editor) {
      const sceneCapture = editor instanceof HTMLInputElement && editor.dataset.jellyTextCapture === 'true';
      if (!(sceneCapture && editor.value === '' && (event.key === 'Backspace' || event.key === 'Escape'))) return true;
    }
    if (candidate.closest('button,a[href],[role="button"],[role="dialog"],[data-jelly-ui]')) return true;
  }
  return false;
}

export class PlayInput {
  flavorChanged: ((name: import("./flavors.ts").FlavorName) => void) | null = null;
  typed: ((char: string) => void) | null = null;
  slurp: (() => void) | null = null;
  /** Retained for compatibility; Escape never invokes reset. */
  reset: (() => void) | null = null;
  onEscape: (() => void) | null = null;
  undo: (() => void) | null = null;
  redo: (() => void) | null = null;
  onSelect: ((id: number | null, additive: boolean) => void) | null = null;
  onGrabBegin: ((id: number, x: number, y: number, z: number) => boolean | void) | null = null;
  onGrabEnd: ((cancelled: boolean) => void) | null = null;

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
  private pending: PendingPointer | null = null;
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

    canvas.addEventListener("pointerdown", this.onPointerDown, { capture: true });
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerCancel);
    canvas.addEventListener("lostpointercapture", this.onPointerCancel);
    window.addEventListener("blur", this.onWindowBlur);
    window.addEventListener("keydown", this.onKeyDown, { capture: true });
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
    this.finishPointer(true);
    this.controls.reset();
    this.controls.update();
  }

  update(): void {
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
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("lostpointercapture", this.onPointerCancel);
    window.removeEventListener("blur", this.onWindowBlur);
    window.removeEventListener("keydown", this.onKeyDown, { capture: true });
    this.controls.dispose();
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.defaultPrevented || event.button !== 0 || event.isPrimary === false || this.pending) return;
    this.setNdc(event);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.origin.copy(this.raycaster.ray.origin);
    this.dir.copy(this.raycaster.ray.direction);
    const hit = raycastField(this.origin.x,this.origin.y,this.origin.z,this.dir.x,this.dir.y,this.dir.z,this.bodies(),this.tethers());
    this.canvas.dataset.hit = hit ? String(hit.nearest) : 'miss';
    this.pending = { id:event.pointerId,clientX:event.clientX,clientY:event.clientY,additive:event.shiftKey,hit,controlsEnabled:this.controls.enabled };
    if (!hit) return;
    // Capture runs before OrbitControls' bubble listener. Disabling controls here
    // gives the object ownership without preventing unrelated canvas listeners.
    this.controls.enabled = false;
    event.preventDefault();
    try { this.canvas.setPointerCapture(event.pointerId); } catch { /* no capture on synthetic events */ }
    this.plane.setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(-1).normalize(),new THREE.Vector3(hit.x,hit.y,hit.z));
  };

  private onPointerMove = (event: PointerEvent): void => {
    const pending = this.pending;
    if (!pending || pending.id !== event.pointerId || !pending.hit) return;
    if (!this.grab) {
      if (Math.hypot(event.clientX-pending.clientX,event.clientY-pending.clientY)<3) return;
      const hit=pending.hit;
      this.grab={bodyId:hit.nearest,targetX:hit.x,targetY:hit.y,targetZ:hit.z,velX:0,velY:0,velZ:0};
      if (this.onGrabBegin?.(hit.nearest,hit.x,hit.y,hit.z) === false) {
        this.grab=null;
        this.finishPointer(true);
        return;
      }
      // Begin the checkpoint before selection queues an application command.
      this.onSelect?.(hit.nearest,pending.additive);
      this.history=[{t:performance.now(),x:hit.x,y:hit.y,z:hit.z}];
    }
    this.setNdc(event);
    this.raycaster.setFromCamera(this.ndc,this.camera);
    if (!this.raycaster.ray.intersectPlane(this.plane,this.hit)) return;
    const now=performance.now();
    this.grab.targetX=this.hit.x;this.grab.targetY=Math.max(.01,this.hit.y);this.grab.targetZ=this.hit.z;
    this.history.push({t:now,x:this.hit.x,y:this.hit.y,z:this.hit.z});
    if(this.history.length>6)this.history.shift();
    const first=this.history[0]!,dt=Math.max(.008,(now-first.t)/1000);
    const clampVelocity=(v:number)=>Math.max(-1.5,Math.min(1.5,v));
    this.grab.velX=clampVelocity((this.hit.x-first.x)/dt);
    this.grab.velY=clampVelocity((this.hit.y-first.y)/dt);
    this.grab.velZ=clampVelocity((this.hit.z-first.z)/dt);
  };

  private onPointerUp = (event: PointerEvent): void => {
    const pending=this.pending;
    if(!pending||pending.id!==event.pointerId)return;
    if(!this.grab&&Math.hypot(event.clientX-pending.clientX,event.clientY-pending.clientY)<3)this.onSelect?.(pending.hit?.nearest??null,pending.additive);
    this.finishPointer(false);
  };
  private onPointerCancel = (event: PointerEvent):void => {if(this.pending?.id===event.pointerId)this.finishPointer(true);};
  private onWindowBlur = ():void => {this.finishPointer(true);};
  private finishPointer(cancelled:boolean):void {
    const pending=this.pending;
    // Clear identity first: releasing capture can synchronously send lostcapture.
    this.pending=null;
    try { if(this.grab)this.onGrabEnd?.(cancelled); }
    finally {
      this.grab=null;this.history=[];
      if(pending){this.controls.enabled=pending.controlsEnabled;
        try{if(this.canvas.hasPointerCapture(pending.id))this.canvas.releasePointerCapture(pending.id);}catch{/* already released */}
      }
    }
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if(event.defaultPrevented||event.isComposing||event.keyCode===229||protectedKeyboardContext(event))return;
    if(event.key==='Escape'){
      if(this.pending||this.grab||this.onEscape){event.preventDefault();this.escape();}
      return;
    }
    if(event.altKey)return;
    if(event.metaKey||event.ctrlKey){
      if(event.key.toLowerCase()==='z'){
        const action=event.shiftKey?this.redo:this.undo;
        if(action){event.preventDefault();action();}
      }
      return;
    }
    if(event.key==='Backspace'){
      if(this.slurp){event.preventDefault();this.slurp();}
      return;
    }
    const char=normalizeChar(event.key);
    if(char&&this.typed){event.preventDefault();this.typed(char);}
  };

  private setNdc(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }
}
