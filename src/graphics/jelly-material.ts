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
  pow,
  pmremTexture,
  smoothstep,
  uniform,
} from "three/tsl";
import { OPTICAL } from "../constants.ts";
import { probeField } from "./irradiance-probes.ts";

/** Isolated skin and the fusion weight share these targets.
 * Broad highlights stay; the gray room no longer repaints the core. */
const MASCOT_GEL = {
  roughness: 0.12,
  clearcoat: 0.24,
  clearcoatRoughness: 0.16,
  specular: 0.78,
  env: 1.25,
  // Full transmission and the original absorption keep the bubbles readable;
  // the candy look comes from the pigment curve and a lit lower rim.
  transmission: 1,
  absorption: 1,
  thicknessCore: 1.42,
  thicknessRim: 0.18,
  coreGlow: 0,
  rimGlow: 0.32,
} as const;

const environments = new WeakMap<THREE.Material, (scene: THREE.Scene) => void>();

/** Use the same scene rotation and a per-surface IBL gain throughout a union. */
export function syncJellyEnvironment(material: THREE.Material, scene: THREE.Scene): void {
  environments.get(material)?.(scene);
}

export function createJellyMaterial(mascot = false): THREE.MeshPhysicalNodeMaterial {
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

  const pigment = attribute<"vec4">("jellyColor", "vec4");
  material.colorNode = pigment.xyz;
  const optics = attribute<"vec4">("jellyAtten", "vec4");
  material.attenuationColorNode = optics.xyz;

  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const facing = abs(dot(normalWorld, viewDir));
  const grazing = mul(float(1).sub(facing), float(1).sub(facing));
  // Core absorbs; the silhouette, and especially the lower rim, stays thin and bright.
  const above = smoothstep(float(-0.45), float(0.25), normalWorld.y);
  const lowerRim = float(1).sub(above).mul(float(1).sub(facing));
  const mascotChord = mix(float(MASCOT_GEL.thicknessRim), float(MASCOT_GEL.thicknessCore), pow(facing, float(1.15)));
  const mascotThickness = mix(mascotChord, mascotChord.mul(float(0.75)), lowerRim);
  const belly = mix(pigment.xyz, min(pigment.xyz.add(float(0.07)), float(1)), lowerRim);
  // A bounded, flavor-colored scattering approximation, not another light or
  // a bloom pass. The lower grazing surface catches the warm floor's bounce;
  // the core keeps a little color when the transmitted room is dark/gray.
  // In a baked decor the floor's bounce takes its local colour and strength from the probes.
  const candyGlow = pigment.xyz
    .mul(float(MASCOT_GEL.coreGlow).add(lowerRim.mul(MASCOT_GEL.rimGlow)))
    .mul(probeField.tint(normalWorld, positionWorld));
  const candyAbsorption = pow(optics.xyz, float(MASCOT_GEL.absorption));
  // Grazing S-curves pick up a mirror highlight if roughness and spec stay uniform.
  material.roughnessNode = mix(float(0.16), float(0.34), grazing);
  material.clearcoatRoughnessNode = mix(float(0.2), float(0.42), grazing);
  material.specularIntensityNode = mix(float(0.78), float(0.28), grazing);
  material.thicknessNode = mul(optics.w, min(float(1.6), float(1).div(max(facing, float(0.55)))));

  if (!mascot) {
    // Negative alpha is reserved for mascot influence; legacy/laboratory colors
    // retain alpha=1 and therefore keep the letter calibration.
    const weight = pigment.w.negate().clamp(0, 1);
    material.colorNode = mix(pigment.xyz, belly, weight);
    material.transmissionNode = mix(float(1), float(MASCOT_GEL.transmission), weight);
    material.attenuationColorNode = mix(optics.xyz, candyAbsorption, weight);
    material.emissiveNode = candyGlow.mul(weight);
    material.roughnessNode = mix(mix(float(0.16), float(0.34), grazing), float(MASCOT_GEL.roughness), weight);
    material.clearcoatNode = mix(float(0.48), float(MASCOT_GEL.clearcoat), weight);
    material.clearcoatRoughnessNode = mix(
      mix(float(0.2), float(0.42), grazing),
      float(MASCOT_GEL.clearcoatRoughness),
      weight,
    );
    material.specularIntensityNode = mix(mix(float(0.78), float(0.28), grazing), float(MASCOT_GEL.specular), weight);
    material.thicknessNode = optics.w.mul(
      mix(min(float(1.6), float(1).div(max(facing, float(0.55)))), mascotThickness, weight),
    );
    const sceneGain = uniform(1);
    let environment: ReturnType<typeof pmremTexture> | null = null;
    environments.set(material, (scene) => {
      if (!scene.environment) return;
      if (!environment) {
        environment = pmremTexture(scene.environment);
        // Reflections take the local colour of the baked decor light (neutral outside a baked decor).
        material.envNode = environment
          .mul(mix(sceneGain, float(MASCOT_GEL.env), weight))
          .mul(probeField.tint(normalWorld, positionWorld));
        material.needsUpdate = true;
      }
      environment.value = scene.environment;
      material.envMap = scene.environment;
      material.envMapIntensity = 1;
      material.envMapRotation.copy(scene.environmentRotation);
      sceneGain.value = scene.environmentIntensity;
    });
  }

  if (mascot) {
    material.name = "mascot-gel";
    material.colorNode = belly;
    material.transmissionNode = float(MASCOT_GEL.transmission);
    material.attenuationColorNode = candyAbsorption;
    material.emissiveNode = candyGlow;
    material.envMapIntensity = MASCOT_GEL.env;
    material.transparent = false;
    material.roughnessNode = float(MASCOT_GEL.roughness);
    material.clearcoat = MASCOT_GEL.clearcoat;
    material.clearcoatRoughnessNode = float(MASCOT_GEL.clearcoatRoughness);
    material.specularIntensityNode = float(MASCOT_GEL.specular);
    material.thicknessNode = optics.w.mul(mascotThickness);
    // Same scene environment as before (intensity MASCOT_GEL.env), tinted by the baked decor probes.
    let environment: ReturnType<typeof pmremTexture> | null = null;
    environments.set(material, (scene) => {
      if (!scene.environment) return;
      if (!environment) {
        environment = pmremTexture(scene.environment);
        material.envNode = environment.mul(probeField.tint(normalWorld, positionWorld));
        material.needsUpdate = true;
      }
      environment.value = scene.environment;
      if (material.envMap !== scene.environment) {
        material.envMap = scene.environment;
        material.needsUpdate = true;
      }
      material.envMapRotation.copy(scene.environmentRotation);
    });
  }
  return material;
}
