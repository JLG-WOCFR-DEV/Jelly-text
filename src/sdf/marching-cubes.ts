import { edgeTable, triTable } from "three/addons/objects/MarchingCubes.js";

export type McMesh = {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  attens: Float32Array;
  thickness: Float32Array;
  vertexCount: number;
};

const EDGE_END: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

const CORNER: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
  [0, 1, 0],
  [1, 1, 0],
  [1, 1, 1],
  [0, 1, 1],
];

function lerpEdge(
  isol: number,
  a: number,
  b: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): [number, number, number] {
  const d = b - a;
  const t = Math.abs(d) < 1e-8 ? 0.5 : (isol - a) / d;
  const u = Math.min(1, Math.max(0, t));
  return [ax + (bx - ax) * u, ay + (by - ay) * u, az + (bz - az) * u];
}

export type SampleFn = (x: number, y: number, z: number) => {
  d: number;
  colorR: number;
  colorG: number;
  colorB: number;
  attenR: number;
  attenG: number;
  attenB: number;
};

export type GradFn = (x: number, y: number, z: number) => [number, number, number];

export function polygonizeField(
  field: Float32Array,
  nx: number,
  ny: number,
  nz: number,
  originX: number,
  originY: number,
  originZ: number,
  cell: number,
  sample: SampleFn,
  grad: GradFn,
  maxVerts = 90_000,
): McMesh {
  const positions = new Float32Array(maxVerts * 3);
  const normals = new Float32Array(maxVerts * 3);
  const colors = new Float32Array(maxVerts * 3);
  const attens = new Float32Array(maxVerts * 3);
  const thickness = new Float32Array(maxVerts);
  let vertexCount = 0;

  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const vlist = new Float32Array(36);

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const corners = [
          field[index(i, j, k)]!,
          field[index(i + 1, j, k)]!,
          field[index(i + 1, j, k + 1)]!,
          field[index(i, j, k + 1)]!,
          field[index(i, j + 1, k)]!,
          field[index(i + 1, j + 1, k)]!,
          field[index(i + 1, j + 1, k + 1)]!,
          field[index(i, j + 1, k + 1)]!,
        ];
        let cubeindex = 0;
        for (let c = 0; c < 8; c++) {
          if (corners[c]! < 0) {
            cubeindex |= 1 << c;
          }
        }
        const bits = edgeTable[cubeindex]!;
        if (bits === 0) {
          continue;
        }
        const x0 = originX + i * cell;
        const y0 = originY + j * cell;
        const z0 = originZ + k * cell;
        for (let e = 0; e < 12; e++) {
          if ((bits & (1 << e)) === 0) {
            continue;
          }
          const [a, b] = EDGE_END[e]!;
          const [ax, ay, az] = CORNER[a]!;
          const [bx, by, bz] = CORNER[b]!;
          const [px, py, pz] = lerpEdge(
            0,
            corners[a]!,
            corners[b]!,
            x0 + ax * cell,
            y0 + ay * cell,
            z0 + az * cell,
            x0 + bx * cell,
            y0 + by * cell,
            z0 + bz * cell,
          );
          const o = e * 3;
          vlist[o] = px;
          vlist[o + 1] = py;
          vlist[o + 2] = pz;
        }
        const triOff = cubeindex << 4;
        for (let t = 0; t < 16 && triTable[triOff + t] !== -1; t += 3) {
          if (vertexCount + 3 > maxVerts) {
            return { positions, normals, colors, attens, thickness, vertexCount };
          }
          for (let m = 0; m < 3; m++) {
            const edge = triTable[triOff + t + m]!;
            const px = vlist[edge * 3]!;
            const py = vlist[edge * 3 + 1]!;
            const pz = vlist[edge * 3 + 2]!;
            const vi = vertexCount * 3;
            positions[vi] = px;
            positions[vi + 1] = py;
            positions[vi + 2] = pz;
            const [nxn, nyn, nzn] = grad(px, py, pz);
            normals[vi] = nxn;
            normals[vi + 1] = nyn;
            normals[vi + 2] = nzn;
            const s = sample(px, py, pz);
            colors[vi] = s.colorR;
            colors[vi + 1] = s.colorG;
            colors[vi + 2] = s.colorB;
            attens[vi] = s.attenR;
            attens[vi + 1] = s.attenG;
            attens[vi + 2] = s.attenB;
            let thick = 0.012;
            let qx = px - nxn * 0.002;
            let qy = py - nyn * 0.002;
            let qz = pz - nzn * 0.002;
            for (let step = 0; step < 18; step++) {
              const inside = sample(qx, qy, qz).d;
              if (inside > 0) {
                break;
              }
              const stride = Math.max(0.002, -inside);
              qx -= nxn * stride;
              qy -= nyn * stride;
              qz -= nzn * stride;
              thick += stride;
            }
            thickness[vertexCount] = Math.min(0.06, Math.max(0.008, thick));
            vertexCount += 1;
          }
        }
      }
    }
  }

  return { positions, normals, colors, attens, thickness, vertexCount };
}
