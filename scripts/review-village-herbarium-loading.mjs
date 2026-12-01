import { review, assert, ready, state } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument, validateScene } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { herbariumLeaves, WalkPlacement } from "#world/herbarium-placement.ts";
import { FROST_APPROACHES } from "#sim/frost.ts";
import { dryPoint } from "#sim/items.ts";

await review("village-herbarium-loading", async ({ browser, base, report, shot }) => {
  const frost = process.argv.includes("--frost"),
    place = frost ? (doc) => new WalkPlacement(FROST_APPROACHES).resolve(doc) : herbariumLeaves,
    doc = createVillageDocument(),
    date = new Date(frost ? "2026-12-02T10:00:00+01:00" : "2026-10-24T10:00:00+02:00"),
    save = initialVillage(date);
  const statusKey = frost ? "frostPlacement" : "herbariumPlacement",
    pointsKey = frost ? "frostSites" : "herbariumLeaves";
  report.walk = frost ? "frost" : "praline";
  const expected = place(doc);
  // Cover all original locations: this must use the real navigation solver, not
  // bypass it with three preselected points to meet the loading budget.
  for (const [i, p] of expected.entries())
    doc.objects.push({
      ...doc.objects[0],
      id: `loading-blocker-${i}`,
      mascot: undefined,
      mascotShape: undefined,
      companionId: undefined,
      prop: "block",
      position: [p.x, 0.18, p.z],
      geometry: { ...doc.defaults.geometry, size: 0.65 },
    });
  validateScene(doc);
  const relocated = place(doc);
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(page, date);
  await page.addInitScript(
    ({ doc, save }) => {
      localStorage.clear();
      localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
      localStorage.setItem("jelly-village-v1", JSON.stringify(save));
      indexedDB.deleteDatabase("jelly-save");
      const NativeWorker = Worker,
        probe = (window.__herbariumLoading = {
          queued: [],
          requests: 0,
          replies: 0,
          frames: 0,
          ticks: 0,
          sentAt: 0,
          elapsedMs: 0,
          postMs: 0,
          url: "",
        });
      window.Worker = class extends NativeWorker {
        constructor(url, options) {
          super(url, options);
          this.herbarium = String(url).includes("herbarium-placement.worker");
          if (this.herbarium) {
            probe.url = String(url);
            this.addEventListener("message", () => {
              probe.replies++;
              probe.elapsedMs = performance.now() - probe.sentAt;
            });
          }
        }
        postMessage(message, ...rest) {
          if (!this.herbarium) return super.postMessage(message, ...rest);
          probe.requests++;
          probe.queued.push(() => {
            probe.sentAt = performance.now();
            const start = performance.now();
            super.postMessage(message, ...rest);
            probe.postMs = performance.now() - start;
            const frame = () => {
              if (probe.replies) return;
              probe.frames++;
              requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
            const tick = () => {
              if (probe.replies) return;
              probe.ticks++;
              setTimeout(tick, 0);
            };
            setTimeout(tick, 0);
          });
        }
      };
    },
    { doc, save },
  );
  await page.goto(base);
  await ready(page);
  const before = await state(page),
    queued = await page.evaluate(() => window.__herbariumLoading.queued.length);
  assert(
    queued === 1 && before[statusKey] === "pending" && JSON.parse(before[pointsKey]).length === 0,
    "loading completes before the planner can reply, without unqualified observation spots",
  );
  await page.getByTestId("village-herbarium").click();
  await page.getByRole("dialog", { name: frost ? "Promenade du givre" : "Herbier de praliné", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await shot(page, "01-village-jouable-placement-en-attente");
  await page.evaluate(() => window.__herbariumLoading.queued.shift()());
  await page.waitForFunction(
    (key) => document.querySelector("canvas[data-engine]").dataset[key] === "ready",
    statusKey,
  );
  const leaves = JSON.parse((await state(page))[pointsKey]);
  report.positions = { expected: relocated, actual: leaves };
  assert(
    JSON.stringify(leaves) === JSON.stringify(relocated),
    "the actual Worker returns the same reachable relocated leaves as the qualified CPU solver",
  );
  assert(
    leaves.length === 3 && leaves.every((p) => dryPoint(doc, p.x, p.z, 0.035)),
    "all three blocked leaves reappear on dry land",
  );
  const probe = await page.evaluate(() => {
    const { queued, ...metrics } = window.__herbariumLoading;
    return metrics;
  });
  report.loading = probe;
  assert(
    probe.requests === 1 && probe.replies === 1 && probe.frames > 0 && probe.ticks > 0 && probe.postMs < 50,
    "animation and event loop keep running during the actual worker computation",
  );
  await shot(page, "02-feuilles-replacees-sans-bloquer", probe);
  await page.getByTestId("village-herbarium").click();
  await page.keyboard.press("Escape");
  assert(
    (await page.evaluate(() => window.__herbariumLoading.requests)) === 1,
    "opening and closing the book does not start a second grid",
  );
  await page.close();
});
