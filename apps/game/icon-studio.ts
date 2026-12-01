/** Development-only scene, driven by scripts/review-render-icons.mjs. Not a game entry point. */
import * as T from "three/webgpu";
import { ICON_IDS, iconModels } from "../../src/ui/item-icon-models.ts";
const renderer = new T.WebGPURenderer({ alpha: true, antialias: true });
renderer.setSize(128, 128);
renderer.setPixelRatio(1);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
document.body.append(renderer.domElement);
await renderer.init();
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1.25, 1.25, 1.25, -1.25, 0.01, 20);
scene.add(new T.HemisphereLight(0xfff9ef, 0xa4b4a1, 2));
for (const [position, intensity] of [
  [[3, 5, 5], 3],
  [[-3, 2, 1], 1.5],
] as const) {
  const light = new T.DirectionalLight(0xffffff, intensity);
  light.position.fromArray(position);
  scene.add(light);
}
camera.position.set(3, 2.3, 5);
camera.lookAt(0, 0, 0);
const models = await iconModels();
const studio = {
  ids: ICON_IDS,
  async render(id: string) {
    if (!ICON_IDS.includes(id)) throw new Error(`Unknown portrait ${id}`);
    const model = models.model(id);
    scene.add(model);
    model.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(model),
      center = bounds.getCenter(new T.Vector3()),
      radius = bounds.getSize(new T.Vector3()).length() / 2;
    const holder = new T.Group();
    scene.add(holder);
    holder.add(model);
    holder.scale.setScalar(1 / radius);
    model.position.sub(center);
    model.updateMatrix();
    await renderer.renderAsync(scene, camera);
    const url = renderer.domElement.toDataURL("image/png");
    models.release(model);
    holder.removeFromParent();
    return url;
  },
  dispose() {
    models.dispose();
    renderer.dispose();
  },
};
declare global {
  interface Window {
    iconStudio: typeof studio;
  }
}
window.iconStudio = studio;
document.querySelector("#status")!.remove();
