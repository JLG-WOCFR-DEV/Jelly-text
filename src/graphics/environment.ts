import * as THREE from "three/webgpu";
import { float, uv } from "three/tsl";
import { daylight, type Daylight, type Rgb } from "./daylight.ts";

/** Baked softboxes adapted from Softie (MIT); attribution in THIRD_PARTY.md. */
export type SceneEnvironment = {
  setSalon: (active: boolean) => void; setBasin: (active: boolean) => void; setCandy: (active: boolean, extent?: number) => void;
  setDaylight: (day: Daylight) => void; setPresetEnvironment: (level: number) => void; dispose: () => void;
};

export function createEnvironment(renderer: THREE.WebGPURenderer, scene: THREE.Scene): SceneEnvironment {
  scene.background = new THREE.Color("#E9ECE7");
  scene.fog = new THREE.Fog("#E9ECE7", 1.55, 3.4);
  const studio = new THREE.Scene(); studio.background = new THREE.Color(0x8e98a4);
  const cards: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicNodeMaterial>[] = [];
  const card = (x: number, y: number, z: number, width: number, height: number, strength: number) => {
    const material = new THREE.MeshBasicNodeMaterial();
    const q = uv().sub(.5).mul(2).abs().pow(4);
    const feather = q.x.add(q.y).pow(.25).smoothstep(.7, 1).oneMinus();
    material.colorNode = float(.42).add(feather.mul(strength));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.position.set(x, y, z); mesh.lookAt(0, 0, 0); studio.add(mesh); cards.push(mesh);
  };
  card(-3.6, 5.0, 3.1, 5.4, 6.6, 8.0);
  card(4.4, 3.6, 2.6, 3.6, 5.8, 6.0);
  card(0.2, 6.0, -0.6, 4.6, 1.8, 2.2);
  card(0.8, 1.6, -5.4, 2.6, 3.6, 1.35);
  card(-6.0, 0.5, -1.4, 1.4, 4.6, -.16);
  card(6.0, 0.6, -1.2, 1.4, 4.6, -.14);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, .015, .1, 40, { size: 256 });
  cards.forEach(mesh => { mesh.geometry.dispose(); mesh.material.dispose(); });
  scene.environment = target.texture; scene.environmentIntensity = .82;
  const hemi = new THREE.HemisphereLight(0xf4f7fb, 0x6d6e74, .13); scene.add(hemi);
  // The decor sets a base look; the time of day modifies it, never accumulating.
  const base = { background: "#E9ECE7", near: 1.55, far: 3.4, environment: .82, hemiSky: "#f4f7fb", hemiGround: "#6d6e74", hemi: .13 };
  let day: Daylight = daylight(undefined);
  const color = new THREE.Color();
  const tinted = (hex: string, tint: Rgb) => new THREE.Color(hex).multiply(color.setRGB(tint[0], tint[1], tint[2], THREE.SRGBColorSpace));
  const apply = () => {
    const sky = new THREE.Color(base.background).lerp(color.setRGB(day.sky[0], day.sky[1], day.sky[2], THREE.SRGBColorSpace), day.skyAmount);
    scene.background = sky;
    scene.fog = new THREE.Fog(sky.clone(), base.near, base.far);
    scene.environmentIntensity = base.environment * day.envGain;
    hemi.color.copy(tinted(base.hemiSky, day.hemiTint)); hemi.groundColor.copy(tinted(base.hemiGround, day.hemiTint));
    hemi.intensity = base.hemi * day.hemiGain;
  };
  let salon = false, candy = false, basin = false, extent = 1;
  const decor = () => {
    Object.assign(base, candy
      // The candy diorama sits in a warm sugared-cream studio; pastel sugar needs less grey studio light.
      // A larger decor (the town) pushes the fog back, but its far side still melts the ground's edge into the sky.
      ? { background: "#f3e6d3", near: extent > 1 ? 6 : 3.4, far: extent > 1 ? 12 : 8, environment: .45, hemiSky: "#fff4e6", hemiGround: "#c9a98a", hemi: .32 }
      : { background: salon ? "#e7dece" : "#E9ECE7", near: basin ? 3.2 : 1.55, far: basin ? 7 : 3.4, environment: .82,
          hemiSky: salon ? "#fff3de" : "#f4f7fb", hemiGround: salon ? "#9a8267" : "#6d6e74", hemi: .13 });
    apply();
  };
  return {
    setSalon(active) { salon = active; decor(); },
    setCandy(active, size = 1) { candy = active; extent = size; decor(); },
    setBasin(active) { basin = active; decor(); },
    setDaylight(next) { day = next; apply(); },
    setPresetEnvironment(level) { if (!candy) { base.environment = level; apply(); } },
    dispose() { scene.remove(hemi); target.dispose(); pmrem.dispose(); }
  };
}
