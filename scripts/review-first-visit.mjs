import { createRequire } from "node:module";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { recipeOutput } from "./recipe-output.mjs";
import { canvasState } from "./town-review-kit.mjs";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5285/",
  out = process.argv[3] ?? recipeOutput("first-visit");
const before = process.argv[4] ? JSON.parse(await readFile(process.argv[4], "utf8")) : null;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  args: ["--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"],
});
const report = {
  base,
  browser: browser.version(),
  method:
    "Cold browser contexts; Chrome CDP Network.loadingFinished encodedDataLength, cache disabled; production preview. Bytes include response headers. Desktop simulated phone, no physical phone claim.",
  runs: [],
};
try {
  for (const [name, width, height, dpr] of [
    ["bureau", 1280, 860, 1],
    ["telephone", 390, 844, 2],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: dpr,
      hasTouch: name === "telephone",
    });
    await context.addInitScript(() => {
      localStorage.clear();
      localStorage.setItem("jelly-text-help-dismissed", "1");
      localStorage.setItem("jelly-coach-enabled", "0");
    });
    const page = await context.newPage(),
      cdp = await context.newCDPSession(page),
      requests = new Map(),
      errors = [];
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    cdp.on("Network.responseReceived", (e) =>
      requests.set(e.requestId, {
        url: e.response.url,
        status: e.response.status,
        mime: e.response.mimeType,
        bytes: 0,
      }),
    );
    cdp.on("Network.loadingFinished", (e) => {
      const entry = requests.get(e.requestId);
      if (entry) entry.bytes = e.encodedDataLength;
    });
    page.on("pageerror", (e) => errors.push(String(e)));
    const start = Date.now();
    await page.goto(base);
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.p95, null, {
      timeout: 120000,
    });
    const readySeconds = (Date.now() - start) / 1000;
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(4000);
    const list = [...requests.values()].filter((r) => /^https?:/.test(r.url));
    if (list.some((r) => !r.url.startsWith(base))) throw new Error("Unexpected external request in an offline build");
    const run = {
      name,
      viewport: { width, height, dpr },
      readySeconds,
      totalBytes: list.reduce((n, r) => n + r.bytes, 0),
      requests: list,
      errors,
      state: await canvasState(page),
    };
    report.runs.push(run);
    await page.screenshot({ path: join(out, `${name}.jpg`), type: "jpeg", quality: 88 });
    // Chrome's implicit favicon probe is not an application resource; keep its bytes in the total.
    if (errors.length || list.some((r) => r.status >= 400 && !r.url.endsWith("/favicon.ico")))
      throw new Error(JSON.stringify({ errors, requests: list.filter((r) => r.status >= 400) }));
    if (before) {
      run.beforeBytes = before.runs.find((r) => r.name === name).totalBytes;
      run.reduction = 1 - run.totalBytes / run.beforeBytes;
      if (run.reduction < 0.25) throw new Error(`${name}: reduction ${(run.reduction * 100).toFixed(2)}% < 25%`);
      if (
        list.some((r) =>
          /parquet-|travertine-|salon-.*\.glb|candy-.*\.glb|candy-lightmap|town-lightmap-night|laboratory-core|video-panel|image-export-dialog|library-panel|library-store|comparison-panel/.test(
            r.url,
          ),
        )
      )
        throw new Error(`${name}: optional resources in the critical path`);
    }
    console.log(name, run.totalBytes, readySeconds, run.reduction ?? "baseline");
    await context.close();
  }
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
