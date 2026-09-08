import * as THREE from "three/webgpu";
import {
  attribute,
  cameraPosition,
  abs,
  dot,
  float,
  min,
  max,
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
  material.roughness = 0.09;
  material.transmission = 1;
  material.ior = OPTICAL.ior;
  material.thickness = 0.038;
  material.dispersion = 0;
  material.clearcoat = 1;
  material.clearcoatRoughness = 0.13;
  material.attenuationDistance = OPTICAL.attenuationDistance;
  material.specularIntensity = 1;
  material.transparent = true;
  material.side = THREE.FrontSide;

  material.colorNode = attribute("jellyColor", "vec3");
  const optics = attribute<"vec4">("jellyAtten", "vec4");
  material.attenuationColorNode = optics.xyz;

  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const facing = abs(dot(normalWorld, viewDir));
  material.thicknessNode = mul(
    optics.w,
    min(float(2), float(1).div(max(facing, float(0.5)))),
  );

  return material;
}
