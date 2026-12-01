import * as THREE from "three/webgpu";
import { replacedTownPoint } from "../physics/town-art.ts";
import { TOWN_NIGHT_PALETTE } from "./town-night.ts";

/** The base GLB and its UV atlas stay byte-identical; remove only triangles of replaced pieces. */
export function trimTownLegacy(group: THREE.Group): number {
  group.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  let removed = 0;
  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const geometry = node.geometry,
      positions = geometry.getAttribute("position"),
      old = geometry.index;
    const kept: number[] = [];
    for (let offset = 0; offset < (old?.count ?? positions.count); offset += 3) {
      let replace = true;
      for (let k = 0; k < 3; k++) {
        const index = old ? old.getX(offset + k) : offset + k;
        point.fromBufferAttribute(positions, index).applyMatrix4(node.matrixWorld);
        if (!replacedTownPoint(point.x, point.y, point.z)) replace = false;
      }
      if (replace) {
        removed++;
        continue;
      }
      for (let k = 0; k < 3; k++) kept.push(old ? old.getX(offset + k) : offset + k);
    }
    geometry.setIndex(kept);
  });
  return removed;
}

export type TownArtLight = { material: THREE.MeshStandardMaterial; tint: THREE.Color; gain: number; scatter?: number };

export function prepareTownArt(group: THREE.Group): TownArtLight[] {
  const lights: TownArtLight[] = [],
    seen = new Set<THREE.Material>();
  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const material of [node.material].flat()) {
      if (!(material instanceof THREE.MeshStandardMaterial) || seen.has(material)) continue;
      seen.add(material);
      const role = typeof material.userData.da_role === "string" ? material.userData.da_role : material.name;
      if (role.startsWith("DA light")) {
        lights.push({
          material,
          tint: new THREE.Color(role.endsWith("mint") ? TOWN_NIGHT_PALETTE.turquoise : TOWN_NIGHT_PALETTE.pink),
          gain: 2.4,
        });
      } else if (role === "DA gummy bear") {
        if (material instanceof THREE.MeshPhysicalMaterial) {
          material.transmission = 0.38;
          material.thickness = 0.035;
          material.attenuationColor.set("#eeb333");
          material.attenuationDistance = 0.08;
          material.roughness = 0.16;
        }
        // A small warm scattering term keeps the yellow legible against the pink water.
        lights.push({ material, tint: new THREE.Color("#f6d85b"), gain: 0.18, scatter: 0.18 });
      }
    }
  });
  return lights;
}

export function lightTownArt(lights: readonly TownArtLight[], night: number): void {
  for (const { material, tint, gain, scatter = 0 } of lights) {
    material.emissive.copy(tint);
    material.emissiveIntensity = scatter + night * gain;
  }
}
