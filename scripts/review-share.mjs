import { stat } from "node:fs/promises";
import { join } from "node:path";
import { review, ready, assert } from "./review-012-helpers.mjs";
await review("partage", async ({ browser, base, out, report, shot }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  await context.addInitScript(() => {
    window.sharedFiles = [];
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      writable: true,
      value: ({ files }) => !!files?.length,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data) => {
        window.sharedFiles.push({
          title: data.title,
          files: data.files.map((f) => ({ name: f.name, type: f.type, size: f.size, file: f instanceof File })),
        });
      },
    });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(new URL("?decor=salon", base).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready(page);
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Export", exact: true }).click();
  let downloads = 0;
  page.on("download", () => downloads++);
  await page.getByTestId("video-record").click();
  await page.waitForTimeout(2200);
  await page.getByTestId("video-stop").click();
  const sheet = page.getByTestId("share-sheet");
  await sheet.waitFor({ state: "visible" });
  await page.waitForFunction(() => document.querySelector('[data-testid="announcer"]').textContent === "Vidéo prête.");
  await page.waitForFunction(() => document.querySelector('[data-testid="share-sheet"] video')?.readyState >= 2);
  await sheet.locator("video").evaluate((video) => video.play());
  await page.waitForFunction(() => document.querySelector('[data-testid="share-sheet"] video')?.currentTime > 0.5);
  assert(downloads === 0, "video waits for a sharing choice");
  assert(!(await page.getByTestId("coach-bubble").isVisible()), "hints stay quiet behind sharing");
  assert(
    await page.getByTestId("share-native").evaluate((n) => n === document.activeElement),
    "native button receives focus",
  );
  await shot(page, "01-apercu-video");
  await page.getByTestId("share-native").click();
  await page.waitForFunction(() => window.sharedFiles.length === 1);
  const webm = await page.evaluate(() => window.sharedFiles[0]);
  report.webm = webm;
  assert(
    webm.title === "Jelly Text" &&
      webm.files[0].file &&
      webm.files[0].type === "video/webm" &&
      webm.files[0].name === "jelly-video.webm",
    "native share receives the real WebM File",
  );
  const downloadVideo = page.waitForEvent("download");
  await page.getByTestId("share-download").click();
  const video = await downloadVideo;
  await video.saveAs(join(out, video.suggestedFilename()));
  report.videoBytes = (await stat(join(out, video.suggestedFilename()))).size;
  assert(report.videoBytes > 20000, "WebM download exceeds 20 KB");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.dataset.testid === "video-record");
  await page.getByTestId("export-image").click();
  await page.getByTestId("export-download").waitFor({ state: "visible", timeout: 90000 });
  assert(downloads === 1, "PNG preparation does not download");
  await page.getByTestId("export-download").click();
  await sheet.waitFor({ state: "visible" });
  await page.waitForFunction(() => document.querySelector('[data-testid="share-sheet"] img')?.naturalWidth > 0);
  await shot(page, "02-apercu-png");
  await page.getByTestId("share-native").click();
  await page.waitForFunction(() => window.sharedFiles.length === 2);
  report.png = await page.evaluate(() => window.sharedFiles[1]);
  assert(report.png.files[0].type === "image/png" && report.png.files[0].file, "PNG shares a PNG File");
  const downloadPng = page.waitForEvent("download");
  await page.getByTestId("share-download").click();
  const png = await downloadPng;
  await png.saveAs(join(out, png.suggestedFilename()));
  report.pngBytes = (await stat(join(out, png.suggestedFilename()))).size;
  assert(report.pngBytes > 20000, "PNG download exceeds 20 KB");
  await page.getByTestId("share-close").click();
  await page.waitForFunction(() => document.activeElement?.dataset.testid === "export-download");
  await page.evaluate(() => {
    navigator.canShare = () => false;
  });
  await page.getByTestId("export-download").click();
  assert((await page.getByTestId("share-native").count()) === 0, "no native button when the browser refuses files");
  assert(
    await page.getByTestId("share-download").evaluate((n) => n === document.activeElement),
    "download receives fallback focus",
  );
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    assert(await sheet.evaluate((n) => n.contains(document.activeElement)), "Tab stays in the sheet");
  }
  await shot(page, "03-sans-partage-natif");
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [
      { name: "prefers-reduced-transparency", value: "reduce" },
      { name: "prefers-reduced-motion", value: "reduce" },
    ],
  });
  const reduced = await sheet.locator(".share-card").evaluate((n) => {
    const s = getComputedStyle(n);
    return { background: s.backgroundColor, animation: s.animationName, width: n.getBoundingClientRect().width };
  });
  assert(
    reduced.background === "rgb(255, 254, 251)" && reduced.animation === "none" && reduced.width <= 358,
    "opaque, still sharing sheet fits 390 px",
  );
  assert(
    await sheet.locator("button").evaluateAll((nodes) =>
      nodes.every((n) => {
        const b = n.getBoundingClientRect();
        return b.width >= 44 && b.height >= 44;
      }),
    ),
    "sharing targets are at least 44 px",
  );
  await shot(page, "04-mobile-transparence-reduite", reduced);
  await page.mouse.click(8, 400);
  assert(!(await sheet.isVisible()), "backdrop closes the sheet");
});
