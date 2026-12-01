import { test } from "node:test";
import assert from "node:assert/strict";
import { checkGpu, parseGpuUsage, requireFreeGpu, GPU_BUSY_EXIT } from "./review-gpu.mjs";
const output = (percent) =>
  `"PerformanceStatistics" = {"Device Utilization %"=${percent},"Renderer Utilization %"=12,"Tiler Utilization %"=8}`;
test("reads the busiest counter across accelerators", () => {
  assert.equal(parseGpuUsage(output(12) + "\n" + output(54)).percent, 54);
  assert.equal(parseGpuUsage('"Renderer Utilization %"=31').percent, 31);
});
test("only a GPU below 30 percent qualifies a cadence measurement", () => {
  assert.equal(checkGpu({ platform: "darwin", read: () => output(29) }).status, "ready");
  assert.throws(
    () => requireFreeGpu({ platform: "darwin", read: () => output(30) }),
    (error) => error.exitCode === GPU_BUSY_EXIT && error.gpu.percent === 30 && /GPU occupé/.test(error.message),
  );
});
test("missing or unreadable counters cannot silently qualify a Mac", () => {
  assert.throws(() => checkGpu({ platform: "darwin", read: () => "" }), /Aucun compteur/);
  assert.throws(
    () =>
      checkGpu({
        platform: "darwin",
        read: () => {
          throw new Error("ioreg failed");
        },
      }),
    /ioreg failed/,
  );
});
test("other platforms report an unmeasured GPU explicitly", () => {
  assert.equal(
    checkGpu({
      platform: "linux",
      read: () => {
        throw new Error("must not run");
      },
    }).status,
    "unavailable",
  );
});

test("only performance is blocked; functional suites record a busy GPU and keep running", async () => {
  const { mkdtemp, writeFile, mkdir, readFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join, resolve } = await import("node:path");
  const { spawnSync } = await import("node:child_process");
  if (process.platform !== "darwin") return;
  const dir = await mkdtemp(join(tmpdir(), "jelly-gpu-test-"));
  try {
    const bin = join(dir, "bin");
    await mkdir(bin);
    await writeFile(join(bin, "ioreg"), `#!/bin/sh\necho '${output(54)}'\n`, { mode: 0o755 });
    const result = spawnSync(
      process.execPath,
      [resolve("scripts/run-recettes.mjs"), "http://127.0.0.1:1/", "--set", "performance", "--out", join(dir, "suite")],
      { env: { ...process.env, PATH: bin + ":" + process.env.PATH }, encoding: "utf8" },
    );
    assert.equal(result.status, GPU_BUSY_EXIT, result.stderr);
    const report = JSON.parse(await readFile(join(dir, "suite/results.json"), "utf8"));
    assert.match(report.blocked, /GPU occupé/);
    assert.equal(report.results.length, 1);
    assert.equal(report.results[0].gpu.percent, 54);
    const script = `process.argv[3]=${JSON.stringify(join(dir, "direct"))};const {review}=await import('./scripts/review-012-helpers.mjs');await review('village-performance',()=>{throw new Error('browser launched');});`;
    const direct = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      env: { ...process.env, PATH: bin + ":" + process.env.PATH },
      encoding: "utf8",
    });
    assert.equal(direct.status, GPU_BUSY_EXIT, direct.stderr);
    const review = JSON.parse(await readFile(join(dir, "direct/review.json"), "utf8"));
    assert.equal(review.gpu.percent, 54);
    assert.deepEqual(review.steps, []);
    const functional = `process.argv[3]=${JSON.stringify(join(dir, "functional"))};const {review,chromium}=await import('./scripts/review-012-helpers.mjs');chromium.launch=async()=>({on:()=>{},close:async()=>{}});await review('gpu-functional',async({report})=>{report.executed=true;});`;
    const continued = spawnSync(process.execPath, ["--input-type=module", "-e", functional], {
      env: { ...process.env, PATH: bin + ":" + process.env.PATH },
      encoding: "utf8",
    });
    assert.equal(continued.status, 0, continued.stderr);
    const recorded = JSON.parse(await readFile(join(dir, "functional/review.json"), "utf8"));
    assert.equal(recorded.executed, true);
    assert.equal(recorded.gpu.percent, 54);
    assert.equal(recorded.gpu.load.length, 3);
    // Stub only recipe child processes: this exercises the real suite's dispatch and GPU policy without a GPU scene.
    const stub = join(dir, "recipe-stub.mjs");
    await writeFile(stub, `if(process.argv[1]?.includes('/review-'))process.exit(0);`);
    const { pathToFileURL } = await import("node:url");
    const suite = spawnSync(
      process.execPath,
      [
        resolve("scripts/run-recettes.mjs"),
        "http://127.0.0.1:1/",
        "--set",
        "village",
        "--out",
        join(dir, "functional-suite"),
      ],
      {
        env: {
          ...process.env,
          PATH: bin + ":" + process.env.PATH,
          NODE_OPTIONS: `--import=${pathToFileURL(stub).href}`,
        },
        encoding: "utf8",
      },
    );
    assert.equal(suite.status, 0, suite.stderr);
    const complete = JSON.parse(await readFile(join(dir, "functional-suite/results.json"), "utf8"));
    assert.equal(complete.blocked, undefined);
    assert.ok(complete.results.length > 1);
    assert.ok(complete.results.every((result) => result.code === 0 && result.gpu.percent === 54));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
