import * as THREE from "three/webgpu";
// Exercise the exact Three managers involved in geometry disposal (r188, qualified like r186), not a copy of their behavior.
// @ts-expect-error Three does not publish declarations for this private renderer module.
import Attributes from "three/src/renderers/common/Attributes.js";
// @ts-expect-error Three does not publish declarations for this private renderer module.
import Geometries from "three/src/renderers/common/Geometries.js";
// @ts-expect-error Three does not publish declarations for this private renderer module.
import Bindings from "three/src/renderers/common/Bindings.js";
// @ts-expect-error Three does not publish declarations for this private renderer module.
import RenderObjects from "three/src/renderers/common/RenderObjects.js";
// @ts-expect-error Three does not publish declarations for this private renderer module.
import BindGroup from "three/src/renderers/common/BindGroup.js";
// @ts-expect-error Three does not publish declarations for this private renderer module.
import UniformBuffer from "three/src/renderers/common/UniformBuffer.js";
import Info from "three/src/renderers/common/Info.js";
import { GpuMesher } from "../src/sdf/gpu-mesher.ts";
import { MpmLaboratory } from "../src/lab/laboratory.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { MascotBubbles } from "../src/graphics/bubbles.ts";
import { FreeBubbles } from "../src/graphics/free-bubbles.ts";
import { JellyWorld } from "../src/physics/world.ts";

