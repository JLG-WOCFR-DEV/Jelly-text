/** Smooth, bounded rest-space contact imprints shared by skin, faces and SDF.
 * These complement the eight-node cage; they do not tear or cut the material. */
export type SurfaceDent = {
  point: readonly [number, number, number];
  normal: readonly [number, number, number];
  radius: number;
  depth: number;
};
export const MAX_SURFACE_DENTS = 4;

export function dentDisplacement(
  dents: readonly SurfaceDent[],
  x: number,
  y: number,
  z: number,
): [number, number, number] {
  let dx = 0,
    dy = 0,
    dz = 0;
  for (const dent of dents) {
    if (dent.depth <= 0) continue;
    const [nx, ny, nz] = dent.normal;
    const qx = x - dent.point[0],
      qy = y - dent.point[1],
      qz = z - dent.point[2];
    const r2 = Math.max(1e-8, dent.radius * dent.radius);
    const weight = Math.exp(-(qx * qx + qy * qy + qz * qz) / (2 * r2));
    // Displaced gel swells around the contact, instead of simply losing volume.
    const along = x * nx + y * ny + z * nz;
    const bulge = ((0.14 * dent.depth) / dent.radius) * (1 - weight) * Math.exp(-(x * x + y * y + z * z) / (6 * r2));
    dx += nx * dent.depth * weight + (x - nx * along) * bulge;
    dy += ny * dent.depth * weight + (y - ny * along) * bulge;
    dz += nz * dent.depth * weight + (z - nz * along) * bulge;
  }
  return [dx, dy, dz];
}

export function inverseDents(dents: readonly SurfaceDent[], x: number, y: number, z: number): [number, number, number] {
  let qx = x,
    qy = y,
    qz = z;
  for (let i = 0; i < 6; i++) {
    const delta = dentDisplacement(dents, qx, qy, qz);
    qx = x - delta[0];
    qy = y - delta[1];
    qz = z - delta[2];
  }
  return [qx, qy, qz];
}
