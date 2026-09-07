import * as THREE from "three/webgpu";
import { MESH } from "../constants.ts";
import { evalField, sdfGradient, type BodySample, type Tether, NO_TETHERS } from "./field.ts";
import { polygonizeField, type McMesh } from "./marching-cubes.ts";
import { GpuMesher } from "./gpu-mesher.ts";

export class JellySurface {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  source: "cpu" | "gpu" = "cpu";
  private readonly gpu: GpuMesher;
  private field = new Float32Array(1);

  constructor(material: THREE.Material) {
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
    this.geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(9), 3));
    this.geometry.setAttribute("jellyColor", new THREE.BufferAttribute(new Float32Array(9), 3));
    this.geometry.setAttribute("jellyAtten", new THREE.BufferAttribute(new Float32Array(9), 3));
    this.geometry.setAttribute("opticalThickness", new THREE.BufferAttribute(new Float32Array(3), 1));
    this.geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.name = "jelly-surface";
    this.gpu = new GpuMesher();
  }

  async attachRenderer(renderer: THREE.WebGPURenderer): Promise<void> {
    await this.gpu.init(renderer);
  }

  update(bodies: readonly BodySample[], tethers: readonly Tether[] = NO_TETHERS): void {
    if (bodies.length === 0) {
      this.geometry.setDrawRange(0, 0);
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (const body of bodies) {
      if (body.slurp >= 0.98) {
        continue;
      }
      const r = body.radius + MESH.pad;
      minX = Math.min(minX, body.px - r);
      minY = Math.min(minY, 0);
      minZ = Math.min(minZ, body.pz - r);
      maxX = Math.max(maxX, body.px + r);
      maxY = Math.max(maxY, body.py + r);
      maxZ = Math.max(maxZ, body.pz + r);
    }
    for (const tether of tethers) {
      const r = tether.radius + MESH.pad * 0.55;
      minX = Math.min(minX, tether.ax - r, tether.bx - r);
      minY = Math.min(minY, tether.ay - r, tether.by - r);
      minZ = Math.min(minZ, tether.az - r, tether.bz - r);
      maxX = Math.max(maxX, tether.ax + r, tether.bx + r);
      maxY = Math.max(maxY, tether.ay + r, tether.by + r);
      maxZ = Math.max(maxZ, tether.az + r, tether.bz + r);
    }
    if (!Number.isFinite(minX)) {
      this.geometry.setDrawRange(0, 0);
      this.mesh.visible = false;
      return;
    }

    const spanX = Math.max(MESH.cell * 4, maxX - minX);
    const spanY = Math.max(MESH.cell * 4, maxY - minY);
    const spanZ = Math.max(MESH.cell * 4, maxZ - minZ);
    let cell = MESH.cell;
    let nx = Math.ceil(spanX / cell) + 1;
    let ny = Math.ceil(spanY / cell) + 1;
    let nz = Math.ceil(spanZ / cell) + 1;
    const maxAxis = MESH.maxAxis;
    const peak = Math.max(nx, ny, nz);
    if (peak > maxAxis) {
      cell *= peak / maxAxis;
      nx = Math.ceil(spanX / cell) + 1;
      ny = Math.ceil(spanY / cell) + 1;
      nz = Math.ceil(spanZ / cell) + 1;
    }
    nx = Math.max(8, nx);
    ny = Math.max(8, ny);
    nz = Math.max(8, nz);

    const count = nx * ny * nz;
    if (this.field.length < count) {
      this.field = new Float32Array(count);
    }

    for (let k = 0; k < nz; k++) {
      const z = minZ + k * cell;
      for (let j = 0; j < ny; j++) {
        const y = minY + j * cell;
        for (let i = 0; i < nx; i++) {
          const x = minX + i * cell;
          this.field[i + nx * (j + ny * k)] = evalField(x, y, z, bodies, tethers).d;
        }
      }
    }

    const topology = `${bodies.map((body) => `${body.id}:${body.char}`).join(",")}|t${tethers.length}`;
    const gpuMesh = this.gpu.tryPolygonize(
      this.field,
      nx,
      ny,
      nz,
      minX,
      minY,
      minZ,
      cell,
      `${topology}|${nx}|${ny}|${nz}`,
    );
    const grabbing = bodies.some((body) => body.grabbing);
    if (
      !grabbing &&
      gpuMesh &&
      gpuMesh.vertexCount > 2 &&
      Number.isFinite(gpuMesh.positions[0]) &&
      Number.isFinite(gpuMesh.positions[1])
    ) {
      this.shadeFromField(gpuMesh, bodies, tethers);
      this.source = "gpu";
      this.writeGeometry(
        gpuMesh.positions,
        gpuMesh.normals,
        gpuMesh.colors,
        gpuMesh.attens,
        gpuMesh.thickness,
        gpuMesh.vertexCount,
      );
      return;
    }

    const mesh = polygonizeField(
      this.field,
      nx,
      ny,
      nz,
      minX,
      minY,
      minZ,
      cell,
      (x, y, z) => evalField(x, y, z, bodies, tethers),
      (x, y, z) => sdfGradient(x, y, z, bodies, tethers),
    );
    this.source = "cpu";
    this.writeGeometry(mesh.positions, mesh.normals, mesh.colors, mesh.attens, mesh.thickness, mesh.vertexCount);
  }

  private shadeFromField(
    mesh: McMesh,
    bodies: readonly BodySample[],
    tethers: readonly Tether[],
  ): void {
    const { positions, normals, colors, attens, thickness, vertexCount } = mesh;
    for (let i = 0; i < vertexCount; i++) {
      const px = positions[i * 3]!;
      const py = positions[i * 3 + 1]!;
      const pz = positions[i * 3 + 2]!;
      const [nxn, nyn, nzn] = sdfGradient(px, py, pz, bodies, tethers);
      normals[i * 3] = nxn;
      normals[i * 3 + 1] = nyn;
      normals[i * 3 + 2] = nzn;
      const s = evalField(px, py, pz, bodies, tethers);
      colors[i * 3] = s.colorR;
      colors[i * 3 + 1] = s.colorG;
      colors[i * 3 + 2] = s.colorB;
      attens[i * 3] = s.attenR;
      attens[i * 3 + 1] = s.attenG;
      attens[i * 3 + 2] = s.attenB;
      let thick = 0.01;
      let qx = px - nxn * 0.002;
      let qy = py - nyn * 0.002;
      let qz = pz - nzn * 0.002;
      for (let step = 0; step < 6; step++) {
        const inside = evalField(qx, qy, qz, bodies, tethers).d;
        if (inside > 0) {
          break;
        }
        const stride = Math.max(0.002, -inside);
        qx -= nxn * stride;
        qy -= nyn * stride;
        qz -= nzn * stride;
        thick += stride;
      }
      thickness[i] = Math.min(0.06, Math.max(0.008, thick));
    }
  }

  private writeGeometry(
    positions: Float32Array,
    normals: Float32Array,
    colors: Float32Array,
    attens: Float32Array,
    thickness: Float32Array,
    vertexCount: number,
  ): void {
    const pos = this.ensureAttr("position", vertexCount, 3);
    const nor = this.ensureAttr("normal", vertexCount, 3);
    const col = this.ensureAttr("jellyColor", vertexCount, 3);
    const att = this.ensureAttr("jellyAtten", vertexCount, 3);
    const th = this.ensureAttr("opticalThickness", vertexCount, 1);
    pos.array.set(positions.subarray(0, vertexCount * 3));
    nor.array.set(normals.subarray(0, vertexCount * 3));
    col.array.set(colors.subarray(0, vertexCount * 3));
    att.array.set(attens.subarray(0, vertexCount * 3));
    th.array.set(thickness.subarray(0, vertexCount));
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    col.needsUpdate = true;
    att.needsUpdate = true;
    th.needsUpdate = true;
    this.geometry.setDrawRange(0, vertexCount);
    this.geometry.computeBoundingSphere();
  }

  private ensureAttr(name: string, count: number, itemSize: number): THREE.BufferAttribute {
    let attr = this.geometry.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!attr || attr.count < Math.max(count, 3)) {
      const array = new Float32Array(Math.max(count, 3) * itemSize);
      attr = new THREE.Float32BufferAttribute(array, itemSize);
      attr.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, attr);
    }
    return attr;
  }

  dispose(): void {
    this.gpu.dispose();
    this.geometry.dispose();
  }
}
