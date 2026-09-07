interface GPU {
  requestAdapter(): Promise<unknown>;
}

interface Navigator {
  readonly gpu?: GPU;
}

type GPUBuffer = {
  destroy(): void;
  mapAsync(mode: number): Promise<void>;
  getMappedRange(): ArrayBuffer;
  unmap(): void;
};

type GPUDevice = {
  createBuffer(desc: unknown): GPUBuffer;
  createShaderModule(desc: { code: string }): unknown;
  createBindGroupLayout(desc: unknown): GPUBindGroupLayout;
  createComputePipeline(desc: unknown): GPUComputePipeline;
  createPipelineLayout(desc: unknown): unknown;
  createBindGroup(desc: unknown): unknown;
  createCommandEncoder(): {
    beginComputePass(): {
      setPipeline(p: GPUComputePipeline): void;
      setBindGroup(i: number, g: unknown): void;
      dispatchWorkgroups(x: number, y: number, z: number): void;
      end(): void;
    };
    copyBufferToBuffer(a: GPUBuffer, ao: number, b: GPUBuffer, bo: number, size: number): void;
    finish(): unknown;
  };
  queue: {
    writeBuffer(buffer: GPUBuffer, offset: number, data: ArrayBufferView | ArrayBuffer): void;
    submit(cmds: unknown[]): void;
  };
};

type GPUComputePipeline = unknown;
type GPUBindGroupLayout = unknown;

declare const GPUBufferUsage: {
  STORAGE: number;
  COPY_DST: number;
  COPY_SRC: number;
  UNIFORM: number;
  MAP_READ: number;
};

declare const GPUShaderStage: { COMPUTE: number };
declare const GPUMapMode: { READ: number };
