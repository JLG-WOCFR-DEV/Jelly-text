import { getGlyph, SUPPORTED_CHARACTERS } from "../src/sdf/glyphs.ts";
import { glyphSdfUnit, type BodySample } from "../src/sdf/field.ts";
import { GPU_MAX_BODIES, GPU_MAX_STROKES, SCENE_FLOATS, packGpuScene } from "../src/sdf/gpu-field.ts";

/** Connected components of the actual extruded SDF's central slice. */
function components(char: string, roundness: number): number {
  const glyph = getGlyph(char);
  const step = 0.01;
  const width = Math.ceil((glyph.width + 0.4) / step);
  const height = 140;
  const solid = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      solid[y * width + x] = Number(
        glyphSdfUnit(x * step - glyph.width / 2 - 0.2, y * step - 0.7, 0, glyph, 1, roundness) < 0,
      );
    }
  let count = 0;
  for (let seed = 0; seed < solid.length; seed++) {
    if (!solid[seed]) continue;
    count++;
    const queue = [seed];
    solid[seed] = 0;
    for (let i = 0; i < queue.length; i++) {
      const index = queue[i]!;
      const x = index % width;
      for (const next of [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, index - width, index + width]) {
        if (next < 0 || next >= solid.length || !solid[next]) continue;
        solid[next] = 0;
        queue.push(next);
      }
    }
  }
  return count;
}

const errors: string[] = [];
for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789?!") {
  for (const roundness of [0, 0.2, 1, 2]) {
    const expected = "?!".includes(char) ? 2 : 1;
    const actual = components(char, roundness);
    if (actual !== expected)
      errors.push(`${char}, roundness=${roundness}: ${actual} components (expected ${expected})`);
  }
}

const s = getGlyph("S");
if (glyphSdfUnit(0, 0, 0, s, 1, 0) >= 0) errors.push("S: the waist must remain solid even without rounding");
for (const [x, y] of [
  [0.4, 0.72],
  [0.29, 0.27],
]) {
  if (glyphSdfUnit(x! - s.width / 2, y! - 0.5, 0, s) <= 0)
    errors.push("S: the upper and lower apertures must stay open");
}

// Compare against an analytic ellipse, not a copy of the tessellation algorithm.
const o = getGlyph("O");
let maxCurveError = 0;
for (let i = 0; i < 720; i++) {
  const angle = (i * Math.PI) / 360;
  const d = glyphSdfUnit(0.3 * Math.cos(angle), 0.4 * Math.sin(angle), 0, o, 1, 0);
  maxCurveError = Math.max(maxCurveError, Math.abs(d + 0.064));
}
if (maxCurveError > 0.0031) errors.push(`O: curve deviation ${maxCurveError} exceeds 0.0031 cap heights`);
if (glyphSdfUnit(0, 0, 0, o) <= 0) errors.push("O: the counter must remain open");

let largest = getGlyph("S");
let maxStrokes = 0;
for (const char of SUPPORTED_CHARACTERS) {
  const glyph = getGlyph(char);
  if (glyph.kind !== "letter") continue;
  const count = glyph.capsules.length + glyph.dots.length;
  if (count > maxStrokes) {
    largest = glyph;
    maxStrokes = count;
  }
}
if (maxStrokes * GPU_MAX_BODIES > GPU_MAX_STROKES)
  errors.push("Detailed glyphs exceed the GPU stroke budget for a full scene");
const bodies: BodySample[] = Array.from({ length: GPU_MAX_BODIES }, (_, id) => ({
  id,
  char: largest.id,
  flavor: "lime",
  px: 0,
  py: 0.06,
  pz: 0,
  squash: 1,
  scale: 1,
  slurp: 0,
  grabbing: false,
  grabLocalX: 0,
  grabLocalY: 0,
  grabLocalZ: 0,
  grabDispX: 0,
  grabDispY: 0,
  grabDispZ: 0,
  fusion: 0,
  radius: 0.06,
}));
packGpuScene(new Float32Array(SCENE_FLOATS), bodies, [], [], []);
if (errors.length) throw new Error(errors.join("\n"));
console.log(
  `verify-glyphs: continuity at all rounding settings, open counters, ellipse error ${maxCurveError.toFixed(5)}, GPU budget ${maxStrokes * GPU_MAX_BODIES}/${GPU_MAX_STROKES} passed`,
);
