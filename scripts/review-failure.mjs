import { join } from "node:path";
import { checkGpu } from "./review-gpu.mjs";

async function bounded(run, ms, message) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(run),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// Failure evidence only: no cadence budget, no focus change, and no delay on successful recipes.
export async function captureFailureState(browser, out) {
  const result = { pages: [] };
  try {
    result.gpu = checkGpu();
  } catch (error) {
    result.gpuError = String(error);
  }
  let pages;
  try {
    pages =
      browser
        .contexts?.()
        .flatMap((c) => c.pages())
        .filter((p) => !p.isClosed()) ?? [];
  } catch (error) {
    result.browserError = String(error);
    return result;
  }
  result.pages = await Promise.all(
    pages.map(async (page, index) => {
      const entry = {};
      try {
        entry.state = await bounded(
          () =>
            page.evaluate(() => {
              const read = () => {
                const active = document.activeElement,
                  status = document.querySelector("#status");
                return {
                  url: location.href,
                  readyState: document.readyState,
                  visibility: document.visibilityState,
                  hasFocus: document.hasFocus(),
                  active: active
                    ? {
                        tag: active.tagName,
                        id: active.id,
                        testid: active.getAttribute("data-testid"),
                        role: active.getAttribute("role"),
                      }
                    : null,
                  status: status?.textContent,
                  statusHidden: status?.hidden,
                  canvas: { ...document.querySelector("canvas[data-engine]")?.dataset },
                  target: document.querySelector("[data-testid=village-target]")?.textContent,
                  panelHidden: document.querySelector("[data-testid=village-panel]")?.hidden,
                };
              };
              const before = read();
              let animationAdvanced = false;
              requestAnimationFrame(() => {
                animationAdvanced = true;
              });
              return new Promise((resolve) =>
                setTimeout(() => resolve({ before, after: read(), animationAdvanced }), 250),
              );
            }),
          2000,
          "Page non réactive après 2 s",
        );
      } catch (error) {
        entry.stateError = String(error);
      }
      try {
        const name = `failure-page-${index + 1}.jpg`;
        await bounded(
          () => page.screenshot({ path: join(out, name), type: "jpeg", quality: 84, timeout: 5000 }),
          5000,
          "Capture non disponible après 5 s",
        );
        entry.screenshot = name;
      } catch (error) {
        entry.screenshotError = String(error);
      }
      return entry;
    }),
  );
  return result;
}
