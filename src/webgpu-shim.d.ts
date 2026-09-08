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
  limits: { maxBufferSize: number; maxStorageBufferBindingSize: number; maxTextureDimension2D: number; maxStorageBuffersPerShaderStage: number };
  features: { has(name: string): boolean };
  lost: Promise<{reason: string; message: string}>;
  pushErrorScope(filter: string): void;
  popErrorScope(): Promise<{message: string} | null>;
  createBuffer(desc: unknown): GPUBuffer;
  createShaderModule(desc: { code: string; label?: string }): { getCompilationInfo(): Promise<{messages: {type: string; message: string; lineNum: number}[]}> };
  createBindGroupLayout(desc: unknown): GPUBindGroupLayout;
  createComputePipeline(desc: unknown): GPUComputePipeline;
  createComputePipelineAsync(desc: unknown): Promise<GPUComputePipeline>;
  createPipelineLayout(desc: unknown): unknown;
  createBindGroup(desc: unknown): unknown;
  createCommandEncoder(): {
    beginComputePass(): {
      setPipeline(p: GPUComputePipeline): void;
      setBindGroup(i: number, g: unknown): void;
      dispatchWorkgroups(x: number, y?: number, z?: number): void;
      end(): void;
    };
    copyBufferToBuffer(a: GPUBuffer, ao: number, b: GPUBuffer, bo: number, size: number): void;
    clearBuffer(buffer: GPUBuffer, offset?: number, size?: number): void;
    finish(): unknown;
  };
  queue: {
    writeBuffer(buffer: GPUBuffer, offset: number, data: ArrayBufferView | ArrayBuffer): void;
    submit(cmds: unknown[]): void;
    onSubmittedWorkDone(): Promise<void>;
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
