// Plan 019, phase 1: where a village frame goes. Opens a fresh village with ?diagnostics=1 and prints the CPU stages.
// Usage: node --experimental-strip-types scripts/profile-village.mjs [base] [out] [--game] [--phone] [--night] [--seconds n]
import { review, assert } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
const night = process.argv.includes("--night"),
  seconds = Number(process.argv[process.argv.indexOf("--seconds") + 1]) || 20;
await review("profile-village", async ({ browser, base, report, shot }) => {
  const date = new Date(night ? "2026-10-29T23:00:00+01:00" : "2026-10-22T10:00:00+02:00"),
    doc = createVillageDocument();
  doc.quality = "balanced";
  const phone = process.argv.includes("--phone"),
    page = await browser.newPage(
      phone
        ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
        : { viewport: { width: 1280, height: 860 } },
    );
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(page, date);
  await page.addInitScript(
    ({ doc, save }) => {
      if (sessionStorage.getItem("seeded")) return;
      localStorage.clear();
      localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
      localStorage.setItem("jelly-village-v1", JSON.stringify(save));
      indexedDB.deleteDatabase("jelly-save");
      sessionStorage.setItem("seeded", "1");
    },
    { doc, save: initialVillage(date) },
  );
  await page.goto(new URL(process.argv.includes("--game") ? "apps/game/?diagnostics=1" : "?diagnostics=1", base).href);
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  await page.waitForTimeout(seconds * 1000);
  const canvas = await page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
  const cpu = JSON.parse(canvas.cpuStages ?? "{}"),
    fmt = (v) => (v == null ? "—" : v.toFixed(2));
  console.log("frame median", canvas.median, "p95", canvas.p95, "gpuFrame", canvas.gpuFrame ?? "—");
  for (const [k, [m, p]] of Object.entries(cpu)) console.log(k.padEnd(12), "median", fmt(m), "p95", fmt(p));
  console.log(
    "outside",
    canvas.villageOutside,
    "simulated",
    canvas.simulatedBodies,
    "bodyCount",
    canvas.bodyCount,
    "bricks",
    canvas.bricks,
    "dirty",
    canvas.dirtyBricks,
    "quality",
    canvas.quality,
    "caustic",
    canvas.caustic,
  );
  if (process.argv.includes("--game")) {
    const readout = await page.getByTestId("game-measure").textContent();
    console.log("readout", readout);
    report.readout = readout;
    assert(/p95 [0-9.]+ ms/.test(readout ?? ""), "the game page shows its frame readout");
  }
  await shot(page, "profil", {});
  report.profile = {
    night,
    median: canvas.median,
    p95: canvas.p95,
    gpuFrame: canvas.gpuFrame,
    cpu,
    outside: canvas.villageOutside,
  };
  assert(Object.keys(cpu).length, "CPU stages reported");
});
