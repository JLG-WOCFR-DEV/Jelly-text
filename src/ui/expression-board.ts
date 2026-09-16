import { JELLY_FLAVORS } from "../flavors.ts";
import {
  FACE_BOARD,
  expressionBoard,
  mouthCurveY,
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
  impact: "Impact",
  joy: "Joie",
  drowsy: "Sommeil",
};

export function faceMark(pose: FacePose): string {
  const lid = Math.max(0.12, pose.eyeOpen);
  const cheek = 0.7 + pose.cheek * 0.55;
  const eyes = [-11, 11].map((cx) => {
    const ex = 32 + cx + pose.lookX * 3.2 + pose.sway * 0.6;
    const ey = 27 + pose.lookY * 1.6;
    const px = 32 + cx + pose.lookX * 4 + pose.sway * 0.6;
    const py = 27.2 + pose.lookY * 2.4;
    return `<ellipse cx="${ex.toFixed(2)}" cy="${ey.toFixed(2)}" rx="4.1" ry="${(6.4 * lid).toFixed(2)}" fill="#18211b"/>
      <ellipse cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" rx="${(1.8 * pose.pupil).toFixed(2)}" ry="${(2.1 * lid * pose.pupil).toFixed(2)}" fill="#0a120e"/>`;
  }).join("");
  const cheeks = [-8.4, 8.4].map((cx) => {
    const x = 32 + cx + pose.sway * 0.8 * Math.sign(cx);
    return `<ellipse cx="${x.toFixed(2)}" cy="${(41.2).toFixed(2)}" rx="${(2.4 * cheek).toFixed(2)}" ry="${(1.7 * cheek).toFixed(2)}" fill="#7a4a58" opacity="${(0.18 + pose.cheek * 0.35).toFixed(2)}"/>`;
  }).join("");
  const mouth = Array.from({ length: 9 }, (_, i) => {
    const x = (i / 8 * 2 - 1) * 0.0065;
    const y = mouthCurveY(x, -0.0058, pose);
    const sx = 32 + x / 0.0065 * 12;
    const sy = 46 + (-0.0058 - y) / 0.006 * 22;
    return `${sx.toFixed(2)},${sy.toFixed(2)}`;
  });
  return `<path d="M32 7.5 C46 14 54 30 50 48 C47 61 17 61 14 48 C10 30 18 14 32 7.5Z" fill="${JELLY_FLAVORS.blueberry.surface}"/>
    ${eyes}${cheeks}
    <path d="M ${mouth.join(" L ")}" fill="none" stroke="#18211b" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`;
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
  element.append(el("p", "control-hint", "Chaque réaction a sa place. L’impact coupe le reste ; le clignement s’arrête si tu réduis les animations."));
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
