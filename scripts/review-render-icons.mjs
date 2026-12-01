// Rebuild: node scripts/review-render-icons.mjs <worktree-url> <report-dir> --write
// Without --write, all renders stay in the report directory; the checked-in assets are not changed.
import { review, assert } from "./review-012-helpers.mjs";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
await review("render-icons", async ({ browser, base, out, report }) => {
  // Stage outside Vite's image glob. Adding assets during the render would trigger HMR and destroy the scene.
  const target = join(out, "renders");
  await mkdir(target, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(new URL("apps/game/icon-studio.html", base).href);
  await page.waitForFunction(() => !!window.iconStudio, {}, { timeout: 90000 });
  const ids = await page.evaluate(() => window.iconStudio.ids);
  assert(new Set(ids).size === ids.length, "portrait ids are unique");
  report.icons = [];
  for (const id of ids) {
    const url = await page.evaluate((id) => window.iconStudio.render(id), id),
      buffer = Buffer.from(url.split(",")[1], "base64");
    const pixels = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const ctx = c.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, 128, 128);
      let count = 0,
        minX = 128,
        minY = 128,
        maxX = 0,
        maxY = 0;
      for (let y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++)
          if (data[(y * 128 + x) * 4 + 3] > 24) {
            count++;
            minX = Math.min(x, minX);
            minY = Math.min(y, minY);
            maxX = Math.max(x, maxX);
            maxY = Math.max(y, maxY);
          }
      return { count, minX, minY, maxX, maxY };
    }, url);
    assert(
      pixels.count > 120 && pixels.minX > 0 && pixels.minY > 0 && pixels.maxX < 127 && pixels.maxY < 127,
      `${id}: visible model with a transparent margin (${JSON.stringify(pixels)})`,
    );
    const file = id.replaceAll(":", "-") + ".png";
    await writeFile(join(target, file), buffer);
    report.icons.push({
      id,
      file,
      bytes: buffer.length,
      sha256: createHash("sha256").update(buffer).digest("hex"),
      pixels,
    });
  }
  report.target = target;
  assert(report.icons.length === 157, "all 36 items, 99 creatures, 21 plants and one secret fossil are rendered");
  assert(
    new Set(report.icons.map((i) => i.sha256)).size === report.icons.length,
    "each portrait has its own rendered image",
  );
  await page.evaluate(() => window.iconStudio.dispose());
  await page.close();
  if (process.argv.includes("--write")) {
    const assets = resolve("src/assets/item-icons");
    await mkdir(assets, { recursive: true });
    for (const { file } of report.icons) await copyFile(join(target, file), join(assets, file));
    report.published = assets;
  }
  console.log(`${report.icons.length} portraits rendus dans ${target}`);
});
