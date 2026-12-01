import { recipeOutput } from "./recipe-output.mjs";
// Static vector contact sheet for visual inspection; no application or physics changes.
import { portraitMarkup } from "../src/ui/mascot-portrait.ts";
import { MASCOT_SHAPES } from "../src/sdf/mascot-shapes.ts";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const out = process.argv[3] ?? recipeOutput("portrait-gallery");
await mkdir(out, { recursive: true });
const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><style>body{margin:0;padding:30px;background:#fffefb;color:#252a24;font:14px system-ui}h1{font-size:20px;margin:0 0 24px}.row{display:grid;grid-template-columns:repeat(6,1fr);gap:24px;margin-bottom:18px}figure{margin:0;text-align:center}svg{display:block;width:80px;height:90px;margin:auto}figcaption{font-size:12px;color:#62675d;margin-top:6px}.small svg{width:32px;height:36px}</style><h1>Les personnages des menus</h1>${["blueberry", "strawberry", "lime"].map((flavor) => `<div class="row">${MASCOT_SHAPES.map((shape) => `<figure><svg viewBox="0 0 64 72">${portraitMarkup(undefined, flavor, shape.id)}</svg><figcaption>${shape.label}</figcaption></figure>`).join("")}</div>`).join("")}<div class="row small">${MASCOT_SHAPES.map((shape) => `<figure><svg viewBox="0 0 64 72">${portraitMarkup(undefined, undefined, shape.id)}</svg><figcaption>32 px</figcaption></figure>`).join("")}</div></html>`;
const path = "/private/tmp/jelly-portrait-gallery.html";
await writeFile(path, html);
const browser = await chromium.launch({ channel: "chrome", headless: false });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 560 } });
  await page.goto("file://" + path);
  await page.screenshot({ path: out + "/personnages.png", fullPage: true });
} finally {
  await browser.close();
}
