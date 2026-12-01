import { review, fresh, ready, assert, state } from "./review-012-helpers.mjs";
import { sceneForUI } from "../src/ui/fixtures.ts";
await review("joystick", async ({ browser, base, report, shot }) => {
  const page = await fresh(browser, base, report, {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  await page.addInitScript(() => {
    window.__vibrations = [];
    navigator.vibrate = (ms) => {
      window.__vibrations.push(ms);
      return true;
    };
  });
  const doc = sceneForUI("mascot");
  doc.floor = "wood";
  doc.objects = doc.objects.filter((o) => o.mascot).slice(0, 1);
  doc.text = "";
  doc.objects[0].position = [0, 0.04, 0];
  await page.addInitScript((doc) => localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc)), doc);
  const cdp = await page.context().newCDPSession(page);
  const pose = async () => (await state(page)).mascot.split(",").map(Number);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const run = async (level) => {
    await page.reload();
    await ready(page);
    await page.getByTestId("tool-explore").click();
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.tool === "explore");
    const stick = page.getByTestId("explore-stick"),
      box = await stick.boundingBox();
    assert(box?.width === 120 && box.height === 120, "120px stick");
    const jump = await page.getByTestId("explore-jump").boundingBox();
    assert(jump.width === 64 && jump.height === 64, "64px jump");
    assert(await page.getByTestId("explore-run").isHidden(), "run button stays hidden");
    const x = box.x + 60,
      y = box.y + 60;
    const before = await pose();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - level * 60, id: 1 }] });
    await page.waitForTimeout(1500);
    const held = await pose();
    await shot(page, level === 1 ? "02-bord" : "01-mi-course", { mascot: held, displacement: distance(before, held) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(1500);
    const settled = await pose();
    await page.waitForTimeout(700);
    const stopped = await pose();
    const residual = distance(settled, stopped);
    assert(residual < 0.012, "release brakes mascot to rest");
    assert(
      (await stick.locator("span").evaluate((n) => n.style.transform)) === "translate(0px, 0px)",
      "release centres thumb",
    );
    return { level, displacement: distance(before, held), before, held, stopped, residual };
  };
  report.half = await run(0.5);
  report.edge = await run(1);
  report.ratio = report.edge.displacement / report.half.displacement;
  assert(report.half.displacement > 0.05 && report.ratio >= 1.7, "edge advances at least 1.7 times faster");
  await page.getByTestId("explore-jump").tap();
  await page.waitForTimeout(200);
  report.vibrations = await page.evaluate(() => window.__vibrations);
  assert(report.vibrations.includes(12), "live touch jump requests 12ms");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const count = report.vibrations.length;
  await page.getByTestId("explore-jump").tap();
  assert((await page.evaluate(() => window.__vibrations)).length === count, "reduced motion suppresses jump haptic");
  report.implementedJoystick = true;
  await shot(page, "03-relache", { ratio: report.ratio, residual: report.edge.residual });
  const furniture = await fresh(browser, base, report, {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  await furniture.evaluate(() => {
    window.__vibrations = [];
    navigator.vibrate = (ms) => {
      window.__vibrations.push(ms);
      return true;
    };
  });
  await furniture.getByTestId("tool-explore").click();
  const pad = await furniture.getByTestId("explore-stick").boundingBox(),
    touch = await furniture.context().newCDPSession(furniture);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: pad.x + 60, y: pad.y, id: 1 }],
  });
  await furniture.waitForTimeout(1500);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await furniture.waitForTimeout(600);
  report.furniture = {
    mascot: (await state(furniture)).mascot,
    vibrations: await furniture.evaluate(() => window.__vibrations),
  };
  assert(report.furniture.vibrations.includes(12), "first automatic furniture landing vibrates");
  await furniture.waitForTimeout(1200);
  assert(
    (await furniture.evaluate(() => window.__vibrations)).length === report.furniture.vibrations.length,
    "settled furniture contact never repeats vibration",
  );
  await shot(furniture, "04-contact-meuble", report.furniture);
});
