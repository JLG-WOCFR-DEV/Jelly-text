import { TownLand } from "../src/graphics/town-land.ts";
import { SceneLighting } from "../src/graphics/lighting.ts";
import type { CausticField } from "../src/graphics/caustics.ts";
import { daylight } from "../src/graphics/daylight.ts";
import * as THREE from "three/webgpu";
let assertions = 0;
function assert(ok: unknown, text: string) {
  assertions++;
  if (!ok) throw new Error(text);
}
const town = new TownLand("unused.glb");
town.group.visible = true;
town.setDaylight(daylight(23));
assert(
  town.nightEffects().pointLights === 1 && town.nightEffects().lampPools === 4,
  "normal night renders one point light and four pools",
);
assert(
  town.nightAtmosphere().swarms === 5 &&
    town.nightAtmosphere().fireflies === 45 &&
    town.nightAtmosphere().chimneys === 9,
  "night brings five distinct swarms and the existing nine chimneys",
);
const motes = town.group.getObjectByName("town-firefly-cores") as THREE.InstancedMesh;
const light = new THREE.Vector3(1, 1, 1),
  positions = () => Array.from(motes.instanceMatrix.array);
const initial = positions();
town.update(2, false, light);
assert(
  positions().some((v, i) => v !== initial[i]),
  "fireflies move with accepted simulation time",
);
const moved = positions(),
  version = motes.instanceMatrix.version;
town.update(2, false, light);
assert(motes.instanceMatrix.version === version, "pause avoids moving or reuploading particles");
town.update(8, true, light);
assert(
  positions().some((v, i) => v !== moved[i]),
  "reduced motion still lets the tiny fireflies wander",
);
const gentle = positions(),
  gentleColors = Array.from(motes.instanceColor!.array);
town.update(10, true, light);
assert(
  positions().some((v, i) => i % 16 === 12 && v !== gentle[i]),
  "reduced motion carries each swarm through the scenery",
);
assert(
  positions().every((v, i) => i % 16 !== 13 || v === gentle[i]) &&
    Array.from(motes.instanceColor!.array).every((v, i) => v === gentleColors[i]),
  "reduced motion removes vertical flutter and brightness pulses",
);
const gentleVersion = motes.instanceMatrix.version;
town.update(10, true, light);
assert(motes.instanceMatrix.version === gentleVersion, "pause also freezes the gentle wandering");
let lights = 0;
town.group.traverse((node) => {
  if (node instanceof THREE.PointLight) lights++;
});
assert(lights === 1, "the atmosphere adds no per-particle or per-chimney point lights");
town.setEco(true);
assert(
  town.nightAtmosphere().fireflies === 15 && town.nightAtmosphere().chimneys === 0,
  "Eco keeps every swarm with fewer fireflies and no chimney particles",
);
assert(
  town.nightEffects().pointLights === 0 && town.nightEffects().lampPools === 0,
  "Eco removes the point light and all pools from visibility",
);
const halos = town.group.getObjectByName("town-light-halos") as THREE.InstancedMesh;
assert(halos.visible && halos.count === 4, "Eco keeps the four soft lamp halos");
town.setEco(false);
assert(
  town.nightEffects().pointLights === 1 && town.nightEffects().lampPools === 4,
  "leaving Eco restores the normal night effects",
);
town.setDaylight(daylight(13));
assert(
  town.nightEffects().pointLights === 0 && town.nightEffects().lampPools === 0,
  "daytime submits none of the dark night effects",
);
assert(town.nightAtmosphere().fireflies === 0, "daytime submits no atmosphere draws");
const dayVersion = motes.instanceMatrix.version;
town.update(12, false, light);
assert(motes.instanceMatrix.version === dayVersion, "daytime performs no particle updates");
town.setDaylight(daylight(23));
town.group.visible = false;
assert(town.nightAtmosphere().swarms === 0, "leaving the village hides all swarms");
town.dispose();
town.dispose();
assert(!town.group.children.length, "resources are removed exactly once");
const lightScene = new THREE.Scene();
const fakeCaustics = { setLight() {} } as unknown as CausticField;
const lighting = new SceneLighting(lightScene, fakeCaustics);
assert(
  lighting.light.castShadow && lighting.light.shadow.mapSize.x === 1024,
  "normal lighting enables 1024 shadow map",
);
lighting.light.shadow.needsUpdate = false;
lighting.setEco(true);
lighting.invalidateShadow();
assert(
  !lighting.light.castShadow && lighting.light.shadow.mapSize.x === 512 && !lighting.light.shadow.needsUpdate,
  "eco lighting disables shadow casting and skips shadow invalidation",
);
lighting.setEco(false);
assert(
  lighting.light.castShadow && lighting.light.shadow.mapSize.x === 1024 && lighting.light.shadow.needsUpdate,
  "leaving eco restores shadow casting and invalidates the shadow map",
);
lighting.dispose();
const ecoLighting = new SceneLighting(lightScene, fakeCaustics, { eco: true });
assert(
  !ecoLighting.light.castShadow && ecoLighting.light.shadow.mapSize.x === 512,
  "initial eco lighting starts with shadows disabled",
);
ecoLighting.dispose();
console.log(`verify-town-eco: ${assertions} assertions passed`);
