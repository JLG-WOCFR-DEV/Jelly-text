import { review, fresh, assert, hold } from "./review-012-helpers.mjs";
await review("a11y-live", async ({ browser, base, report, shot }) => {
  const page = await fresh(browser, base, report);
  // Real keyboard control meets a goal; the polite region follows the entry announcement.
  await hold(page, "ArrowUp", 1700);
  await page.waitForFunction(
    () => document.querySelector('[data-testid="announcer"]').textContent.includes("Défi réussi"),
    {},
    { timeout: 6000 },
  );
  await shot(page, "01-defi-annonce", { announcement: await page.getByTestId("announcer").textContent() });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.getByTestId("open-studio").click();
  await page
    .getByTestId("object-list")
    .getByRole("button", { name: /^Lettre J/ })
    .click();
  await page.keyboard.press("Escape");
  await page.getByTestId("settings").focus();
  await page.keyboard.press("c");
  const menu = page.getByTestId("color-menu");
  await menu.waitFor({ state: "visible" });
  await page.waitForTimeout(450);
  assert((await menu.locator(".color-menu-title").textContent()) === "Couleur · J", "C opens colours for J");
  const box = await menu.boundingBox();
  assert(Math.abs(box.x + box.width / 2 - 640) < 2, "menu centered under toolbar");
  await shot(page, "02-couleurs-clavier");
  await page.keyboard.press("Escape");
  assert(
    !(await menu.isVisible()) && (await page.getByTestId("settings").evaluate((n) => n === document.activeElement)),
    "Escape restores focus",
  );
  for (const id of ["settings", "open-add", "open-help"]) {
    await page.getByTestId(id).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    const style = await page.getByTestId(id).evaluate((n) => {
      const s = getComputedStyle(n),
        p = getComputedStyle(n.closest(".studio-tool-rail") ?? n.parentElement);
      return {
        visible: n.matches(":focus-visible"),
        outline: s.outlineWidth,
        offset: s.outlineOffset,
        shadow: s.boxShadow,
        overflow: p.overflow,
      };
    });
    assert(style.visible && style.outline === "2px" && style.shadow.includes("4px"), "visible two-tone focus " + id);
    await shot(page, "03-focus-" + id, style);
  }
});
