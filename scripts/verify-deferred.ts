import { installMiniDom } from "./verify-ui-shell-dom.ts";
installMiniDom();
import * as THREE from "three/webgpu";
import { createMockApp } from "../src/app/index.ts";
import { deferredPanel } from "../src/ui/deferred-panel.ts";
import { FloorTextures, FLOOR_MATERIALS, FLOOR_MAPS, type FloorTextureMaps } from "../src/graphics/floor-textures.ts";
import { MpmLaboratory } from "../src/lab/laboratory.ts";
let assertions = 0;
function assert(ok: unknown, message: string) {
  assertions++;
  if (!ok) throw new Error(message);
}
const flush = async () => {
  for (let i = 0; i < 25; i++) await Promise.resolve();
};
const { app } = createMockApp();
let calls = 0,
  released = 0,
  rendered = "";
type FakePanel = { element: HTMLElement; render: typeof render; dispose: () => void };
let resolve!: (value: FakePanel) => void;
const render = (state: ReturnType<typeof app.getState>) => {
  rendered = state.document.name;
};
const lazy = deferredPanel(
  app,
  (s) => s.presentation.panel === "studio",
  () => {
    calls++;
    return new Promise<FakePanel>((r) => (resolve = r));
  },
  (error) => {
    throw error;
  },
);
lazy.render(app.getState());
assert(calls === 0, "the first image never imports an unused panel");
await app.dispatch({ type: "openPanel", panel: "studio" });
lazy.render(app.getState());
lazy.render(app.getState());
assert(calls === 1, "repeated render shares one import");
await app.dispatch({ type: "renameScene", name: "État le plus récent" });
lazy.render(app.getState());
resolve({
  element: document.createElement("section"),
  render,
  dispose: () => {
    released++;
  },
});
await flush();
assert(rendered === "État le plus récent" && lazy.peek() !== null, "late import renders the latest state");
lazy.dispose();
lazy.dispose();
assert(released === 1, "loaded panel is disposed exactly once");
let lateResolve!: (value: FakePanel) => void;
const late = deferredPanel(
  app,
  () => true,
  () => new Promise<FakePanel>((r) => (lateResolve = r)),
  (error) => {
    throw error;
  },
);
late.render(app.getState());
late.dispose();
lateResolve({
  element: document.createElement("section"),
  render,
  dispose: () => {
    released++;
  },
});
await flush();
assert(released === 2 && late.peek() === null, "an import finishing after disposal releases its panel");

const maps = () =>
  Object.fromEntries(
    FLOOR_MATERIALS.map((m) => [m, Object.fromEntries(FLOOR_MAPS.map((k) => [k, new THREE.Texture()]))]),
  ) as FloorTextureMaps;
let requests = 0,
  textureReleases = 0;
let releaseTextures!: (textures: FloorTextures) => void;
const initial = maps(),
  loaded = maps();
for (const texture of [...Object.values(initial), ...Object.values(loaded)].flatMap((m) => Object.values(m)))
  texture.addEventListener("dispose", () => textureReleases++);
const floors = new FloorTextures(initial, async (material) => {
  assert(material === "parquet", "the requested floor selects only its own map set");
  requests++;
  return new Promise((r) => (releaseTextures = r));
});
assert(requests === 0, "constructing the table requests no external texture");
const a = floors.ensure("parquet"),
  b = floors.ensure("parquet");
assert(requests === 1, "concurrent uses share a floor request");
floors.dispose();
floors.dispose();
releaseTextures(new FloorTextures(loaded));
await Promise.all([a, b]);
assert(textureReleases === 16, "late textures and all placeholders are released exactly once");

const lab = new MpmLaboratory();
let geometryReleases = 0;
lab.geometry.addEventListener("dispose", () => geometryReleases++);
assert(
  lab.metrics.particles === 0 && !lab.updateSurface() && lab.proxies.length === 0,
  "the public laboratory starts without GPU particles",
);
let invalid = false;
try {
  lab.step(NaN);
} catch {
  invalid = true;
}
assert(invalid, "the lazy facade retains timestep validation before initialization");
lab.dispose();
lab.dispose();
assert(geometryReleases === 1, "the uninitialized facade releases its geometry once");
const cancelledLab = new MpmLaboratory();
const admission = cancelledLab.init({} as THREE.WebGPURenderer, app.getState().document);
cancelledLab.dispose();
let cancelled = false;
try {
  await admission;
} catch {
  cancelled = true;
}
assert(
  cancelled && cancelledLab.metrics.allocatedBufferBytes === 0,
  "disposal during the dynamic import never allocates GPU buffers",
);
console.log(`verify-deferred: ${assertions} assertions passed`);
