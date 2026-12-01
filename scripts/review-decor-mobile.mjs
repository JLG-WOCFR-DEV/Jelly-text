import { review, assert, ready } from "./review-012-helpers.mjs";
import { canvasState } from "./town-review-kit.mjs";

await review("decor-mobile", async ({ browser, base, report, shot }) => {
  for (const [width, height] of [
    [320, 640],
    [390, 844],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    page.on("pageerror", (e) => report.errors.push(String(e)));
    await page.goto(new URL("?decor=town", base).href);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await ready(page);
    const decor = async () => {
      await page.getByTestId("tool-more").click();
      await page.getByTestId("tc-menu-item-decor").click();
      await page.waitForTimeout(500);
    };
    const hour = async (moment) => {
      await decor();
      await page.getByTestId(`decor-hour-${moment}`).click();
      await page.waitForTimeout(900);
    };
    const quality = async (mode) => {
      await page.getByTestId("tool-more").click();
      await page.getByTestId("tc-menu-item-settings").click();
      await page.getByRole("button", { name: "Sections des réglages", exact: true }).click();
      await page.getByRole("menuitem", { name: "Décor", exact: true }).click();
      await page.getByTestId("quality").selectOption(mode);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(900);
    };
    await quality("auto");
    await hour("noon");
    await shot(page, `${width}-${height}-jour`, { state: await canvasState(page) });
    await hour("night");
    const auto = await canvasState(page);
    assert(auto.floor === "town", "actual town at phone size");
    await shot(page, `${width}-${height}-nuit-auto`, { state: auto });
    await quality("eco");
    const eco = await canvasState(page);
    assert(
      eco.nightPointLights === "0" && eco.nightLampPools === "0",
      "Eco removes all live night lights and ground pools",
    );
    assert((await page.locator("html").getAttribute("data-glass")) === "lite", "Eco uses light glass");
    await shot(page, `${width}-${height}-nuit-eco`, { state: eco });
    await decor();
    const panel = page.getByTestId("decor-panel");
    const layout = await panel.evaluate((n) => {
      const r = n.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        position: getComputedStyle(n).position,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    const targets = await panel.locator('button,input[type="range"]').evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { id: n.dataset.testid, width: r.width, height: r.height };
      }),
    );
    assert(
      layout.position === "fixed" &&
        layout.left >= 0 &&
        layout.right <= width &&
        layout.top >= 0 &&
        layout.bottom <= height &&
        layout.overflow === 0,
      "bottom sheet stays within the phone viewport",
    );
    assert(
      targets.every((r) => r.width >= 44 && r.height >= 44),
      `all decor targets are at least 44 px: ${JSON.stringify(targets)}`,
    );
    await shot(page, `${width}-${height}-decor`, { layout, targets });
    const slider = page.getByTestId("slider-hour"),
      box = await slider.boundingBox(),
      cdp = await page.context().newCDPSession(page);
    const point = (value) => ({ x: box.x + 8 + ((box.width - 16) * value) / 24, y: box.y + box.height / 2 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(23)] });
    await page.waitForTimeout(80);
    for (const value of [22.5, 22, 21.5, 21]) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point(value)] });
      await page.waitForTimeout(80);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
    await page.waitForFunction(() => !document.querySelector("canvas[data-engine]")?.dataset.transaction);
    const touched = Number(await slider.inputValue());
    assert(touched >= 20.5 && touched <= 21.5, "a real touch gesture sets approximately 21 h");
    await shot(page, `${width}-${height}-curseur-tactile`, {
      hour: touched,
      undo: await page.getByTestId("undo").getAttribute("title"),
    });
    await page.keyboard.press("Escape");
    assert(
      await page.getByTestId("tool-more").evaluate((n) => n === document.activeElement),
      "closing the sheet restores focus to Plus",
    );
    await page.getByTestId("undo").click();
    await decor();
    assert(Number(await slider.inputValue()) === 23, "one undo restores the whole touch gesture");
    await page.keyboard.press("Escape");
    await quality("auto");
    await hour("night");
    const restored = await canvasState(page);
    assert(
      restored.nightPointLights === "1" && restored.nightLampPools === "4",
      "Auto restores the live night effects",
    );
    await page.close();
  }
});
