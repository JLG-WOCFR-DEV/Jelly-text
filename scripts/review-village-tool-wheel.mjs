import { join } from "node:path";
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { freshVillage, waitForVillageSave } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { TOOLS } from "#sim/tools.ts";
import { NavGrid } from "#world/navgrid.ts";

await review("village-tool-wheel", async ({ browser, base, out, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    doc = createVillageDocument(),
    save = initialVillage(date),
    nav = new NavGrid(doc);
  save.pockets = TOOLS.map((t) => ({ item: t.id, quantity: 1 }));
  save.tools.held = "net";
  save.tools.wear.rod = 29;
  const spot = nav.nearest({ x: -2.35, z: 1.71 });
  doc.objects[0].position = [spot.x, 0.22, spot.z];
  report.spot = spot;
  const game = new URL("apps/game/", base).href,
    page = await freshVillage(browser, game, report, { doc, date, save, viewport: { width: 1440, height: 900 } });
  await page.waitForFunction(
    () =>
      document.querySelector("canvas[data-engine]").dataset.grounded === "1" &&
      document.querySelector("canvas[data-engine]").dataset.heldTool === "net",
  );
  await page.keyboard.press("o");
  await page.getByTestId("tool-wheel").waitFor();
  assert((await page.getByTestId("tool-wheel").getByRole("button").count()) === 5, "four owned tools and empty hands");
  assert(
    await page.getByTestId("wheel-tool-net").evaluate((e) => document.activeElement === e),
    "opening focuses the held tool",
  );
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowUp");
  assert(
    await page.getByTestId("wheel-tool-rod").evaluate((e) => document.activeElement === e),
    "up from empty hands reaches the rod",
  );
  report.accessibility = await page.getByTestId("tool-wheel").ariaSnapshot();
  await shot(page, "01-roue-au-clavier");
  await page.screenshot({ path: join(out, "desktop.png"), fullPage: true });
  await page.keyboard.press("Enter");
  await waitForVillageSave(page, (s) => s.tools.held === "rod");
  assert((await state(page)).heldTool === "rod", "the real hand carries the chosen rod");
  assert(
    (await state(page)).toolGesture === "" && (await state(page)).villageFishing === "",
    "choosing the rod does not cast or swing",
  );
  await shot(page, "02-canne-choisie");
  await page.reload();
  await ready(page);
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.heldTool === "rod");
  const reloaded = await waitForVillageSave(page, (s) => s.tools.held === "rod");
  assert(reloaded.tools.wear.rod === 29, "changing and reloading the hand never repairs its wear");
  await page.keyboard.press("o");
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await waitForVillageSave(page, (s) => s.tools.held === null);
  assert((await state(page)).heldTool === "", "empty hands put the tool away");

  await page.evaluate(() => {
    window.__wheelPad = { axes: [0, 0, 0, 0], buttons: Array(16).fill(false) };
    navigator.getGamepads = () => [
      {
        id: "recette-roue",
        index: 0,
        connected: true,
        mapping: "standard",
        timestamp: performance.now(),
        axes: window.__wheelPad.axes,
        buttons: window.__wheelPad.buttons.map((p) => ({ pressed: p, touched: p, value: p ? 1 : 0 })),
      },
    ];
  });
  const press = async (n) => {
    await page.evaluate((n) => {
      window.__wheelPad.buttons[n] = true;
    }, n);
    await page.waitForTimeout(200);
    await page.evaluate((n) => {
      window.__wheelPad.buttons[n] = false;
    }, n);
    await page.waitForTimeout(250);
  };
  await page.keyboard.press("i");
  await press(4);
  assert(
    (await page.getByTestId("pocket-grid").isVisible()) && (await page.getByTestId("tool-wheel").count()) === 0,
    "LB does not replace another open menu",
  );
  await page.keyboard.press("Escape");
  await press(4);
  await page.getByTestId("tool-wheel").waitFor();
  await press(15);
  assert(
    await page.getByTestId("wheel-tool-net").evaluate((e) => document.activeElement === e),
    "D-pad right reaches the net",
  );
  await press(0);
  await waitForVillageSave(page, (s) => s.tools.held === "net");
  await press(4);
  await page.getByTestId("tool-wheel").waitFor();
  await shot(page, "03-roue-a-la-manette");
  await press(1);
  assert(
    (await page.getByTestId("village-panel").isHidden()) && (await state(page)).heldTool === "net",
    "B closes without changing the hand",
  );
  await page.close();

  const fewer = structuredClone(save);
  fewer.pockets = fewer.pockets.filter((p) => p.item !== "watering-can");
  const phone = await freshVillage(browser, game, report, {
    doc,
    date,
    save: fewer,
    viewport: { width: 320, height: 740 },
    touch: true,
  });
  await phone.getByTestId("village-tools").tap();
  await phone.waitForTimeout(350);
  assert(
    (await phone.getByTestId("wheel-tool-watering-can").count()) === 0,
    "a tool absent from the pockets is not offered",
  );
  report.phone = await phone
    .getByTestId("tool-wheel")
    .locator("button")
    .evaluateAll((es) =>
      es.map((e) => {
        const r = e.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
          label: e.getAttribute("aria-label"),
        };
      }),
    );
  assert(
    report.phone.every(
      (b) => b.width >= 44 && b.height >= 44 && b.left >= 12 && b.right <= 308 && b.top >= 12 && b.bottom <= 728,
    ),
    "the wheel’s touch buttons fit at 320 px",
  );
  assert(
    await phone.getByTestId("village-panel").evaluate((e) => e.scrollWidth <= e.clientWidth),
    "the wheel has no horizontal overflow",
  );
  await shot(phone, "04-roue-au-doigt-320");
  await phone.screenshot({ path: join(out, "user-320.png"), fullPage: true });
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.waitForTimeout(300);
  await phone.screenshot({ path: join(out, "mobile.png"), fullPage: true });
  await phone.getByTestId("wheel-tool-shovel").tap();
  await waitForVillageSave(phone, (s) => s.tools.held === "shovel");
  await phone.getByTestId("village-tools").tap();
  await phone.getByTestId("wheel-tool-empty").tap();
  await waitForVillageSave(phone, (s) => s.tools.held === null);
  await phone.close();
});
