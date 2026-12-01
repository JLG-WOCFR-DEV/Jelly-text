import { execFileSync } from "node:child_process";
import { review, assert, state } from "./review-012-helpers.mjs";
import { freshVillage } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { observeFrost, matchFrost, frostRitual, receiveFrostGift } from "#sim/frost.ts";
import { decorSpec } from "#sim/catalogue.ts";
import { dayEvents } from "#sim/events.ts";
import { residentBudget } from "#sim/schedule.ts";
await review("village-performance", async ({ browser, base, report, shot }) => {
  report.measures = [];
  const frost = process.argv.includes("--frost"),
    festival = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`).find(
      (d) => dayEvents(d).festival,
    );
  const dates = frost
    ? [
        ["jour", "2026-12-02T10:00:00+01:00"],
        ["nuit", `${festival}T23:00:00+01:00`],
      ]
    : [
        ["jour", "2026-10-22T10:00:00+02:00"],
        ["nuit-calme", "2026-10-22T23:00:00+02:00"],
        ["festival", "2026-10-29T23:00:00+01:00"],
      ];
  report.frost = frost;
  report.dates = dates;
  for (const quality of process.argv.includes("--balanced")
    ? ["balanced"]
    : process.argv.includes("--eco")
      ? ["eco"]
      : ["auto", "balanced", "eco"])
    for (const [kind, date] of dates) {
      const options = { date: new Date(date), quality };
      if (frost) {
        const doc = createVillageDocument(),
          save = initialVillage(options.date),
          spec = decorSpec("frostlantern");
        observeFrost(save, "bakery");
        observeFrost(save, "tea");
        matchFrost(save, "bakery", "tea");
        frostRitual(save, "light");
        receiveFrostGift(save);
        save.pockets = [];
        doc.objects.push({
          ...doc.objects[0],
          id: "frost-performance-lantern",
          mascot: undefined,
          mascotShape: undefined,
          companionId: undefined,
          prop: spec.prop,
          decorItem: "frostlantern",
          geometry: { ...doc.defaults.geometry, size: spec.size },
          position: [-0.36, 0.18, -0.18],
        });
        options.doc = doc;
        options.save = save;
      }
      const page = await freshVillage(browser, base, report, options);
      await page.waitForTimeout(8000);
      if (frost)
        assert(
          (await state(page)).frostActive === "true" && (await state(page)).frostPlacement === "ready",
          "winter performance includes facade crystals, the ritual lantern and the installed souvenir",
        );
      assert(
        await page.evaluate(
          () =>
            !window.__pwClock &&
            requestAnimationFrame.toString().includes("[native code]") &&
            performance.now.toString().includes("[native code]"),
        ),
        "native RAF performance clock",
      );
      const load = execFileSync("sysctl", ["-n", "vm.loadavg"], { encoding: "utf8" }).trim();
      const sampleMs = !frost && quality !== "eco" && kind !== "festival" ? 180000 : 30000;
      const result = await page.evaluate(
        (sampleMs) =>
          new Promise((resolve) => {
            const intervals = [],
              counts = [];
            let last = performance.now(),
              start = last;
            function tick(now) {
              intervals.push(now - last);
              last = now;
              counts.push(Number(document.querySelector("canvas[data-engine]").dataset.villageOutside));
              if (now - start < sampleMs) requestAnimationFrame(tick);
              else {
                intervals.sort((a, b) => a - b);
                resolve({
                  frames: intervals.length,
                  median: intervals[Math.floor(intervals.length * 0.5)],
                  p95: intervals[Math.floor(intervals.length * 0.95)],
                  outsideMin: Math.min(...counts),
                  outsideMax: Math.max(...counts),
                });
              }
            }
            requestAnimationFrame(tick);
          }),
        sampleMs,
      );
      const expectedOutside = kind === "nuit-calme" ? 0 : residentBudget(quality === "eco");
      report.measures.push({ quality, kind, load, sampleMs, expectedOutside, ...result });
      await shot(page, `${quality}-${kind}`, { state: await state(page) });
      await page.close();
    }
  for (const measure of report.measures) {
    assert(measure.outsideMax <= residentBudget(measure.quality === "eco"), "population cap");
    if (measure.quality !== "eco") {
      assert(
        measure.outsideMin === measure.expectedOutside && measure.outsideMax === measure.expectedOutside,
        `${measure.quality} ${measure.kind} keeps the scheduled population throughout`,
      );
      assert(measure.p95 <= 20, `${measure.kind} ${measure.quality} p95 ${measure.p95}`);
    }
  }
});
