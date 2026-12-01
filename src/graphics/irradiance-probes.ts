import * as THREE from "three/webgpu";
import { float, mix, smoothstep, step, texture, uniform, vec2, vec3 } from "three/tsl";

/** Baked by scripts/bake-town.py: L2 spherical-harmonic radiance probes on a grid over a decor. */
export type ProbeData = {
  grid: { nx: number; nz: number; x0: number; x1: number; z0: number; z1: number };
  reference: number[][];
  probes: { x: number; y: number; z: number; sh: number[][] }[];
};

type Vec3Node = THREE.Node<"vec3">;
const GRID = { nx: 8, nz: 6 } as const;
const AXES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;
const BAND = [
  Math.PI,
  (2 * Math.PI) / 3,
  (2 * Math.PI) / 3,
  (2 * Math.PI) / 3,
  Math.PI / 4,
  Math.PI / 4,
  Math.PI / 4,
  Math.PI / 4,
  Math.PI / 4,
];
const TINT_MIN = 0.15,
  TINT_MAX = 1.6;

function basis(x: number, y: number, z: number): number[] {
  return [
    0.282095,
    0.488603 * y,
    0.488603 * z,
    0.488603 * x,
    1.092548 * x * y,
    1.092548 * y * z,
    0.315392 * (3 * z * z - 1),
    1.092548 * x * z,
    0.546274 * (x * x - y * y),
  ];
}

/** Irradiance reaching a surface facing `normal`, from L2 radiance coefficients (Ramamoorthi & Hanrahan). */
export function shIrradiance(sh: readonly (readonly number[])[], normal: readonly number[]): [number, number, number] {
  const y = basis(normal[0]!, normal[1]!, normal[2]!),
    out: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) out[c] += BAND[k]! * sh[k]![c]! * y[k]!;
  return out;
}

/**
 * Local colour of the baked light around the jellies, as an "ambient cube": for each of the six
 * axes, a small texture holding how much light (per channel) reaches a surface facing that axis,
 * relative to the open sky. The GPU's bilinear filter interpolates between probes for free.
 * Six texture reads per pixel; neutral (1) outside the decor or when no decor is baked.
 */
class ProbeField {
  private readonly textures = AXES.map(() => {
    const data = new Uint16Array(GRID.nx * GRID.nz * 4).fill(THREE.DataUtils.toHalfFloat(1));
    const map = new THREE.DataTexture(data, GRID.nx, GRID.nz, THREE.RGBAFormat, THREE.HalfFloatType);
    map.magFilter = map.minFilter = THREE.LinearFilter;
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.NoColorSpace;
    map.needsUpdate = true;
    return map;
  });
  private readonly bounds = uniform(new THREE.Vector4(0, 0, 1, 1));
  private readonly active = uniform(0);

  /** Returns false (and stays neutral) when the data does not match the expected grid. `scale`: plan to world. */
  load(data: ProbeData, scale = 1): boolean {
    const { grid, probes, reference } = data;
    if (grid.nx !== GRID.nx || grid.nz !== GRID.nz || probes.length !== GRID.nx * GRID.nz) return false;
    AXES.forEach((axis, a) => {
      const open = shIrradiance(reference, axis),
        image = this.textures[a]!.image.data as Uint16Array;
      probes.forEach((probe, p) => {
        const local = shIrradiance(probe.sh, axis);
        for (let c = 0; c < 3; c++)
          image[p * 4 + c] = THREE.DataUtils.toHalfFloat(
            Math.min(TINT_MAX, Math.max(TINT_MIN, local[c]! / Math.max(1e-4, open[c]!))),
          );
      });
      this.textures[a]!.needsUpdate = true;
    });
    this.bounds.value.set(
      grid.x0 * scale,
      grid.z0 * scale,
      1 / ((grid.x1 - grid.x0) * scale),
      1 / ((grid.z1 - grid.z0) * scale),
    );
    return true;
  }

  setActive(active: boolean): void {
    this.active.value = active ? 1 : 0;
  }

  /** TSL: the probe tint for a world-space surface (normal, position). */
  tint(n: Vec3Node, p: Vec3Node): Vec3Node {
    const uv = vec2(p.x.sub(this.bounds.x).mul(this.bounds.z), p.z.sub(this.bounds.y).mul(this.bounds.w));
    const sample = (a: number) => texture(this.textures[a]!, uv).rgb;
    const n2 = n.mul(n);
    const cube = mix(sample(1), sample(0), step(0, n.x))
      .mul(n2.x)
      .add(mix(sample(3), sample(2), step(0, n.y)).mul(n2.y))
      .add(mix(sample(5), sample(4), step(0, n.z)).mul(n2.z));
    const fade = smoothstep(-0.08, 0, uv.x)
      .mul(smoothstep(1.08, 1, uv.x))
      .mul(smoothstep(-0.08, 0, uv.y))
      .mul(smoothstep(1.08, 1, uv.y));
    return mix(vec3(1), cube, float(this.active).mul(fade)) as Vec3Node;
  }
}

export const probeField = new ProbeField();
