import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { review, chromium } from "./review-012-helpers.mjs";

const message = (text, type = "error", page = "https://village.test/visit") => ({
  type: () => type,
  text: () => text,
  page: () => ({ url: () => page }),
  location: () => ({ url: "https://village.test/renderer.js", lineNumber: 12, columnNumber: 4 }),
});
async function probe(run) {
  const out = await mkdtemp(join(tmpdir(), "jelly-console-")),
    args = [...process.argv],
    launch = chromium.launch;
  const browser = new EventEmitter();
  let closed = false;
  browser.contexts = () => [];
  browser.close = async () => {
    closed = true;
  };
  browser.newContext = async () => {
    const context = new EventEmitter();
    browser.emit("context", context);
    return context;
  };
  let failure;
  try {
    process.argv[3] = out;
    chromium.launch = async () => browser;
    try {
      await review("console-test", run);
    } catch (error) {
      failure = error;
    }
    return { report: JSON.parse(await readFile(join(out, "review.json"), "utf8")), failure, closed };
  } finally {
    chromium.launch = launch;
    process.argv.splice(0, process.argv.length, ...args);
    await rm(out, { recursive: true, force: true });
  }
}

test("rendering console errors in every context fail the recipe and retain their origin", async () => {
  const texts = [
    "THREE.WebGPUBackend: copyFramebufferToTexture: Source and destination formats do not match. bgra8unorm rgba16float",
    "Shader compilation failed",
    "GPU validation error",
  ];
  const result = await probe(async ({ browser }) => {
    for (const text of texts) {
      const context = await browser.newContext();
      context.emit("console", message(text));
    }
  });
  assert.match(result.failure.message, /rendering errors/);
  assert.equal(result.closed, true);
  assert.deepEqual(
    result.report.errors,
    texts.map((text) => "[console] " + text),
  );
  assert.deepEqual(
    result.report.renderErrors.map((e) => e.text),
    texts,
  );
  assert.equal(result.report.renderErrors[0].page, "https://village.test/visit");
  assert.deepEqual(result.report.renderErrors[0].location, {
    url: "https://village.test/renderer.js",
    lineNumber: 12,
    columnNumber: 4,
  });
  assert.match(result.report.failure, /rendering errors/);
});
test("warnings, informational WebGPU logs and unrelated console errors do not fail a recipe", async () => {
  const result = await probe(async ({ browser }) => {
    const context = await browser.newContext();
    context.emit("console", message("WebGPU warning", "warning"));
    context.emit("console", message("shader ready", "log"));
    context.emit("console", message("Failed to load resource: favicon.ico"));
  });
  assert.equal(result.failure, undefined);
  assert.equal(result.closed, true);
  assert.deepEqual(result.report.errors, []);
  assert.deepEqual(result.report.renderErrors, []);
});
test("console evidence never replaces the original functional failure", async () => {
  const original = new Error("Ramasser did not appear");
  const result = await probe(async ({ browser }) => {
    const context = await browser.newContext();
    context.emit("console", message("WebGPU validation failed"));
    throw original;
  });
  assert.equal(result.failure, original);
  assert.match(result.report.failure, /Ramasser did not appear/);
  assert.equal(result.report.renderErrors.length, 1);
});
