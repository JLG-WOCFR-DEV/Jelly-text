import { review, fresh, assert, state } from "./review-012-helpers.mjs";
import { focusTownPoint } from "./town-review-kit.mjs";
import { TOWN } from "../src/physics/town-layout.ts";
await review("014-x2-signatures", async ({ browser, base, report, shot }) => {
  const page = await fresh(browser, base, report);
  const cake = TOWN.buildings.find((b) => b.kind === "patisserie"),
    tea = TOWN.buildings.find((b) => b.kind === "tea");
  report.contacts = [];
  for (const [name, x, z, top] of [
    ["01-gateau", cake.x, cake.z, 0.25266],
    ["02-soucoupe", tea.x + 0.035, tea.z, 0.2006],
    ["03-tasse", tea.x, tea.z, 0.2311],
  ]) {
    await focusTownPoint(page, [x, 0.48, z], -2200);
    await page.waitForTimeout(1200);
    const s = await state(page),
      pose = s.mascot.split(",").map(Number);
    assert(
      s.grounded === "1" && Math.abs(pose[1] - (top + 0.036)) < 0.006,
      `${name}: mascot stands on the authored support`,
    );
    const entry = { name, mascot: s.mascot, grounded: s.grounded, expectedFeet: top, p95: s.p95, median: s.median };
    report.contacts.push(entry);
    await shot(page, name, entry);
  }
  report.dome = {
    implemented: false,
    reason:
      "Le défi exige support.id === town:tower. Les solides du dôme suppriment cet appui ; challenges.ts est hors périmètre du lot D.",
  };
  report.perf = await state(page);
  assert(Number(report.perf.p95) <= 20, "town remains below 20ms p95");
});
