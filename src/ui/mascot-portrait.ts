import { JELLY_FLAVORS, type FlavorName } from "../flavors.ts";
import { expressionBoard, mouthOpening, tongueReveal, type FacePose } from "../graphics/expression.ts";
import type { MascotShape } from "../sdf/mascot-shapes.ts";

// Menu illustrations are drawn for small sizes, independently of the 3D face mesh.
const silhouettes: Record<MascotShape, { path: string; faceY: number }> = {
  drop: { path: "M32 9C27 9 10 29 9 43C7 57 17 63 32 63S57 57 55 43C54 29 37 9 32 9Z", faceY: 42 },
  mochi: { path: "M17 24C9 26 7 36 8 48C9 59 16 63 32 63S55 59 56 48C57 36 55 26 47 24C39 22 25 22 17 24Z", faceY: 43 },
  cloud: {
    path: "M17 31C16 21 23 16 30 19C37 11 47 18 46 28C58 27 63 38 57 47C61 58 49 64 40 61C32 66 24 62 20 62C8 64 2 56 6 47C0 38 7 29 17 31Z",
    faceY: 43,
  },
  bunny: {
    path: "M15 32C12 19 13 5 19 5C25 4 27 18 27 29C30 28 34 28 37 29C37 18 39 4 45 5C51 5 52 19 49 32C55 37 58 45 56 52C54 61 45 64 32 64S10 61 8 52C6 45 9 37 15 32Z",
    faceY: 45,
  },
  star: {
    path: "M27 13Q32 2 37 13L42 25L55 25Q67 25 57 35L48 43L52 55Q56 67 45 60L32 53L19 60Q8 67 12 55L16 43L7 35Q-3 25 9 25L22 25Z",
    faceY: 36,
  },
  ghost: {
    path: "M10 40C10 24 18 15 32 15S54 24 54 40L56 56C57 64 50 66 45 59C41 67 35 67 32 60C28 67 22 67 19 59C13 66 7 64 8 57Z",
    faceY: 41,
  },
};
const resting = expressionBoard().rest;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const n = (value: number) => Number(value.toFixed(2));

export function portraitMarkup(
  pose: FacePose = resting,
  flavor: FlavorName = "blueberry",
  shape: MascotShape = "drop",
  face = true,
): string {
  const { path, faceY } = silhouettes[shape];
  const body = `<ellipse cx="32" cy="67" rx="18" ry="2" fill="#344b53" opacity=".07"/><path data-feature="body" d="${path}" fill="${JELLY_FLAVORS[flavor].surface}" stroke="#567e8d" stroke-opacity=".18" stroke-width="1.1" stroke-linejoin="round"/><path d="M17 36Q18 31 22 29" fill="none" stroke="#fff" stroke-opacity=".72" stroke-width="3.5" stroke-linecap="round"/>`;
  const ears =
    shape === "bunny"
      ? `<path d="M19 12Q17 20 20 29M45 12Q47 20 44 29" fill="none" stroke="#f3a6b9" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>`
      : "";
  if (!face) return body + ears;
  const eyeY = faceY - clamp(pose.lookY, -1, 1) * 0.8,
    look = clamp(pose.lookX, -1, 1) * 1.2;
  const open = clamp(pose.eyeOpen, 0, 1.1),
    smile = clamp(pose.smile, 0, 1);
  const eyes = [24, 40]
    .map((x) =>
      open < 0.28
        ? `<path data-feature="eye" d="M${n(x - 2.4 + look)} ${n(eyeY)}q2.4 ${n(smile > 0.5 ? -2.8 : 1.6)} 4.8 0" fill="none" stroke="#294554" stroke-width="1.8" stroke-linecap="round"/>`
        : `<ellipse data-feature="eye" cx="${n(x + look)}" cy="${n(eyeY)}" rx="2.15" ry="${n(1.1 + open * 1.8)}" fill="#294554"/><circle cx="${n(x + look - 0.6)}" cy="${n(eyeY - 0.9)}" r=".65" fill="#fff" opacity=".9"/>`,
    )
    .join("");
  const brows = [-1, 1]
    .map((side) => {
      const x = 32 + side * 8,
        y = eyeY - 6 - clamp(pose.browHeight, -0.5, 1) * 1.5 + side * clamp(pose.browAsymmetry, -1, 1);
      const tilt = clamp(pose.browTilt, -0.4, 0.4) * side;
      return `<path data-feature="brow" d="M${x - 2} ${n(y + tilt)}q2 ${n(-0.5 - clamp(pose.browCurve, 0, 1))} 4 ${n(-2 * tilt)}" fill="none" stroke="#294554" stroke-opacity=".38" stroke-width=".9" stroke-linecap="round"/>`;
    })
    .join("");
  const cheeks = [18, 46]
    .map(
      (x) =>
        `<ellipse data-feature="cheek" cx="${x}" cy="${faceY + 4}" rx="3.2" ry="1.7" fill="#ee9aa9" opacity="${n(0.4 + smile * 0.12)}"/>`,
    )
    .join("");
  const y = faceY + 7,
    opening = clamp(mouthOpening(pose), 0, 1),
    width = 2.6 + smile * 2;
  const mouth =
    opening > 0.24
      ? smile > 0.45
        ? `<path data-feature="mouth" d="M${n(32 - width)} ${y}Q32 ${y + 1.4} ${n(32 + width)} ${y}Q${n(32 + width - 0.5)} ${n(y + 3 + opening * 2)} 32 ${n(y + 3 + opening * 2)}Q${n(32 - width + 0.5)} ${n(y + 3 + opening * 2)} ${n(32 - width)} ${y}Z" fill="#294554"/>`
        : `<ellipse data-feature="mouth" cx="32" cy="${y + 1}" rx="${n(1.35 + opening * 0.5)}" ry="${n(1.3 + opening * 1.5)}" fill="#294554"/>`
      : `<path data-feature="mouth" d="M${n(32 - width)} ${y}Q32 ${n(y + 1 + smile * 2.6)} ${n(32 + width)} ${y}" fill="none" stroke="#294554" stroke-width="1.45" stroke-linecap="round"/>`;
  const tongue =
    tongueReveal(pose) > 0.01 && opening > 0.24 && smile > 0.45
      ? `<ellipse data-feature="tongue" cx="32" cy="${n(y + 2.8 + opening)}" rx="1.8" ry=".75" fill="#f3a6b9"/>`
      : "";
  return body + ears + cheeks + eyes + brows + mouth + tongue;
}

export function paintMascotPortrait(
  svg: SVGSVGElement,
  shape: MascotShape = "drop",
  flavor: FlavorName = "blueberry",
  pose: FacePose = resting,
  face = true,
): void {
  svg.setAttribute("viewBox", "0 0 64 72");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.dataset.shape = shape;
  svg.innerHTML = portraitMarkup(pose, flavor, shape, face);
}

export function mascotPortrait(
  shape: MascotShape = "drop",
  flavor: FlavorName = "blueberry",
  face = true,
): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  paintMascotPortrait(svg, shape, flavor, resting, face);
  return svg;
}
