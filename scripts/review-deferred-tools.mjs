import { review, assert, ready } from "./review-012-helpers.mjs";
import { canvasState } from "./town-review-kit.mjs";
await review("deferred-tools", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(new URL("?dev=1", base).href);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  await ready(page);
  assert(
    !requests.some((u) => /laboratory-core|library-store|video-panel|comparison-panel/.test(u)),
    "heavy tools are absent before any panel opens",
  );
  await page.getByTestId("open-studio").click();
  await page.getByTestId("library-filter").waitFor({ state: "attached" });
  await page.getByTestId("save-name").fill("Recette différée");
  await page.getByTestId("save-copy").click();
  await page.getByTestId("library-row").filter({ hasText: "Recette différée" }).waitFor({ state: "visible" });
  await page.getByTestId("library-filter").waitFor({ state: "visible" });
  await shot(page, "01-bibliotheque-differee");
  await page.keyboard.press("Escape");
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Scènes", exact: true }).click();
  await page.getByTestId("scene-tests-toggle").click();
  await page.getByTestId("scene-lab").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Décor", exact: true }).click();
  await page.getByTestId("engine-advanced-summary").click();
  await page.getByTestId("engine-volumetric").click();
  await page.getByTestId("apply-engine").click();
  await page.waitForFunction(
    () => document.querySelector("canvas[data-engine]")?.dataset.engine === "volumetric",
    null,
    { timeout: 120000 },
  );
  assert(
    requests.some((u) => u.includes("laboratory-core")),
    "real GPU laboratory requests its implementation on entry",
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1000);
  await shot(page, "02-laboratoire-gpu", { state: await canvasState(page) });
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Debug", exact: true }).click();
  await page.getByTestId("start-compare").waitFor({ state: "visible" });
  assert(
    requests.some((u) => u.includes("comparison-panel")),
    "comparison is imported at its own panel",
  );
  await shot(page, "03-comparaison-differee");
  report.requests = requests;
});
