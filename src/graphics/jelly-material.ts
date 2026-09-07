import * as THREE from "three/webgpu";
import {
  attribute,
  cameraPosition,
  abs,
  dot,
  float,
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
  material.roughness = 0.09;
  material.transmission = 1;
  material.ior = OPTICAL.ior;
  material.thickness = 0.038;
  material.dispersion = OPTICAL.dispersion;
  material.clearcoat = 1;
  material.clearcoatRoughness = 0.13;
  material.attenuationDistance = OPTICAL.attenuationDistance;
  material.specularIntensity = 1;
  material.transparent = true;
  material.side = THREE.FrontSide;

  material.colorNode = attribute("jellyColor", "vec3");
  material.attenuationColorNode = attribute("jellyAtten", "vec3");

  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const facing = abs(dot(normalWorld, viewDir));
  material.thicknessNode = mul(
    attribute("opticalThickness", "float"),
    mix(float(0.7), float(1.32), facing),
  );

  return material;
}
