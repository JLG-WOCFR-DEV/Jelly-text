import { MathUtils, Vector3, type PerspectiveCamera } from "three/webgpu";
import type { SceneDocument } from "../app/index.ts";
import type { PlayInput } from "../input.ts";
import type { Bounds } from "../sdf/bricks.ts";
import type { SolidBody } from "../physics/solids.ts";
import { hasBasin, hasCandy, hasSalon, hasTown } from "../app/floor.ts";
import { BASIN } from "../physics/water.ts";
import { CANDY } from "../physics/candy-layout.ts";
import { TOWN, TOWN_SCALE } from "../physics/town-layout.ts";

/** Moves the camera, along its current direction, until the playable objects and the decor fill the view. */
export function frameAll(
  camera: PerspectiveCamera,
  controls: PlayInput["controls"],
  b: Bounds,
  floor: SceneDocument["floor"],
  solids: readonly SolidBody[],
) {
  // Playable objects only. The GPU bbox is the brick volume; the salon remains background decor.
  const min = new Vector3(...b.min),
    max = new Vector3(...b.max);
  if (hasTown(floor)) {
    min.min(new Vector3(-TOWN.base.hx, 0, -TOWN.base.hz).multiplyScalar(TOWN_SCALE));
    max.max(new Vector3(TOWN.base.hx, TOWN.base.top + 0.25, TOWN.base.hz).multiplyScalar(TOWN_SCALE));
  }
  if (hasCandy(floor)) {
    // The whole diorama, banks and trees, frames the view.
    min.min(new Vector3(-CANDY.base.hx, 0, -CANDY.base.hz));
    max.max(new Vector3(CANDY.base.hx, CANDY.base.top + CANDY.tree.trunkHeight + CANDY.tree.canopy * 2, CANDY.base.hz));
  }
  if (hasBasin(floor)) {
    min.min(new Vector3(-BASIN.rx * BASIN.outer, 0, -BASIN.rz * BASIN.outer));
    max.max(new Vector3(BASIN.rx * BASIN.outer, BASIN.rim, BASIN.rz * BASIN.outer));
  }
  for (const solid of solids) {
    min.min(new Vector3(solid.px - solid.hx, solid.py - solid.hy, solid.pz - solid.hz));
    max.max(new Vector3(solid.px + solid.hx, solid.py + solid.hy, solid.pz + solid.hz));
  }
  min.addScalar(-0.018);
  max.addScalar(0.018);
  const center = min.clone().add(max).multiplyScalar(0.5);
  const angle = MathUtils.degToRad(camera.fov) * 0.5;
  const direction = camera.position.clone().sub(controls.target).normalize();
  const right = new Vector3().crossVectors(camera.up, direction).normalize();
  const up = new Vector3().crossVectors(direction, right).normalize();
  const margin = hasBasin(floor) ? 0.93 : 0.82;
  const tanY = Math.tan(angle) * margin,
    tanX = tanY * Math.max(0.25, camera.aspect);
  // The salon keeps a room-sized view for words, but a lone mascot gets a hero close-up.
  const extent = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
  const room = Math.min(camera.aspect < 0.8 ? 0.78 : 0.72, Math.max(0.3, extent * 3.2));
  let fitted = hasSalon(floor) ? Math.max(controls.minDistance, room) : controls.minDistance;
  const points: Vector3[] = [];
  const boxPoints = (lo: readonly number[], hi: readonly number[]) => {
    for (const x of [lo[0]!, hi[0]!])
      for (const y of [lo[1]!, hi[1]!]) for (const z of [lo[2]!, hi[2]!]) points.push(new Vector3(x, y, z));
  };
  if (hasBasin(floor)) {
    boxPoints(b.min, b.max);
    for (const solid of solids)
      boxPoints(
        [solid.px - solid.hx, solid.py - solid.hy, solid.pz - solid.hz],
        [solid.px + solid.hx, solid.py + solid.hy, solid.pz + solid.hz],
      );
    for (let i = 0; i < 64; i++) {
      const theta = (i / 64) * Math.PI * 2;
      for (const y of [0, BASIN.rim])
        points.push(new Vector3(Math.cos(theta) * BASIN.rx * BASIN.outer, y, Math.sin(theta) * BASIN.rz * BASIN.outer));
    }
  } else boxPoints(min.toArray(), max.toArray());
  for (const point of points) {
    const offset = point.sub(center),
      depth = offset.dot(direction);
    fitted = Math.max(fitted, depth + Math.abs(offset.dot(right)) / tanX, depth + Math.abs(offset.dot(up)) / tanY);
  }
  const clamped = Math.min(controls.maxDistance, Math.max(controls.minDistance, fitted));
  camera.position.copy(center).addScaledVector(direction, clamped);
  controls.target.copy(center);
  controls.update();
  return {
    position: camera.position.toArray() as [number, number, number],
    target: controls.target.toArray() as [number, number, number],
  };
}
