import { review } from "./review-012-helpers.mjs";
import { frameTownCamera, canvasState } from "./town-review-kit.mjs";
import { TOWN } from "../src/physics/town-layout.ts";
await review("night-street", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(base);
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.p95, null, {
    timeout: 120000,
  });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  const lamp = TOWN.lamps[3];
  await frameTownCamera(
    page,
    { target: [lamp.x - 0.05, 0.1, lamp.z], position: [lamp.x + 0.24, 0.3, lamp.z + 0.34] },
    23,
  );
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  await shot(page, "rue-lampadaire", { state: await canvasState(page) });
});
