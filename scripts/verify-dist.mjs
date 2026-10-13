import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

function assert(value, message) {
  if (!value) throw new Error(message);
}

const htmlPath = join("dist", "index.html");
assert(existsSync(htmlPath), "vite build writes dist/index.html");
const html = readFileSync(htmlPath, "utf8");
assert(!html.includes("/src/"), "production HTML does not point at /src");
assert(!html.includes('src="/assets/'), "asset URLs are relative so a static host can serve a subfolder");
assert(/src="(?:\.\/)?assets\//.test(html), "script assets live next to index.html");
const assets = existsSync(join("dist", "assets")) ? readdirSync(join("dist", "assets")) : [];
assert(assets.some((name) => name.endsWith(".js")), "the bundle includes a JS module");
assert(assets.some((name) => name.endsWith(".css")), "the bundle includes CSS");
assert(assets.some((name) => name.startsWith("salon-") && name.endsWith(".glb")), "the production build includes the authored salon model");
const js = assets.filter(name => name.endsWith(".js")).map(name => readFileSync(join("dist", "assets", name), "utf8")).join("\n");
for (const material of ["travertine", "parquet"]) for (const map of ["color", "normal", "roughness", "ao"]) {
  const prefix = `${material}-${map}-`;
  const file = assets.find(name => name.startsWith(prefix) && name.endsWith(".webp"));
  // Vite may inline the small AO map. Both forms are local and work offline.
  const inline = !file && readFileSync(join("src", "assets", "floors", `${material}-${map}.webp`)).toString("base64");
  assert(file ? js.includes(file) : js.includes(`data:image/webp;base64,${inline}`), `production includes ${material}/${map}`);
}
console.log(`verify-dist: ${assets.length} assets, relative URLs ok`);
