import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function assert(value, message) {
  if (!value) throw new Error(message);
}

const htmlPath = join("dist", "index.html");
for (const name of ["draco_decoder.js", "draco_wasm_wrapper.js", "draco_decoder.wasm"]) {
  assert(
    readFileSync(join("dist", "draco", name)).equals(
      readFileSync(join("node_modules/three/examples/jsm/libs/draco/gltf", name)),
    ),
    `local Draco ${name} matches Three.js`,
  );
}
for (const [name, budget] of [
  ["town", 2_500_000],
  ["candy", 1_200_000],
]) {
  const bytes = readFileSync(join("src", "assets", `${name}.glb`));
  assert(bytes.length <= budget, `${name} GLB fits its download budget`);
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  assert(gltf.extensionsRequired?.includes("KHR_draco_mesh_compression"), `${name} requires local Draco`);
  assert(gltf.meshes.length <= 16, `${name} stays merged by material`);
}
assert(existsSync(htmlPath), "vite build writes dist/index.html");
const html = readFileSync(htmlPath, "utf8");
assert(!html.includes("/src/"), "production HTML does not point at /src");
assert(!html.includes('src="/assets/'), "asset URLs are relative so a static host can serve a subfolder");
assert(/src="(?:\.\/)?assets\//.test(html), "script assets live next to index.html");
const gamePath = join("dist", "apps", "game", "index.html");
assert(existsSync(gamePath), "vite build writes the game page");
const gameHtml = readFileSync(gamePath, "utf8");
assert(
  gameHtml.includes('data-profile="game"') && !gameHtml.includes("/src/") && !/(?:src|href)="\/assets\//.test(gameHtml),
  "game page keeps its profile and relative asset URLs",
);
assert(/src="\.\.\/\.\.\/assets\//.test(gameHtml), "game scripts resolve to the shared assets folder");
const assets = existsSync(join("dist", "assets")) ? readdirSync(join("dist", "assets")) : [];
assert(!assets.some((name) => /^draco_/.test(name)), "decoder copies only live in dist/draco, never assets");
for (const name of assets.filter((name) => /^index-.*\.js$/.test(name))) {
  const bytes = readFileSync(join("dist", "assets", name)).byteLength;
  assert(bytes <= 1_000_000, `entry bundle ${name} fits 1.0 MB (${bytes} bytes)`);
}
assert(
  assets.some((name) => name.endsWith(".js")),
  "the bundle includes a JS module",
);
assert(
  assets.some((name) => name.endsWith(".css")),
  "the bundle includes CSS",
);
assert(
  assets.some((name) => name.startsWith("salon-") && name.endsWith(".glb")),
  "the production build includes the authored salon model",
);
const js = assets
  .filter((name) => name.endsWith(".js"))
  .map((name) => readFileSync(join("dist", "assets", name), "utf8"))
  .join("\n");
const herbariumWorker = assets.find((name) => /^herbarium-placement\.worker-.*\.js$/.test(name));
assert(
  herbariumWorker && js.includes(herbariumWorker),
  "the background herbarium worker is bundled and referenced locally",
);
for (const material of ["travertine", "parquet"])
  for (const map of ["color", "normal", "roughness", "ao"]) {
    const prefix = `${material}-${map}-`;
    const file = assets.find((name) => name.startsWith(prefix) && name.endsWith(".webp"));
    // Vite may inline the small AO map. Both forms are local and work offline.
    const inline = !file && readFileSync(join("src", "assets", "floors", `${material}-${map}.webp`)).toString("base64");
    assert(
      file ? js.includes(file) : js.includes(`data:image/webp;base64,${inline}`),
      `production includes ${material}/${map}`,
    );
  }
console.log(`verify-dist: ${assets.length} assets, relative URLs ok`);