function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
Object.assign(globalThis, {
  GPUBufferUsage: {
    MAP_READ: 1,
    COPY_SRC: 4,
    COPY_DST: 8,
    UNIFORM: 64,
    STORAGE: 128,
    INDIRECT: 256,
    QUERY_RESOLVE: 512,
  },
  GPUShaderStage: { COMPUTE: 4 },
  GPUMapMode: { READ: 1 },
});
// Only native device calls are doubled: no shader runs and no GPU performance is claimed.
class BufferDouble {
  size: number;
  destroyed = false;
  destroyCalls = 0;
  constructor(size: number) {
    this.size = size;
  }
  destroy() {
    this.destroyed = true;
    this.destroyCalls++;
  }
  async mapAsync() {
    assert(!this.destroyed, "mapping destroyed buffer");
  }
  getMappedRange() {
    assert(this.size < 1024, "only diagnostic readback is supported by the double");
    return new ArrayBuffer(this.size);
  }
  unmap() {}
}
function harness(failAttributeAt = Infinity, compileError = false, maxStorage = 8) {
  const buffers: BufferDouble[] = [],
    data = new Map<THREE.BufferAttribute, { buffer: BufferDouble }>();
  const uniforms = new Map<object, BufferDouble>();
  const registryKeys = new Set<object>();
  let attributeCreates = 0;
  const dispatches: { name: string; x: number; y: number }[] = [];
  let pipelineName = "";
  let clears = 0;
  const pass = {
    setPipeline(p: { name: string }) {
      pipelineName = p.name;
    },
    setBindGroup() {},
    dispatchWorkgroups(x: number, y: number) {
      dispatches.push({ name: pipelineName, x, y });
    },
    dispatchWorkgroupsIndirect() {},
    end() {},
  };
  const device = {
    features: new Set<string>(),
    limits: {
      maxStorageBuffersPerShaderStage: maxStorage,
      maxBufferSize: 2 ** 30,
      maxStorageBufferBindingSize: 2 ** 30,
    },
    createBuffer(descriptor: { size: number }) {
      const buffer = new BufferDouble(descriptor.size);
      buffers.push(buffer);
      return buffer;
    },
    queue: { writeBuffer() {}, submit() {}, async onSubmittedWorkDone() {} },
    createBindGroupLayout() {
      return {};
    },
    createBindGroup() {
      return {};
    },
    createPipelineLayout() {
      return {};
    },
    createShaderModule() {
      return {
        async getCompilationInfo() {
          return {
            messages: compileError ? [{ type: "error", lineNum: 1, message: "injected compilation failure" }] : [],
          };
        },
      };
    },
    async createComputePipelineAsync(d: { compute: { entryPoint: string } }) {
      return { name: d.compute.entryPoint };
    },
    createCommandEncoder() {
      return {
        beginComputePass() {
          return pass;
        },
        clearBuffer() {
          clears++;
        },
        copyBufferToBuffer() {},
        finish() {
          return {};
        },
      };
    },
  };
  const backend = {
    device,
    createStorageAttribute(attribute: THREE.BufferAttribute) {
      if (data.has(attribute)) return;
      if (++attributeCreates === failAttributeAt) throw new Error("injected attribute allocation failure");
      registryKeys.add(attribute);
      data.set(attribute, { buffer: device.createBuffer({ size: attribute.array.byteLength }) });
    },
    createIndirectStorageAttribute(attribute: THREE.BufferAttribute) {
      this.createStorageAttribute(attribute);
    },
    // As Three's base Backend: an interleaved attribute is handled through its buffer (r188).
    getBufferAttribute(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
      return (attribute as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute
        ? (attribute as THREE.InterleavedBufferAttribute).data
        : attribute;
    },
    get(attribute: THREE.BufferAttribute) {
      return data.get(attribute) ?? {};
    },
    has(attribute: THREE.BufferAttribute) {
      return data.has(attribute);
    },
    delete(attribute: THREE.BufferAttribute) {
      const found = data.get(attribute) ?? null;
      data.delete(attribute);
      return found;
    },
    destroyAttribute(attribute: THREE.BufferAttribute) {
      const found = data.get(attribute);
      assert(found, "backend attribute destroyed twice");
      found!.buffer.destroy();
      data.delete(attribute);
    },
    createUniformBuffer(binding: { byteLength: number }) {
      registryKeys.add(binding);
      uniforms.set(binding, device.createBuffer({ size: binding.byteLength }));
    },
    destroyUniformBuffer(binding: object) {
      const buffer = uniforms.get(binding);
      assert(buffer, "uniform destroyed twice");
      buffer!.destroy();
      uniforms.delete(binding);
    },
    createBindings() {},
    deleteBindGroupData() {},
    // r188 asks the backend to drop a render object's vertex state; the base Backend does nothing.
    deleteVertexState() {},
  };
  const info = new Info(),
    attributes = new Attributes(backend, info),
    geometries = new Geometries(backend, attributes, info);
  const rendererInternal = {
    backend,
    info,
    _attributes: attributes,
    _objects: null as unknown,
    _currentSourceMaterial: null,
    contextNode: { id: 1, version: 0 },
  };
  const renderer = rendererInternal as unknown as THREE.WebGPURenderer;
  const materials = Array.from({ length: 4 }, () => new THREE.MeshBasicMaterial());
  const uniformSizes = [64, 192, 368, 368];
  let sharedGroup: unknown;
  const nodes = {
    getCacheKey() {
      return 0;
    },
    getCustomProgramCacheKey(material: THREE.Material) {
      return material.customProgramCacheKey();
    },
    delete() {},
    getForRender(object: { material: THREE.Material }) {
      const passIndex = materials.indexOf(object.material as THREE.MeshBasicMaterial);
      return {
        nodeAttributes: (passIndex === 0 ? ["position"] : ["position", "normal", "jellyColor", "jellyAtten"]).map(
          (name) => ({ name }),
        ),
        createBindings: () => [
          new BindGroup("object", [new UniformBuffer("object", new Float32Array(uniformSizes[passIndex]! / 4))]),
          sharedGroup,
        ],
      };
    },
  };
  const pipelines = { delete() {} };
  const bindings = new Bindings(backend, nodes, {}, attributes, pipelines, info);
  const objects = new RenderObjects(renderer, nodes, geometries, pipelines, bindings, info);
  rendererInternal._objects = objects;
  const originalFactory = objects.createRenderObject;
  // r188 render objects listen for their lights node's disposal.
  const lights = new THREE.EventDispatcher();
  function render(geometry: THREE.BufferGeometry) {
    sharedGroup = new BindGroup("shared", [new UniformBuffer("shared", new Float32Array(4))]);
    const mesh = new THREE.Mesh(geometry, materials[0]),
      scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera();
    for (const material of materials) {
      const renderObject = objects.createRenderObject(
        nodes,
        geometries,
        renderer,
        mesh,
        material,
        scene,
        camera,
        lights,
        { id: 1 },
        null,
        "default",
      );
      info.render.calls++;
      geometries.updateForRender(renderObject);
      bindings.getForRender(renderObject);
    }
    assert(
      info.memory.storageAttributes === 4 && info.memory.indirectStorageAttributes === 1,
      "four surface attributes plus one indirect registered",
    );
    assert(
      info.memory.uniformBuffers === 5,
      "four real RenderObjects allocate uniforms, sharing one reference-counted group",
    );
  }
  function unrelatedPass() {
    const geometry = new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0, 0], 3),
    );
    const object = objects.createRenderObject(
      nodes,
      geometries,
      renderer,
      new THREE.Mesh(geometry, materials[0]),
      materials[0],
      new THREE.Scene(),
      new THREE.PerspectiveCamera(),
      lights,
      { id: 2 },
      null,
      "default",
    );
    bindings.getForRender(object);
    return () => {
      assert(
        info.memory.uniformBuffers === 2,
        "unrelated object and its shared uniform remain live after engine disposal",
      );
      assert(uniforms.size === 2, "unrelated native uniforms were not destroyed with the jelly");
      object.dispose();
      geometry.dispose();
    };
  }
  function clean(label: string) {
    assert(
      info.memory.storageAttributes === 0,
      `${label}: leaked ${info.memory.storageAttributes} storage attributes (${info.memory.storageAttributesSize} bytes)`,
    );
    assert(info.memory.indirectStorageAttributes === 0, `${label}: leaked indirect attribute`);
    assert(info.memory.geometries === 0, `${label}: leaked geometry`);
    assert(
      info.memory.uniformBuffers === 0,
      `${label}: leaked ${info.memory.uniformBuffers} uniform buffers (${info.memory.uniformBuffersSize} bytes)`,
    );
    assert(uniforms.size === 0, `${label}: native uniform handles remain allocated`);
    assert(
      materials.every(
        (material) =>
          ((material as unknown as { _listeners?: { dispose?: unknown[] } })._listeners?.dispose?.length ?? 0) === 0,
      ),
      `${label}: shared materials retain listeners and render objects`,
    );
    assert(data.size === 0, `${label}: backend retains ${data.size} native handles`);
    assert(
      buffers.every((buffer) => buffer.destroyCalls === 1),
      `${label}: every allocation must be destroyed exactly once`,
    );
    const registry = (info as unknown as { memoryMap: WeakMap<object, unknown> }).memoryMap;
    assert(registry instanceof WeakMap, `${label}: memory accounting uses weak keys`);
    assert(
      [...registryKeys].every((key) => !registry.has(key)),
      `${label}: renderer memory registry retains disposed resource entries`,
    );
    registryKeys.clear();
    assert(objects.createRenderObject === originalFactory, `${label}: factory hook removed after last owner`);
  }
  return {
    renderer,
    render,
    unrelatedPass,
    clean,
    dispatches,
    get clears() {
      return clears;
    },
  };
}
const shared = harness();
for (let cycle = 0; cycle < 20; cycle++) {
  const engine = cycle % 2 === 0 ? new GpuMesher() : new MpmLaboratory();
  if (engine instanceof GpuMesher) await engine.init(shared.renderer);
  else await engine.init(shared.renderer, createDefaultDocument(), { profile: "light" });
  shared.render(engine.geometry);
  const unrelated = cycle === 0 ? shared.unrelatedPass() : null;
  engine.dispose();
  engine.dispose();
  unrelated?.();
  shared.clean(`reset/switch ${cycle + 1}`);
}
for (const kind of ["hybrid", "volumetric"] as const) {
  for (const mode of ["before-render", "partial-allocation", "compile-error", "unsupported-device"] as const) {
    const test = harness(
      mode === "partial-allocation" ? 3 : Infinity,
      mode === "compile-error",
      mode === "unsupported-device" ? 7 : 8,
    );
    const engine = kind === "hybrid" ? new GpuMesher() : new MpmLaboratory();
    let failed = false;
    try {
      if (engine instanceof GpuMesher) await engine.init(test.renderer);
      else await engine.init(test.renderer, createDefaultDocument(), { profile: "light" });
    } catch {
      failed = true;
    }
    assert(failed === (mode !== "before-render"), `${kind}/${mode}: expected initialization outcome`);
    engine.dispose();
    engine.dispose();
    test.clean(`${kind}/${mode}`);
  }
}
console.log(
  `verify-gpu-lifecycle: 20 alternating real engine cycles with real Three r${THREE.REVISION} RenderObjects, Bindings and shadow-first disposal; native handles, uniforms, shared groups, material listeners, weak registry entries and indirect attributes released exactly once; unrelated passes preserved (device doubled, no GPU timing claim)`,
);

