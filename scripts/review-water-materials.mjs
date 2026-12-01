import * as THREE from "three/webgpu";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { review, assert, ready, state } from "./review-012-helpers.mjs";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import { BASIN } from "../src/physics/water.ts";
import { CAMERA } from "../src/constants.ts";

// Empty compositions isolate actual rendered water from character/particle motion.
const fountain = TOWN.fountain;
const cases = [
  {
    id: "river",
    scene: "river",
    camera: { position: [0.15, 0.24, 0.5], target: [0, 0.042, 0.23] },
    rect: [-0.065, 0.065, 0.14, 0.3],
    level: 0.042,
  },
  {
    id: "town-river",
    scene: "town",
    camera: { position: [0.13 * K, 1.05, 0.06 * K + 0.08], target: [0.13 * K, 0.042 * K, 0.06 * K] },
    rect: [0.025 * K, 0.21 * K, 0.005 * K, 0.125 * K],
    level: TOWN.river.level * K,
  },
  {
    id: "fountain",
    scene: "town",
    camera: {
      position: [fountain.x * K + 0.24, 0.48, fountain.z * K + 0.4],
      target: [fountain.x * K, fountain.level * K, fountain.z * K + 0.04],
    },
    rect: [(fountain.x - 0.065) * K, (fountain.x + 0.04) * K, (fountain.z + 0.04) * K, (fountain.z + 0.08) * K],
    level: fountain.level * K,
  },
  { id: "basin", scene: "pool", rect: [-0.14, 0.14, 0.025, 0.14], level: BASIN.level },
];
function polygon(doc, rect, level, width, height) {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, width / height, 0.02, 16);
  camera.position.fromArray(doc.camera.position);
  camera.lookAt(new THREE.Vector3(...doc.camera.target));
  camera.updateMatrixWorld();
  const [x0, x1, z0, z1] = rect;
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ].map(([x, z]) => {
    const p = new THREE.Vector3(x, level, z).project(camera);
    return [((p.x + 1) * width) / 2, ((1 - p.y) * height) / 2];
  });
}
async function pixels(page, a, b, poly) {
  return page.evaluate(
    async ({ a, b, poly }) => {
      async function read(encoded) {
        const image = new Image();
        image.src = "data:image/png;base64," + encoded;
        await image.decode();
        const c = document.createElement("canvas");
        c.width = image.width;
        c.height = image.height;
        const context = c.getContext("2d");
        context.drawImage(image, 0, 0);
        return { data: context.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height };
      }
      const first = await read(a),
        second = await read(b);
      let count = 0,
        delta = 0,
        sum = 0,
        squared = 0,
        changed = 0;
      const inside = (x, y) => {
        let hit = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const [xi, yi] = poly[i],
            [xj, yj] = poly[j];
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
        }
        return hit;
      };
      for (let y = 0; y < first.height; y++)
        for (let x = 0; x < first.width; x++) {
          if (!inside(x + 0.5, y + 0.5)) continue;
          const i = (y * first.width + x) * 4;
          const l = first.data[i] * 0.2126 + first.data[i + 1] * 0.7152 + first.data[i + 2] * 0.0722;
          let d = 0;
          for (let c = 0; c < 3; c++) d += Math.abs(first.data[i + c] - second.data[i + c]) / 3;
          count++;
          sum += l;
          squared += l * l;
          delta += d;
          if (d > 2) changed++;
        }
      return {
        pixels: count,
        meanDelta: delta / count,
        changedFraction: changed / count,
        luminance: sum / count,
        contrast: Math.sqrt(Math.max(0, squared / count - (sum / count) ** 2)),
      };
    },
    { a: a.toString("base64"), b: b.toString("base64"), poly },
  );
}
await review("water-materials", async ({ browser, base, out, report, shot }) => {
  report.surfaces = [];
  const baseline = process.argv.includes("--baseline"),
    quick = process.argv.includes("--quick");
  for (const quality of quick ? ["balanced"] : ["balanced", "eco"])
    for (const item of cases) {
      const doc = sceneForUI(item.scene);
      doc.name = "Qualification eau";
      doc.objects = [];
      doc.text = "";
      doc.quality = quality;
      doc.light.hour = 13;
      if (item.camera) doc.camera = item.camera;
      const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
      page.setDefaultTimeout(90000);
      page.on("pageerror", (e) => report.errors.push(String(e)));
      const seed = structuredClone(doc);
      seed.camera.position[0] += 0.001;
      await page.addInitScript((doc) => {
        localStorage.clear();
        localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
        localStorage.setItem("jelly-coach-enabled", "0");
      }, seed);
      await page.goto(base);
      await ready(page);
      // The initial basin/candy framing fits their whole decor. Import the camera through
      // the real command after boot so both builds sample the same unobstructed patch.
      await page.getByTestId("open-studio").click();
      await page
        .getByTestId("import-file")
        .setInputFiles({ name: "eau.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)) });
      await page
        .getByTestId("import-status")
        .filter({ hasText: "Composition chargée depuis le fichier." })
        .waitFor({ state: "attached" });
      await page.keyboard.press("Escape");
      await ready(page);
      await page.waitForTimeout(2200);
      assert((await state(page)).floor === doc.floor, `${item.id} is rendered in the actual app`);
      const canvas = await page.locator("canvas[data-engine]").boundingBox();
      const poly = polygon(doc, item.rect, item.level, canvas.width, canvas.height).map(([x, y]) => [
        x + canvas.x,
        y + canvas.y,
      ]);
      const a = await page.screenshot();
      await writeFile(join(out, `${quality}-${item.id}-a.png`), a);
      await page.waitForTimeout(650);
      const b = await page.screenshot();
      const motion = await pixels(page, a, b, poly);
      assert(motion.pixels > 1500, "the sampled water patch has a useful visible area");
      if (!baseline)
        assert(motion.meanDelta > 0.1, `${item.id} moving reflections and ripples are visible (${motion.meanDelta})`);
      await shot(page, `${quality}-${item.id}-flowing`, { motion });
      await page.getByRole("button", { name: "Pause", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.paused === "1");
      await page.waitForTimeout(300);
      const pausedA = await page.screenshot();
      await page.waitForTimeout(500);
      const paused = await pixels(page, pausedA, await page.screenshot(), poly);
      assert(paused.meanDelta < 0.05, `${item.id} freezes exactly on pause (${paused.meanDelta})`);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.getByRole("button", { name: "Reprendre", exact: true }).click();
      await page.waitForTimeout(500);
      const reducedA = await page.screenshot();
      await page.waitForTimeout(650);
      const reduced = await pixels(page, reducedA, await page.screenshot(), poly);
      assert(reduced.meanDelta < 0.05, `${item.id} remains still in reduced motion (${reduced.meanDelta})`);
      report.surfaces.push({ id: item.id, quality, motion, paused, reduced, projection: poly });
      await page.close();
    }
});
