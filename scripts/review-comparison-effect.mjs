import { review, assert, ready, state } from "./review-012-helpers.mjs";
import { sceneForUI } from "../src/ui/fixtures.ts";

await review("comparison-effect", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(90_000);
  page.on("pageerror", (error) => report.errors.push(String(error)));
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.addInitScript((document) => {
    localStorage.clear();
    localStorage.setItem("jelly-text-draft-v1", JSON.stringify(document));
    localStorage.setItem("jelly-text-help-dismissed", "1");
    localStorage.setItem("jelly-coach-enabled", "0");
  }, sceneForUI("lab"));
  await page.goto(new URL("?dev=1", base).href);
  await ready(page);
  const comparisonRequested = () => requests.some((url) => /\/comparison-(?!panel-)[^/]+\.js(?:\?|$)/.test(url));
  assert(!comparisonRequested(), "Effect and the runner are absent from the initial load");
  report.before = await state(page);
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Debug", exact: true }).click();
  const start = page.getByTestId("start-compare");
  await start.waitFor({ state: "visible" });
  assert(await start.isEnabled(), "the real three-letter scene can be compared");
  assert(!comparisonRequested(), "opening diagnostics does not load Effect");
  report.comparisons = [];

  // First cancel the hybrid measurement, then let A complete and cancel the real volumetric B.
  for (const [phase, expectedMode, expectedRuns] of [
    ["measure-a", "hybrid", 1],
    ["measure-b", "volumetric", 2],
  ]) {
    await start.click();
    await page.waitForFunction(
      (phase) => document.querySelector('[data-testid="comparison-status"]')?.dataset.phase === phase,
      phase,
      { timeout: 120_000 },
    );
    assert(comparisonRequested(), "starting the protocol loads the Effect runner");
    const started = Date.now();
    await page.getByTestId("cancel-compare").click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="comparison-status"]')?.dataset.phase === "cancelled",
      null,
      { timeout: 120_000 },
    );
    const result = JSON.parse(await page.getByLabel("Rapport comparatif JSON").textContent());
    assert(
      result.status === "cancelled" && result.runs.length === expectedRuns,
      `${expectedMode}: the protocol stops at the cancelled run`,
    );
    assert(
      result.runs.at(-1).mode === expectedMode && result.runs.at(-1).status === "cancelled",
      `${expectedMode}: cancellation is preserved in the public report`,
    );
    assert(result.runs.at(-1).metrics.frame.samples > 0, `${expectedMode}: real measured frames precede cancellation`);
    if (expectedRuns === 2)
      assert(
        result.runs[0].status === "complete" && result.runs[0].capture,
        "the first engine completed measurement and capture before the volumetric run",
      );
    assert(await start.isEnabled(), `${expectedMode}: the engine is restored before another comparison is offered`);
    const restored = await state(page);
    assert(
      restored.engine === report.before.engine && restored.allocated === report.before.allocated,
      `${expectedMode}: the original engine and its allocation budget are restored`,
    );
    report.comparisons.push({
      mode: expectedMode,
      cancellationMs: Date.now() - started,
      restored,
      runs: result.runs.map((run) => ({
        mode: run.mode,
        status: run.status,
        elapsedMs: run.elapsedMs,
        frames: run.metrics.frame.samples,
        captured: !!run.capture,
        error: run.error,
      })),
    });
    await shot(page, `cancel-${expectedMode}`);
  }
  report.requests = requests;
});