// Validate host-side pass selection and transitions using the actual mesher.
const transition = harness(),
  mesher = new GpuMesher();
await mesher.init(transition.renderer);
const sample = {
  id: 1,
  char: "blob",
  flavor: "blueberry" as const,
  mascot: true,
  px: 0,
  py: 0.04,
  pz: 0,
  squash: 1,
  scale: 1,
  slurp: 0,
  grabbing: false,
  grabLocalX: 0,
  grabLocalY: 0,
  grabLocalZ: 0,
  grabDispX: 0,
  grabDispY: 0,
  grabDispZ: 0,
  fusion: 0,
  shapeBlend: 0.001,
  radius: 0.034,
};
assert(mesher.update([sample], []), "first refined surface updates");
assert(
  transition.dispatches.map((p) => p.name).join(",") ===
    "reset,sampleField,countTriangles,allocate,polygonize,finalize",
  "refined pass dependencies",
);
const calls = transition.dispatches.length;
assert(!mesher.update([sample], []) && transition.dispatches.length === calls, "resting union performs no work");
const clears = transition.clears;
assert(mesher.update([], []), "leaving refinement for empty surface is a real update");
assert(
  transition.clears > clears && (mesher.geometry.indirectOffset as number[]).length === 0,
  "empty transition clears ghost draws",
);
transition.dispatches.length = 0;
assert(mesher.update([{ ...sample, mascot: false }], []), "ordinary surface restored");
assert(
  transition.dispatches.map((p) => p.name).join(",") === "reset,sampleField,polygonize,finalize",
  "letter-only path retains incremental passes",
);
let rejected = false;
try {
  mesher.update([{ ...sample, geometry: { size: 100, thickness: 1, roundness: 1 } }], []);
} catch {
  rejected = true;
}
assert(rejected && !mesher.update([{ ...sample, mascot: false }], []), "failed mode change preserves accepted planner");
mesher.dispose();
transition.clean("refinement transitions");
console.log("verify-gpu-lifecycle: refinement passes, stable idle, empty transition and capacity rollback passed");
const interior = new MascotBubbles(),
  free = new FreeBubbles(interior.renderResources),
  bubbleWorld = new JellyWorld();
