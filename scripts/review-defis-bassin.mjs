import { review, fresh, ready, hold, state, assert } from "./review-012-helpers.mjs";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { SALON_CHALLENGES } from "../src/services/challenges.ts";
await review("defis-bassin", async ({ browser, base, report, shot }) => {
  const done = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("jelly-challenges-v1") ?? "[]"));
  const waitGoal = (page, id, timeout = 16000) =>
    page.waitForFunction((id) => JSON.parse(localStorage.getItem("jelly-challenges-v1") ?? "[]").includes(id), id, {
      timeout,
    });
  const seed = async (doc, goals = []) => {
    const page = await fresh(browser, base, report);
    await page.addInitScript(
      ({ doc, goals }) => {
        localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
        localStorage.setItem("jelly-challenges-v1", JSON.stringify(goals));
      },
      { doc, goals },
    );
    await page.reload();
    await ready(page);
    // A normal composition import restores the authored poses and pauses simulation.
    // Choose the target before resuming, so the tracker observes the whole physical trajectory.
    await page.getByTestId("open-studio").click();
    await page.getByTestId("import-file").setInputFiles({
      name: "recette-bassin.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    await page
      .getByTestId("import-status")
      .filter({ hasText: "Composition chargée depuis le fichier." })
      .waitFor({ state: "attached" });
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.paused === "1");
    await page.keyboard.press("Escape");
    return page;
  };
  const card = async (page) => {
    await page.keyboard.press("Escape");
    await page.getByTestId("settings").click();
    await page.locator(".panel-nav").getByRole("button", { name: "Mascotte", exact: true }).click();
    await page.getByTestId("challenges").scrollIntoViewIfNeeded();
    return page.getByTestId("challenges-count").textContent();
  };
  const page = await fresh(browser, base, report);
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator('[data-scene="plunge"]').click();
  await page.keyboard.press("Escape");
  await ready(page);
  await page.getByTestId("tool-explore").click();
  await hold(page, "s", 1400);
  await page.waitForTimeout(700);
  await shot(page, "01-nage", { mascot: (await state(page)).mascot });
  await waitGoal(page, "swim");
  await shot(page, "02-defi-nage", {
    goals: await done(page),
    toast: await page.getByTestId("coach-bubble").textContent(),
  });
  await page.keyboard.down("s");
  await waitGoal(page, "haul");
  await page.keyboard.up("s");
  await shot(page, "03-defi-margelle", {
    mascot: (await state(page)).mascot,
    goals: await done(page),
    toast: await page.getByTestId("coach-bubble").textContent(),
  });
  report.count = await card(page);
  assert(report.count.endsWith("/ 10"), "salon has ten goals");
  await shot(page, "04-carte", { count: report.count });
  await page.close();
  report.surf = [];
  for (const shape of ["bunny", "mochi", "cloud"]) {
    const doc = sceneForUI("waves");
    // Keep every body and its authored pose. The normal target picker selects the embodied mascot.
    const p = await seed(doc);
    await p.getByTestId("settings").click();
    await p.locator(".panel-nav").getByRole("button", { name: "Mascotte", exact: true }).click();
    await p.getByTestId("mascot-target").selectOption(`pool-${shape}`);
    await p.keyboard.press("Escape");
    await p.getByTestId("tool-explore").click();
    await waitGoal(p, "wave", 22000);
    const s = await state(p);
    assert(s.waveMode === "swell", "real swell remains active");
    const entry = { shape, mascot: s.mascot, waveMode: s.waveMode, goals: await done(p) };
    report.surf.push(entry);
    await shot(p, `05-vague-${shape}`, entry);
    await p.close();
  }
  const calmDoc = sceneForUI("waves");
  calmDoc.waveMachine = { mode: "off" };
  const calm = await seed(calmDoc);
  await calm.getByTestId("tool-explore").click();
  await calm.waitForTimeout(12000);
  report.calm = { goals: await done(calm), waveMode: (await state(calm)).waveMode };
  assert(!report.calm.goals.includes("wave") && report.calm.waveMode === "off", "calm water never awards wave");
  await shot(calm, "06-eau-calme", report.calm);
  await calm.close();
  const nine = SALON_CHALLENGES.filter((c) => c.id !== "swim").map((c) => c.id);
  for (const reduced of [false, true]) {
    const p = await seed(sceneForUI("pool"), nine);
    await p.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    await p.getByTestId("tool-explore").click();
    await p.getByTestId("challenges-finale").waitFor({ state: "visible", timeout: 18000 });
    const particles = await p.locator(".challenge-confetti").count();
    assert(particles === (reduced ? 0 : 24), "24 confetti, absent with reduced motion");
    await shot(p, reduced ? "08-finale-sans-mouvement" : "07-finale-confettis", { particles, goals: await done(p) });
    const count = await card(p);
    assert(count === "10 / 10", "salon complete independently of town");
    assert(await p.getByTestId("challenges-banner").isVisible(), "completed salon banner");
    await shot(p, reduced ? "10-banniere-sans-mouvement" : "09-banniere", { count });
    // Remove the recipe initializer's nine-goal reset before reload to test normal persistence.
    await p.evaluate(() =>
      sessionStorage.setItem("jelly-recipe-complete", localStorage.getItem("jelly-challenges-v1")),
    );
    await p.addInitScript(() => {
      const complete = sessionStorage.getItem("jelly-recipe-complete");
      if (complete) localStorage.setItem("jelly-challenges-v1", complete);
    });
    await p.reload();
    await ready(p);
    assert((await p.getByTestId("challenges-celebration").count()) === 0, "reload never celebrates again");
    await p.close();
  }
  report.newGoalsImplemented = true;
  report.celebrationImplemented = true;
});
