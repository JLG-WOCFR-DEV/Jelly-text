import { test } from "node:test";
import assert from "node:assert/strict";
import { ready, review, chromium } from "./review-012-helpers.mjs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("loading diagnostics preserve the original timeout and the visible status", async () => {
  const failure = new Error("loading timeout");
  const page = {
    bringToFront: async () => {},
    waitForSelector: async () => {
      throw failure;
    },
    evaluate: async () => ({ status: "Préparation du décor", hidden: false, visibility: "visible" }),
  };
  await assert.rejects(
    ready(page),
    (error) =>
      error === failure &&
      error.loading.status === "Préparation du décor" &&
      error.loading.hidden === false &&
      !!error.loading.gpu,
  );
});
test("an unresponsive page cannot indefinitely block the timeout report", { timeout: 10000 }, async () => {
  const failure = new Error("loading timeout");
  const page = {
    bringToFront: async () => {},
    waitForSelector: async () => {
      throw failure;
    },
    evaluate: () => new Promise(() => {}),
  };
  await assert.rejects(ready(page), (error) => error === failure && /non réactive/.test(error.loading.snapshotError));
});
test("a failed screenshot still writes the report and fails the recipe", async () => {
  const dir = await mkdtemp(join(tmpdir(), "jelly-loading-test-")),
    originalLaunch = chromium.launch,
    originalArgs = [...process.argv];
  const failure = new Error("original loading timeout");
  try {
    chromium.launch = async () => ({ on: () => {}, close: async () => {} });
    process.argv[3] = dir;
    const page = {
      bringToFront: async () => {},
      waitForSelector: async () => {
        throw failure;
      },
      evaluate: async () => ({ status: "Préparation du décor", hidden: false }),
      screenshot: async () => {
        throw new Error("screenshot unavailable");
      },
    };
    await assert.rejects(
      review("loading-report-test", async () => ready(page)),
      (error) => error === failure,
    );
    const report = JSON.parse(await readFile(join(dir, "review.json"), "utf8"));
    assert.match(report.failure, /original loading timeout/);
    assert.match(report.loading.screenshotError, /screenshot unavailable/);
    assert.equal(report.loading.status, "Préparation du décor");
    assert.deepEqual(report.steps, []);
  } finally {
    chromium.launch = originalLaunch;
    process.argv.splice(0, process.argv.length, ...originalArgs);
    await rm(dir, { recursive: true, force: true });
  }
});

for (const unresponsive of [false, true])
  test(
    `a post-loading failure keeps its error when evidence ${unresponsive ? "hangs" : "cannot be captured"}`,
    { timeout: 10000 },
    async () => {
      const dir = await mkdtemp(join(tmpdir(), "jelly-input-failure-")),
        originalLaunch = chromium.launch,
        originalArgs = [...process.argv],
        failure = new Error("Ramasser did not appear");
      const state = {
        before: { active: { tag: "BODY" }, canvas: { tool: "explore", paused: "0", simulationTime: "12.0" } },
        after: { canvas: { simulationTime: "12.2" } },
        animationAdvanced: true,
      };
      try {
        const page = {
          isClosed: () => false,
          evaluate: () => (unresponsive ? new Promise(() => {}) : Promise.resolve(state)),
          screenshot: async () => {
            throw new Error("screenshot unavailable");
          },
        };
        chromium.launch = async () => ({
          on: () => {},
          contexts: () => [{ pages: () => [page] }],
          close: async () => {},
        });
        process.argv[3] = dir;
        await assert.rejects(
          review("village-keyboard", async () => {
            throw failure;
          }),
          (error) => error === failure,
        );
        const report = JSON.parse(await readFile(join(dir, "review.json"), "utf8")),
          evidence = report.failureState.pages[0];
        assert.match(report.failure, /Ramasser did not appear/);
        assert.match(evidence.screenshotError, /screenshot unavailable/);
        if (unresponsive) assert.match(evidence.stateError, /non réactive/);
        else assert.deepEqual(evidence.state, state);
      } finally {
        chromium.launch = originalLaunch;
        process.argv.splice(0, process.argv.length, ...originalArgs);
        await rm(dir, { recursive: true, force: true });
      }
    },
  );