const resources = interior.renderResources,
  instanceBuffer = free.mesh.instanceMatrix.array;
let instanceDisposals = 0,
  geometryDisposals = 0,
  materialDisposals = 0;
free.mesh.addEventListener("dispose", () => instanceDisposals++);
resources.geometry.addEventListener("dispose", () => geometryDisposals++);
resources.material.addEventListener("dispose", () => materialDisposals++);
for (let i = 0; i < 50; i++) {
  bubbleWorld.setBasin(true);
  bubbleWorld.freeBubbles.emit({ id: 1, x: 0, y: 0.05, z: 0, radius: 0.03, yaw: 0 }, 0.077, 1);
  free.update(bubbleWorld.freeBubbles.states, false, false);
  assert(
    free.mesh.geometry === resources.geometry &&
      free.mesh.material === resources.material &&
      free.mesh.instanceMatrix.array === instanceBuffer,
    "basin cycles reuse the exact material, geometry and twelve instance slots",
  );
  bubbleWorld.setBasin(false);
  free.update(bubbleWorld.freeBubbles.states, false, false);
  assert(free.liveCount() === 0, "removing the basin hides every free bubble");
}
assert(geometryDisposals === 0 && materialDisposals === 0, "basin cycling does not churn shared bubble resources");
free.dispose();
free.dispose();
assert(
  instanceDisposals === 1 && geometryDisposals === 0 && materialDisposals === 0,
  "free bubbles release only their own instances exactly once",
);
interior.dispose();
assert(
  geometryDisposals === 1 && materialDisposals === 1,
  "the interior owner releases the shared bubble resources once",
);
console.log(
  "verify-gpu-lifecycle: fifty basin cycles reuse free-bubble resources; shared ownership and disposal passed (CPU resource events)",
);
