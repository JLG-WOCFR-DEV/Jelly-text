import { review, assert, ready } from "./review-012-helpers.mjs";
import { canvasState } from "./town-review-kit.mjs";
import { createDefaultDocument, validateScene } from "../src/app/scene.ts";

await review("candy-night", async ({ browser, base, report, shot }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } }),
    images = [];
  page.on("pageerror", (e) => report.errors.push(String(e)));
  page.on("request", (r) => {
    if (r.resourceType() === "image") images.push(r.url());
  });
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  await ready(page);
  assert(!images.some((u) => u.includes("candy-lightmap")), "the initial town requests no Candy lightmap image");
  const decor = async () => {
    await page.getByTestId("tool-decor").click();
  };
  const hour = async (value) => {
    await decor();
    await page.getByTestId(`decor-hour-${value}`).click();
    await page.waitForTimeout(1200);
  };
  await decor();
  await page.getByTestId("decor-candy").click();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.candyBaked === "1", null, {
    timeout: 120000,
  });
  await hour("noon");
  await shot(page, "01-riviere-jour", { state: await canvasState(page) });
  assert(
    images.filter((u) => u.includes("candy-lightmap") && !u.includes("night")).length === 1 &&
      !images.some((u) => u.includes("candy-lightmap-night")),
    "daytime loads exactly one Candy atlas, without the night image",
  );
  await hour("night");
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.candyNightMap === "1");
  assert((await canvasState(page)).candyNightGlobes === "4", "four globes really light on the barley-sugar posts");
  await shot(page, "02-riviere-nuit", { state: await canvasState(page) });
  const doc = createDefaultDocument();
  doc.name = "Pont lumineux";
  doc.floor = "candy";
  doc.objects = [];
  doc.text = "";
  doc.light.hour = 23;
  doc.camera = { position: [0.32, 0.26, 0.32], target: [0, 0.12, 0] };
  await page.getByTestId("open-studio").click();
  await page.getByTestId("import-file").setInputFiles({
    name: "pont.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(validateScene(doc))),
  });
  await page
    .getByTestId("import-status")
    .filter({ hasText: "Composition chargée depuis le fichier." })
    .waitFor({ state: "attached" });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => {
    const s = document.querySelector("canvas[data-engine]")?.dataset;
    return s?.floor === "candy" && s.bodyCount === "0" && s.candyNightMap === "1";
  });
  await page.waitForTimeout(1500);
  await shot(page, "03-pont-nuit", { state: await canvasState(page) });
  await hour("noon");
  assert(
    (await canvasState(page)).candyNightGlobes === "0" && (await canvasState(page)).candyNightMap === "0",
    "daytime restores its atlas and hides the globes",
  );
  await shot(page, "04-pont-jour", { state: await canvasState(page) });
  await hour("night");
  await decor();
  await page.getByTestId("decor-town").click();
  await decor();
  await page.getByTestId("decor-candy").click();
  await page.waitForTimeout(1500);
  assert(
    images.filter((u) => u.includes("candy-lightmap-night")).length === 1,
    "later nights and decor returns reuse the night image",
  );
  await shot(page, "05-retour-nuit", { state: await canvasState(page) });
  report.images = images;
});
