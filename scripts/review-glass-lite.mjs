import { review, fresh, assert, state } from "./review-012-helpers.mjs";
await review("verre-allege", async ({ browser, base, report, shot }) => {
  const page = await fresh(browser, base, report);
  await page.evaluate(() => {
    window.__rates = [];
    const Native = MediaRecorder;
    window.MediaRecorder = class extends Native {
      constructor(stream, options) {
        super(stream, options);
        window.__rates.push({ requested: options.videoBitsPerSecond, actual: this.videoBitsPerSecond });
      }
    };
  });
  const decor = async () => {
    await page.getByTestId("settings").click();
    await page.locator(".panel-nav").getByRole("button", { name: "Décor", exact: true }).click();
    await page.getByTestId("quality").scrollIntoViewIfNeeded();
  };
  const glass = () =>
    page.locator(".shell .toolbar").evaluate((n) => {
      const s = getComputedStyle(n);
      return {
        glass: document.documentElement.dataset.glass ?? null,
        backdrop: s.backdropFilter,
        tint: s.backgroundColor,
        edge: s.borderTopWidth,
        shadow: s.boxShadow,
      };
    });
  const film = async (expected) => {
    await page.keyboard.press("Escape");
    await page.getByTestId("open-export").click();
    await page.getByTestId("video-record").click();
    await page.waitForTimeout(2100);
    await page.getByTestId("video-stop").click();
    await page.getByTestId("share-sheet").waitFor({ state: "visible" });
    await page.waitForFunction(() => document.querySelector('[data-testid="share-sheet"] video')?.readyState >= 1);
    const rate = await page.evaluate(() => window.__rates.at(-1));
    assert(rate.requested === expected && rate.actual === expected, "requested and native recorder bitrate agree");
    await shot(page, expected === 3000000 ? "02-video-eco" : "04-video-auto", { rate });
    await page.getByTestId("share-close").click();
    await page.keyboard.press("Escape");
    return rate;
  };
  await decor();
  const quality = page.getByTestId("quality");
  await quality.selectOption("eco");
  await page.waitForFunction(() => document.documentElement.dataset.glass === "lite");
  report.eco = await glass();
  assert(
    report.eco.backdrop === "none" && report.eco.tint === "rgb(255, 254, 251)",
    "Eco toolbar is opaque without blur",
  );
  assert(report.eco.edge !== "0px" && report.eco.shadow !== "none", "edge and reflection remain");
  report.surfaces = await page
    .locator(
      ".toolbar, .shell-panel, .explore-pad, .help-card, .coach-bubble, .share-card, .mascot-selection, .video-pill",
    )
    .evaluateAll((nodes) =>
      nodes.map((n) => ({
        class: n.className,
        blur: getComputedStyle(n).backdropFilter,
        tint: getComputedStyle(n).backgroundColor,
      })),
    );
  assert(
    report.surfaces.every((n) => n.blur === "none" && n.tint === "rgb(255, 254, 251)"),
    "all mounted glass surfaces are opaque without blur",
  );
  await shot(page, "01-eco-opaque", report.eco);
  report.eco.rate = await film(3000000);
  await decor();
  await quality.selectOption("auto");
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-glass"));
  report.auto = await glass();
  assert(report.auto.backdrop.includes("blur"), "Auto restores blur");
  await shot(page, "03-auto-retabli", report.auto);
  report.auto.rate = await film(6000000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  });
  report.reduced = await glass();
  assert(
    report.reduced.backdrop === "none" && report.reduced.tint === "rgb(255, 254, 251)",
    "reduced transparency also suppresses blur",
  );
  await shot(page, "05-transparence-reduite", report.reduced);
  await cdp.send("Emulation.setEmulatedMedia", { features: [] });
  report.glassLiteImplemented = true;
  report.final = await state(page);
});
