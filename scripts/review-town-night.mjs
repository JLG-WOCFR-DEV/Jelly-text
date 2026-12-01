import { review, assert } from "./review-012-helpers.mjs";
import { townDocument, loadTownFixture, frameTownCamera, canvasState } from "./town-review-kit.mjs";
import { TOWN } from "../src/physics/town-layout.ts";
import { readFile } from "node:fs/promises";
const before = process.argv[4] ? JSON.parse(await readFile(process.argv[4], "utf8")) : null;
await review("town-night", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  const requests = [];
  page.on("request", (r) => {
    if (r.resourceType() === "image") requests.push(r.url());
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("favicon")) report.errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.p95, null, {
    timeout: 120000,
  });
  assert(
    !requests.some((url) => url.includes("town-lightmap-night")),
    "the day first visit does not request the night atlas",
  );
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  const f = TOWN.fountain,
    l = TOWN.lamps[0];
  const views = [
    ["ensemble", { target: [-0.1, 0.06, 0], position: [1.65, 1.5, 2.4] }],
    ["place", { target: [f.x, 0.11, f.z], position: [f.x + 0.32, 0.37, f.z + 0.58] }],
    ["lampadaire", { target: [l.x, 0.1, l.z], position: [l.x + 0.16, 0.25, l.z + 0.34] }],
  ];
  for (const [name, camera] of views) {
    await frameTownCamera(page, camera, 23);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await shot(page, name, { state: await canvasState(page) });
  }
  report.nightAtlasRequestsBeforeReload = requests.filter((url) => url.includes("town-lightmap-night"));
  if (before)
    assert(
      report.nightAtlasRequestsBeforeReload.length === 1,
      "the three night views share one on-demand atlas request",
    );
  report.performance = [];
  const positions = [
    [-0.08, 0.115, -0.08],
    [-0.42, 0.115, -0.02],
    [0.46, 0.115, -0.08],
    [0.03, 0.115, 0.2],
  ];
  for (const count of [1, 4]) {
    const doc = townDocument(),
      ghost = doc.objects[0];
    doc.light.hour = 23;
    doc.quality = "auto";
    doc.fusionMode = "off";
    doc.objects = positions.slice(0, count).map((position, i) => ({
      ...structuredClone(ghost),
      id: `night-ghost-${i}`,
      companionId: `night-companion-${i}`,
      position,
    }));
    await loadTownFixture(page, doc);
    const resume = page.getByRole("button", { name: "Reprendre", exact: true });
    if (await resume.isVisible()) await resume.click();
    await page.waitForTimeout(8000);
    const windows = [];
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(3100);
      const s = await canvasState(page);
      assert(
        Number(s.bodyCount) === count && Number(s.frameSamples) === 180,
        "full performance window and actual mascot count",
      );
      windows.push({ p95: Number(s.p95), median: Number(s.median), caustic: s.caustic, quality: s.quality });
    }
    const p95 = Math.max(...windows.map((w) => w.p95));
    report.performance.push({ count, p95, windows });
    await shot(page, `performance-${count}`, { state: await canvasState(page) });
    if (before) {
      const initial = before.performance.find((p) => p.count === count).p95;
      assert(Math.abs(p95 - initial) <= 1, `${count} mascots: p95 ${p95} versus ${initial}, outside ±1 ms`);
    }
  }
});
