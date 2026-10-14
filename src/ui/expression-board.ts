import { JELLY_FLAVORS } from "../flavors.ts";
import type { FlavorName } from "../flavors.ts";
import {
  FACE_BOARD,
  expressionBoard,
  mouthCurveY,
  mouthOpening,
  mouthWidth,
  cheekWarmth,
  tongueReveal,
  eyebrowY,
  eyelidCurveY,
  type FacePose,
  type FaceSituation,
} from "../graphics/expression.ts";
import { el } from "./controls.ts";

export const FACE_LABELS: Record<FaceSituation, string> = {
  rest: "Repos",
  curious: "Curieux",
  walk: "Marche",
  grab: "Effort",
  lift: "Décollage",
  fall: "Chute",
  impact: "Impact",
  joy: "Joie",
  boop: "Boop",
  cuddle: "Câlin",
  gulp: "Miam",
  drowsy: "Sommeil",
};

export function faceMark(pose: FacePose, flavor: FlavorName = "blueberry"): string {
  const project = (x: number, y: number) => `${(32 + x * 1050).toFixed(2)},${(34 - y * 1050).toFixed(2)}`;
  const path = (feature: string, points: string[], filled = false) => `<path data-feature="${feature}" d="M ${points.join(" L ")}${filled ? " Z" : ""}" fill="${filled ? "#101c29" : "none"}" stroke="#101c29" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>`;
  const eyes = [-.0105, .0105].map(center => {
    const points = Array.from({ length: 40 }, (_, i) => {
      const a = i / 40 * Math.PI * 2, x = Math.cos(a) * .0035;
      return project(center + x + pose.lookX * .0022, .0062 + Math.sin(a) * .0055 * (.075 + .925 * pose.eyeOpen) + eyelidCurveY(x, pose.eyeOpen) + pose.lookY * .0011);
    });
    return path("eye", points, true);
  }).join("");
  const brows = [-1, 1].map(side => path("brow", Array.from({ length: 13 }, (_, i) => {
    const x = (i / 12 * 2 - 1) * .0042;
    return project(side * .0105 + x, eyebrowY(x, side, pose));
  }))).join("");
  const mouth = path("mouth", Array.from({ length: 40 }, (_, i) => {
    const a = i / 40 * Math.PI * 2, x = Math.cos(a) * .0065;
    return project(x * mouthWidth(pose), mouthCurveY(x, -.0068, pose) + Math.sin(a) * (.00055 + .0036 * mouthOpening(pose)));
  }), true);
  const cheeks = [-.017, .017].map(center => `<ellipse data-feature="cheek" cx="${32 + center * 1050}" cy="${34 - (-.0018 + pose.smile * .0006) * 1050}" rx="${.0027 * cheekWarmth(pose) * 1050}" ry="${.00135 * cheekWarmth(pose) * 1050}" fill="#f59fae" opacity=".48"/>`).join("");
  const tongue = tongueReveal(pose);
  const tongueMark = tongue > .01 ? `<ellipse data-feature="tongue" cx="32" cy="${34 + (.0068 + .0022 * mouthOpening(pose)) * 1050}" rx="${.0027 * tongue * 1050}" ry="${.0009 * tongue * 1050}" fill="#f3a6b9"/>` : "";
  const highlights = pose.eyeOpen > .22 ? [-.0105, .0105].map(center => `<ellipse data-feature="pupil" cx="${32 + (center - .00065 + pose.lookX * .0022) * 1050}" cy="${34 - (.0076 + pose.lookY * .0011) * 1050}" rx=".68" ry="${.9 * pose.eyeOpen}" fill="#e5f2ff"/><ellipse data-feature="glint" cx="${32 + (center + .0012 + pose.lookX * .0022) * 1050}" cy="${34 - (.0047 + pose.lookY * .0011) * 1050}" rx=".36" ry="${.44 * pose.eyeOpen}" fill="#e5f2ff"/>`).join("") : "";
  return `<path d="M32 7.5 C46 14 54 30 50 48 C47 61 17 61 14 48 C10 30 18 14 32 7.5Z" fill="${JELLY_FLAVORS[flavor].surface}"/>${cheeks}${eyes}${highlights}${brows}${mouth}${tongueMark}`;

}

export type ExpressionBoardHandle = {
  element: HTMLElement;
  dispose(): void;
};

export function mountExpressionBoard(): ExpressionBoardHandle {
  const element = el("section", "control-section expression-board");
  element.dataset.testid = "expression-board";
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", "Planche d’expressions");
  element.append(el("h3", undefined, "Visage"));
  element.append(el("p", "control-hint", "Le visage réagit à tes gestes : effort quand tu tires, surprise au décollage, joie après le rebond."));
  const grid = el("div", "expression-board-grid");
  const poses = expressionBoard(1.2);
  for (const situation of FACE_BOARD) {
    const cell = el("figure", "expression-board-cell");
    cell.dataset.situation = situation;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 64 72");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = faceMark(poses[situation]);
    const caption = el("figcaption", undefined, FACE_LABELS[situation]);
    cell.append(svg, caption);
    grid.append(cell);
  }
  element.append(grid);
  return {
    element,
    dispose() { element.remove(); },
  };
}
