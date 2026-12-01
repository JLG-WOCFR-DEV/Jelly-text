import { execFileSync } from "node:child_process";
import { readdirSync, lstatSync, existsSync } from "node:fs";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const baseline = "c85e35f",
  expected = "/Volumes/Dev/Code/Jelly-text-codex-015";
if (process.cwd() !== expected || git("branch", "--show-current") !== "codex/015-deblocages")
  throw new Error("Le contrôle doit rester dans le worktree 015 et sa branche.");
const protectedFiles = [
  "src/graphics/town-land.ts",
  "src/graphics/lighting.ts",
  "src/graphics/environment.ts",
  "scripts/bake-town.py",
  "scripts/build-town.py",
  "scripts/build-candy.py",
  ...readdirSync("src/assets")
    .filter((name) => name.endsWith(".glb"))
    .map((name) => "src/assets/" + name),
];
const protectedHashes = protectedFiles.map((file) => ({
  file,
  baseline: git("ls-tree", "--format=%(objectname)", baseline, "--", file) || null,
  current: existsSync(file) ? git("hash-object", file) : null,
}));
if (protectedHashes.some((row) => row.baseline !== row.current))
  throw new Error("Un fichier réservé à Claude ou un modèle a changé.");
const changed = git("diff", "--name-only", baseline).split("\n").filter(Boolean);
const unexpectedPhysics = changed.filter(
  (file) =>
    file.startsWith("src/physics/") && !["src/physics/scene-solids.ts", "src/physics/town-layout.ts"].includes(file),
);
if (unexpectedPhysics.length) throw new Error("Autre physique modifiée : " + unexpectedPhysics.join(", "));
if (!lstatSync("node_modules").isSymbolicLink()) throw new Error("Le lien node_modules doit être conservé.");
if (changed.some((file) => file === "package-lock.json")) throw new Error("Le verrou npm ne doit pas changer.");
console.log(
  JSON.stringify(
    {
      baseline,
      checkedProductHead: git("rev-parse", "HEAD"),
      branch: git("branch", "--show-current"),
      cwd: process.cwd(),
      protectedUnchanged: true,
      protectedHashes,
      unexpectedPhysics,
      nodeModulesSymlink: true,
      packageLockUnchanged: true,
      sourceFilesChanged: changed.filter((file) => file.startsWith("src/")),
    },
    null,
    2,
  ),
);
