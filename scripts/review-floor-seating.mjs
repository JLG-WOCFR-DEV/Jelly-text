import { review, assert } from "./review-012-helpers.mjs";
import { canvasState } from "./town-review-kit.mjs";
import { TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";
await review("floor-seating", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 120000 });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  for (let i = 0; i < 3; i++)
    for (const floor of ["candy", "town", "salon", "town"]) {
      await page.getByTestId("tool-decor").click();
      await page.getByTestId(`decor-${floor}`).click();
      await page.waitForFunction(
        (floor) => document.querySelector("canvas[data-engine]")?.dataset.floor === floor,
        floor,
      );
      await page.waitForTimeout(1200);
      const draft = await page.evaluate(() => JSON.parse(localStorage.getItem("jelly-text-draft-v1")));
      assert(draft.text === "JELLY" && draft.objects.length === 6, "the welcome word and ghost survive");
      assert(
        draft.objects.every(
          (o) =>
            !sceneWaters(draft).some((w) =>
              w.kind === "reach"
                ? o.position[0] >= w.x0 && o.position[0] <= w.x1 && o.position[2] >= w.z0 && o.position[2] <= w.z1
                : Math.hypot(o.position[0] - w.x, o.position[2] - w.z) < w.radius,
            ),
        ),
        "all six objects are dry",
      );
      await shot(page, `tour-${i + 1}-${floor}-${report.steps.length}`, {
        state: await canvasState(page),
        positions: draft.objects.map((o) => ({
          id: o.id,
          position: floor === "town" ? o.position.map((v) => v / K) : o.position,
        })),
      });
    }
});
