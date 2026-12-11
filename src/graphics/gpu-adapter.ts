import * as THREE from "three/webgpu";
type AttributeManager = { delete(attribute: THREE.BufferAttribute): object | null };
type RenderHandle = { geometry: THREE.BufferGeometry; onDispose(): void; dispose(): void };
type RenderManager = { createRenderObject(...args: unknown[]): RenderHandle };
type RenderTracking = {
  manager: RenderManager;
  original: RenderManager["createRenderObject"];
  hook: RenderManager["createRenderObject"];
  owners: Set<ThreeGpuAdapter>;
};
const trackedManagers = new WeakMap<RenderManager, RenderTracking>();

/** The only bridge to Three backend internals. Keep version checks and ownership here.
 * Qualified on r186 and on r188 (dev builds a70ee1a and bbb0634, then the release): same Attributes.delete(), RenderObjects.createRenderObject() and RenderObject.onDispose. */
const QUALIFIED = /^188(dev)?$/;
export class ThreeGpuAdapter {
  readonly device: GPUDevice;
  private readonly ownedAttributes = new Set<THREE.BufferAttribute>();
  private readonly attributes: AttributeManager;
  private readonly objects: RenderManager;
  private readonly renderObjects = new Set<RenderHandle>();
  private tracking: RenderTracking | null = null;
  private disposed = false;
  private readonly backend: {
    device: GPUDevice;
    createStorageAttribute(attribute: THREE.BufferAttribute): void;
    createIndirectStorageAttribute(attribute: THREE.BufferAttribute): void;
    get(attribute: THREE.BufferAttribute): { buffer?: GPUBuffer };
    has(attribute: THREE.BufferAttribute): boolean;
    delete(attribute: THREE.BufferAttribute): object | null;
    destroyAttribute(attribute: THREE.BufferAttribute): void;
  };
  constructor(renderer: THREE.WebGPURenderer) {
    if (!QUALIFIED.test(THREE.REVISION)) throw new Error(`Adaptateur GPU non qualifié pour Three ${THREE.REVISION}.`);
    this.backend = renderer.backend as unknown as typeof this.backend;
    this.attributes = (renderer as unknown as { _attributes: AttributeManager })._attributes;
    this.objects = (renderer as unknown as { _objects: RenderManager })._objects;
    if (
      !this.backend.device ||
      !this.backend.createStorageAttribute ||
      !this.backend.destroyAttribute ||
      !this.attributes?.delete
    )
      throw new Error("Le backend WebGPU ne fournit pas les buffers de stockage requis.");
    this.device = this.backend.device;
  }
  storage(attribute: THREE.StorageBufferAttribute): GPUBuffer {
    if (this.disposed) throw new Error("L'adaptateur GPU a été détruit.");
    this.trackRendering();
    this.ownedAttributes.add(attribute);
    this.backend.createStorageAttribute(attribute);
    const buffer = this.backend.get(attribute).buffer;
    if (!buffer) throw new Error("Création du buffer de surface impossible.");
    return buffer;
  }
  indirect(attribute: THREE.IndirectStorageBufferAttribute): GPUBuffer {
    if (this.disposed) throw new Error("L'adaptateur GPU a été détruit.");
    this.trackRendering();
    this.ownedAttributes.add(attribute);
    this.backend.createIndirectStorageAttribute(attribute);
    const buffer = this.backend.get(attribute).buffer;
    if (!buffer) throw new Error("Dessin indirect indisponible.");
    return buffer;
  }
  /** Call after geometry.dispose(). r186 disposes geometry attributes but still omits
   * indirect attributes. Deleting through Attributes also clears
   * Info.memoryMap's entries and counters; destroying a native buffer alone cannot do that. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    // Geometry disposal only invalidates RenderObject attributes in r186. Its uniforms and
    // listeners survive on shared materials unless each owned render pass is disposed too.
    for (const renderObject of this.renderObjects) renderObject.dispose();
    this.renderObjects.clear();
    const tracking = this.tracking;
    if (tracking) {
      tracking.owners.delete(this);
      if (tracking.owners.size === 0) {
        if (tracking.manager.createRenderObject === tracking.hook)
          tracking.manager.createRenderObject = tracking.original;
        trackedManagers.delete(tracking.manager);
      }
      this.tracking = null;
    }
    for (const attribute of this.ownedAttributes) {
      if (this.attributes.delete(attribute) === null && this.backend.has(attribute)) {
        // Initialization may have failed before Three registered the geometry or attribute.
        if (this.backend.get(attribute).buffer) this.backend.destroyAttribute(attribute);
        else this.backend.delete(attribute);
      }
    }
    this.ownedAttributes.clear();
  }
  /** Scoped r186 bridge: observe creation only, never add work to each rendered frame.
   * Unrelated scene passes and shared materials keep their own lifecycle. */
  private trackRendering(): void {
    if (this.tracking) return;
    const manager = this.objects;
    if (!manager?.createRenderObject) throw new Error("Cycle de vie du rendu WebGPU indisponible.");
    let tracking = trackedManagers.get(manager);
    if (!tracking) {
      const original = manager.createRenderObject,
        owners = new Set<ThreeGpuAdapter>();
      const hook = function (this: RenderManager, ...args: unknown[]): RenderHandle {
        const renderObject = original.apply(this, args);
        for (const owner of owners) {
          const ownsGeometry = Object.values(renderObject.geometry.attributes).some((attribute) =>
            owner.ownedAttributes.has(attribute as THREE.BufferAttribute),
          );
          if (!ownsGeometry) continue;
          owner.renderObjects.add(renderObject);
          const onDispose = renderObject.onDispose;
          renderObject.onDispose = () => {
            owner.renderObjects.delete(renderObject);
            onDispose.call(renderObject);
          };
        }
        return renderObject;
      };
      tracking = { manager, original, hook, owners };
      trackedManagers.set(manager, tracking);
      manager.createRenderObject = hook;
    }
    tracking.owners.add(this);
    this.tracking = tracking;
  }
}
