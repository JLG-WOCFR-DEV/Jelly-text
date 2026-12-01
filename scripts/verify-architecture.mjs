// Plan 019: the pure packages never see three, the DOM or the app shells, and depend on each other in one direction.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

let assertions = 0;
function assert(value, message) {
  assertions++;
  if (!value) throw new Error(message);
}

const root = path.resolve(import.meta.dirname, "..");
/** Which packages each pure package may import. Anything else under packages/ or apps/ is refused. */
const ALLOWED = { content: [], sim: ["content"], world: ["content", "sim"], save: ["content", "sim"] };
/** Legacy modules still under src/ that pure packages may reach until phase 2 moves the world and the jelly engine. */
const LEGACY = [
  "src/app/types.ts",
  "src/app/scene.ts",
  "src/app/floor.ts",
  "src/physics/",
  "src/sdf/",
  "src/flavors.ts",
  "src/constants.ts",
  "src/explore.ts",
  "src/gel-touch.ts",
];
const FORBIDDEN = /^(three|three\/.*)$/;

const specifiers = (file) =>
  [...fs.readFileSync(file, "utf8").matchAll(/(?:from\s*|import\s*\(\s*|^import\s+)["']([^"']+)["']/gm)].map(
    (m) => m[1],
  );
const legacy = [];
for (const pkg of Object.keys(ALLOWED)) {
  const dir = path.join(root, "packages", pkg);
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    if (!name.endsWith(".ts")) continue;
    const file = path.join(dir, name),
      rel = path.relative(root, file);
    for (const spec of specifiers(file)) {
      assert(!FORBIDDEN.test(spec), `${rel} importe ${spec}`);
      if (spec.startsWith("#")) {
        const target = spec.slice(1).split("/")[0];
        assert(target === pkg || ALLOWED[pkg].includes(target), `${rel} : ${pkg} ne peut pas dépendre de ${target}`);
        continue;
      }
      if (!spec.startsWith(".")) continue;
      const resolved = path.relative(root, path.resolve(path.dirname(file), spec));
      if (resolved.startsWith(`packages/${pkg}/`)) continue;
      assert(
        !resolved.startsWith("packages/") && !resolved.startsWith("apps/"),
        `${rel} contourne la règle par ${spec}`,
      );
      assert(
        LEGACY.some((prefix) => resolved.startsWith(prefix)),
        `${rel} importe ${resolved}, hors des modules purs autorisés`,
      );
      legacy.push(resolved);
    }
  }
}

// Each app assembles packages and src/; neither reaches into the other app.
for (const app of fs.existsSync(path.join(root, "apps")) ? fs.readdirSync(path.join(root, "apps")) : []) {
  const dir = path.join(root, "apps", app);
  if (!fs.statSync(dir).isDirectory()) continue;
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    if (!/\.(ts|html)$/.test(name)) continue;
    const file = path.join(dir, name),
      rel = path.relative(root, file);
    for (const spec of [
      ...specifiers(file),
      ...[...fs.readFileSync(file, "utf8").matchAll(/src="([^"]+)"/g)].map((m) => m[1]),
    ]) {
      if (!spec.startsWith(".")) continue;
      const resolved = path.relative(root, path.resolve(path.dirname(file), spec));
      assert(
        !resolved.startsWith("apps/") || resolved.startsWith(`apps/${app}/`),
        `${rel} importe une autre application : ${resolved}`,
      );
    }
  }
}

// Plan 020, A5: the game never mounts the editor. From its entry, static imports reach only these interface modules;
// the Studio's chrome, toolbar and panels are loaded by the Studio alone. Type-only and dynamic imports cost nothing.
const GAME_UI = [
  "announcer.ts",
  "controls.ts",
  "conversation.ts",
  "explore-pad.ts",
  "frost.ts",
  "game-chrome.ts",
  "herbarium.ts",
  "item-icons.ts",
  "pockets.ts",
  "tool-wheel.ts",
  "village.ts",
];
const statics = (file) =>
  [
    ...fs
      .readFileSync(file, "utf8")
      .replace(/^\s*\/\/.*$/gm, "")
      .matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s*)?["']([^"']+)["']/gm),
  ].map((m) => m[1]);
const resolveModule = (from, spec) => {
  const target = spec.startsWith("#")
    ? path.join(root, "packages", spec.slice(1))
    : spec.startsWith(".")
      ? path.resolve(path.dirname(from), spec)
      : null;
  return target && /\.(ts|mjs|js)$/.test(target) && fs.existsSync(target) ? target : null;
};
const reached = new Set(),
  queue = [path.join(root, "apps/game/main.ts")];
while (queue.length) {
  const file = queue.pop();
  if (reached.has(file)) continue;
  reached.add(file);
  for (const spec of statics(file)) {
    const next = resolveModule(file, spec);
    if (next) queue.push(next);
  }
}
const gameUi = [...reached]
  .map((file) => path.relative(root, file))
  .filter((rel) => rel.startsWith("src/ui/"))
  .map((rel) => rel.slice("src/ui/".length))
  .sort();
assert(
  gameUi.includes("game-chrome.ts") && reached.has(path.join(root, "src/runtime.ts")),
  "le jeu monte sa propre interface et le moteur",
);
for (const name of gameUi) assert(GAME_UI.includes(name), `le jeu atteint l'interface du Studio : src/ui/${name}`);
assert(!reached.has(path.join(root, "src/ui/chrome.ts")), "le jeu importe l'interface du Studio");
assert(!reached.has(path.join(root, "src/ui/item-icon-models.ts")), "le jeu importe la scène de génération des icônes");

// The packages compile against ES2026 plus three host functions only: a DOM global anywhere in their closure fails here.
const tsc = spawnSync(path.join(root, "node_modules/.bin/tsc"), ["-p", path.join(root, "packages/tsconfig.json")], {
  encoding: "utf8",
});
assert(tsc.status === 0, `les paquets purs touchent au DOM ou à l'hôte :\n${tsc.stdout}${tsc.stderr}`);

console.log(
  `verify-architecture: ${assertions} assertions passed, ${new Set(legacy).size} legacy modules still reached from src/; the game reaches ${reached.size} modules, ${gameUi.length} of the interface`,
);
