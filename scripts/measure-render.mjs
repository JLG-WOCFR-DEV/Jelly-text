// Render measurement for a renderer change (three.js upgrade, quality work): the same village scene, same day and
// quality, loaded several times. Reports time to ready, frame cadence, CPU stages and GPU frame time from the
// diagnostics the app already exposes (`?diagnostics=1`). Usage: node scripts/measure-render.mjs <base> <out> [runs] [--uncapped]
// --uncapped turns vsync and Chrome's frame cap off: the frame rate then measures how much work a frame costs.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "./review-012-helpers.mjs";
import { requireFreeGpu } from "./review-gpu.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  out = process.argv[3] ?? "output/measure-render",
  runs = Number(process.argv[4] ?? 3),
  uncapped = process.argv.includes("--uncapped");
await mkdir(out, { recursive: true });
const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
};
const results = [];
let blocked;
measurements: for (const [kind, iso] of [
  ["jour", "2026-10-22T10:00:00+02:00"],
  ["nuit", "2026-10-29T23:00:00+01:00"],
])
  for (let run = 0; run < runs; run++) {
    let machine;
    try {
      machine = requireFreeGpu();
    } catch (error) {
      blocked = { status: "not-measured", gpu: error.gpu, failure: String(error) };
      process.exitCode = error.exitCode ?? 1;
      console.error(error.message);
      break measurements;
    }
    const browser = await chromium.launch({
      channel: "chrome",
      headless: false,
      args: uncapped ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : [],
    });
    try {
      const date = new Date(iso),
        doc = createVillageDocument(),
        save = initialVillage(date);
      doc.quality = "balanced";
      const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await installVillageDate(page, date);
      await page.addInitScript(
        ({ doc, save }) => {
          if (sessionStorage.getItem("measure-seeded")) return;
          localStorage.clear();
          localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
          localStorage.setItem("jelly-village-v1", JSON.stringify(save));
          indexedDB.deleteDatabase("jelly-save");
          sessionStorage.setItem("measure-seeded", "1");
        },
        { doc, save },
      );
      const start = Date.now();
      await page.goto(new URL("?diagnostics=1", base).href);
      await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 120000 });
      const ready = (Date.now() - start) / 1000;
      await page.waitForTimeout(6000);
      // Thirty seconds of native animation frames, then the app's own CPU and GPU figures.
      const cadence = await page.evaluate(
        () =>
          new Promise((resolve) => {
            const gaps = [];
            let last = performance.now();
            const t0 = last;
            const tick = (now) => {
              gaps.push(now - last);
              last = now;
              if (now - t0 < 30000) requestAnimationFrame(tick);
              else {
                gaps.sort((a, b) => a - b);
                const q = (p) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))];
                resolve({
                  frames: gaps.length,
                  fps: gaps.length / 30,
                  p50: q(0.5),
                  p95: q(0.95),
                  p99: q(0.99),
                  long: gaps.filter((g) => g > 33.4).length,
                });
              }
            };
            requestAnimationFrame(tick);
          }),
      );
      const data = await page.locator("canvas[data-engine]").evaluate((c) => ({
        cpu: c.dataset.cpuStages,
        gpu: c.dataset.gpuFrame,
        p95: c.dataset.p95,
        median: c.dataset.median,
      }));
      const load = execFileSync("sysctl", ["-n", "vm.loadavg"], { encoding: "utf8" }).trim();
      if (run === 0) await page.screenshot({ path: join(out, `${kind}.jpg`), type: "jpeg", quality: 84 });
      results.push({
        kind,
        run,
        machine,
        ready,
        ...cadence,
        gpu: data.gpu ? JSON.parse(data.gpu) : null,
        cpu: data.cpu ? JSON.parse(data.cpu) : null,
        load,
        errors,
      });
      console.log(
        kind,
        run,
        `ready ${ready.toFixed(1)} s`,
        `fps ${cadence.fps.toFixed(1)}`,
        `p95 ${cadence.p95.toFixed(1)} ms`,
        `gpu ${data.gpu}`,
        `load ${load}`,
      );
    } finally {
      await browser.close();
    }
  }
const summary = Object.fromEntries(
  ["jour", "nuit"].map((kind) => {
    const r = results.filter((x) => x.kind === kind);
    return [
      kind,
      {
        ready: median(r.map((x) => x.ready)),
        fps: median(r.map((x) => x.fps)),
        p95: median(r.map((x) => x.p95)),
        p99: median(r.map((x) => x.p99)),
        long: median(r.map((x) => x.long)),
        gpuMedian: median(r.filter((x) => x.gpu).map((x) => x.gpu[0])),
        gpuP95: median(r.filter((x) => x.gpu).map((x) => x.gpu[1])),
      },
    ];
  }),
);
await writeFile(
  join(out, "measure.json"),
  JSON.stringify({ base, runs, uncapped, summary, results, ...blocked }, null, 2),
);
console.log(JSON.stringify(summary));
