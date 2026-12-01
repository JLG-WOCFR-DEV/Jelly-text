// Plan 019, lot 6: runs the CPU tests of scripts/tests.json in parallel, one Node process each.
// Usage: node scripts/run-tests.mjs [core|floor|shapes|basin|all ...] [--filter text ...] [--jobs n] [--serial]
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const manifest = JSON.parse(readFileSync(new URL("tests.json", import.meta.url), "utf8"));
const args = process.argv.slice(2),
  groups = [],
  filters = [];
let jobs = availableParallelism();
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--filter") filters.push(args[++i]);
  else if (args[i] === "--jobs") jobs = Number(args[++i]);
  else if (args[i] === "--serial") jobs = 1;
  else groups.push(args[i]);
}
if (!groups.length) groups.push("core");
for (const group of groups)
  if (group !== "all" && !manifest[group])
    throw new Error(`Groupe inconnu : ${group} (${Object.keys(manifest).join(", ")}, all)`);
if (!Number.isInteger(jobs) || jobs < 1) throw new Error("--jobs attend un entier positif.");
const commands = (
  groups.includes("all") ? Object.values(manifest).flat() : groups.flatMap((group) => manifest[group])
).filter((command) => !filters.length || filters.some((text) => command.includes(text)));
if (!commands.length) throw new Error("Aucun test ne correspond.");

const name = (command) =>
  command
    .split(" ")[0]
    .replace(/^scripts\//, "")
    .replace(/\.(m?js|ts)$/, "") + (command.includes(" ") ? ` ${command.split(" ").slice(1).join(" ")}` : "");
const lastLine = (text) =>
  text
    .trim()
    .split("\n")
    .filter((line) => line.trim() && !/ExperimentalWarning|--trace-warnings/.test(line))
    .at(-1) ?? "";
function run(command) {
  const start = performance.now(),
    output = [];
  const child = spawn(process.execPath, ["--experimental-strip-types", ...command.split(" ")], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => output.push(chunk));
  child.stderr.on("data", (chunk) => output.push(chunk));
  return new Promise((resolve) =>
    child.on("close", (code) =>
      resolve({
        command,
        code: code ?? 1,
        seconds: (performance.now() - start) / 1000,
        output: Buffer.concat(output).toString(),
      }),
    ),
  );
}

const started = performance.now(),
  queue = [...commands],
  results = [];
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async () => {
    for (let command = queue.shift(); command; command = queue.shift()) {
      const result = await run(command);
      results.push(result);
      console.log(
        `${result.code ? "✕" : "✓"} ${name(command)} · ${result.seconds.toFixed(1)} s${result.code ? "" : ` · ${lastLine(result.output).slice(0, 110)}`}`,
      );
    }
  }),
);
const failures = results.filter((result) => result.code);
for (const failure of failures)
  console.log(`\n── ${name(failure.command)} (code ${failure.code}) ──\n${failure.output.trim()}`);
const slowest = [...results]
  .sort((a, b) => b.seconds - a.seconds)
  .slice(0, 3)
  .map((r) => `${name(r.command)} ${r.seconds.toFixed(1)} s`)
  .join(", ");
console.log(
  `\n${results.length - failures.length}/${results.length} tests verts en ${((performance.now() - started) / 1000).toFixed(1)} s, ${jobs} en parallèle. Plus lents : ${slowest}.`,
);
process.exitCode = failures.length ? 1 : 0;
