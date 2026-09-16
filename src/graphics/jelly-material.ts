import * as THREE from "three/webgpu";
import {
  attribute,
  cameraPosition,
  abs,
  dot,
  float,
  min,
  max,
  mix,
  mul,
  normalize,
  normalWorld,
  positionWorld,
} from "three/tsl";
import { OPTICAL } from "../constants.ts";

export function createJellyMaterial(): THREE.MeshPhysicalNodeMaterial {
  const material = new THREE.MeshPhysicalNodeMaterial();
  material.name = "jelly-physical";
  material.metalness = 0;
  material.roughness = 0.14;
  material.transmission = 1;
  material.ior = OPTICAL.ior;
  // Thickness stays on the letter/drop scale (~BLOB_RADIUS), not Softie's larger world.
  material.thickness = 0.05;
  material.dispersion = 0;
  material.clearcoat = 0.48;
  material.clearcoatRoughness = 0.22;
  material.attenuationDistance = OPTICAL.attenuationDistance;
  material.specularIntensity = 0.72;
  material.transparent = true;
  material.side = THREE.FrontSide;

  material.colorNode = attribute("jellyColor", "vec3");
  const optics = attribute<"vec4">("jellyAtten", "vec4");
  material.attenuationColorNode = optics.xyz;

  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const facing = abs(dot(normalWorld, viewDir));
  const grazing = mul(float(1).sub(facing), float(1).sub(facing));
  // Grazing S-curves pick up a mirror highlight if roughness and spec stay uniform.
  material.roughnessNode = mix(float(0.16), float(0.34), grazing);
  material.clearcoatRoughnessNode = mix(float(0.2), float(0.42), grazing);
  material.specularIntensityNode = mix(float(0.78), float(0.28), grazing);
  material.thicknessNode = mul(
    optics.w,
    min(float(1.6), float(1).div(max(facing, float(0.55)))),
  );

  return material;
}
