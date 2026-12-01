import { spawnSync } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
const base = process.argv[2],
  out = process.argv[3];
if (!base || !out) throw new Error("URL et répertoire requis");
await mkdir(out, { recursive: true });
const retry = process.argv[4] === "--retry-failed";
const previous = retry ? JSON.parse(await readFile(join(out, "results.json"), "utf8")) : [];
const results = [...previous];
for (const subject of ["ergonomie", "play-first", "salon-basin", "chimere", "video-chimera"]) {
  const old = previous.find((r) => r.subject === subject);
  if (retry && old?.code === 0) continue;
  const attempt = retry ? (old?.attempts?.length ?? 1) + 1 : 1;
  const target = retry ? join(out, `retry-${attempt}`) : out;
  await mkdir(target, { recursive: true });
  const start = Date.now(),
    result = spawnSync(process.execPath, [`scripts/review-${subject}.mjs`, base, join(target, subject)], {
      encoding: "utf8",
      timeout: 360000,
      killSignal: "SIGKILL",
    });
  await writeFile(join(target, subject + ".log"), (result.stdout ?? "") + (result.stderr ?? ""));
  const entry = { subject, code: result.status, seconds: (Date.now() - start) / 1000, error: result.error?.message };
  if (retry) {
    entry.attempts = [...(old?.attempts ?? [old]).filter(Boolean), { ...entry }];
    entry.artifact = `retry-${attempt}/${subject}`;
  }
  const index = results.findIndex((r) => r.subject === subject);
  if (index >= 0) results[index] = entry;
  else results.push(entry);
  await writeFile(join(out, "results.json"), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(entry));
}
if (results.some((r) => r.code !== 0)) process.exitCode = 1;
