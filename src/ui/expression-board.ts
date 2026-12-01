import type { FlavorName } from "../flavors.ts";
import type { MascotShape } from "../sdf/mascot-shapes.ts";
import { FACE_BOARD, expressionBoard, type FacePose, type FaceSituation } from "../graphics/expression.ts";
import { el } from "./controls.ts";
import { portraitMarkup, paintMascotPortrait } from "./mascot-portrait.ts";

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

export function faceMark(pose: FacePose, flavor: FlavorName = "blueberry", shape: MascotShape = "drop"): string {
  return portraitMarkup(pose, flavor, shape);
}

export type ExpressionBoardHandle = {
  element: HTMLElement;
  setCharacter(shape: MascotShape, flavor: FlavorName): void;
  dispose(): void;
};

export function mountExpressionBoard(): ExpressionBoardHandle {
  const element = el("section", "control-section expression-board");
  element.dataset.testid = "expression-board";
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", "Planche d’expressions");
  element.append(el("h3", undefined, "Visage"));
  element.append(
    el(
      "p",
      "control-hint",
      "Le visage réagit à tes gestes : effort quand tu tires, surprise au décollage, joie après le rebond.",
    ),
  );
  const grid = el("div", "expression-board-grid");
  const poses = expressionBoard(1.2);
  const portraits: { svg: SVGSVGElement; situation: FaceSituation }[] = [];
  for (const situation of FACE_BOARD) {
    const cell = el("figure", "expression-board-cell");
    cell.dataset.situation = situation;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 64 72");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = faceMark(poses[situation]);
    portraits.push({ svg, situation });
    const caption = el("figcaption", undefined, FACE_LABELS[situation]);
    cell.append(svg, caption);
    grid.append(cell);
  }
  element.append(grid);
  let character = "";
  return {
    element,
    setCharacter(shape, flavor) {
      if (character === `${shape}:${flavor}`) return;
      character = `${shape}:${flavor}`;
      for (const { svg, situation } of portraits) paintMascotPortrait(svg, shape, flavor, poses[situation]);
    },
    dispose() {
      element.remove();
    },
  };
}
