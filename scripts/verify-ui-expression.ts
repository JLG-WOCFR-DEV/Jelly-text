import { installMiniDom } from "./verify-ui-shell-dom.ts";
installMiniDom();

import { FACE_BOARD, expressionBoard } from "../src/graphics/expression.ts";
import { FACE_LABELS, faceMark, mountExpressionBoard } from "../src/ui/expression-board.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

const poses = expressionBoard(1.2);
const marks = FACE_BOARD.map((situation) => faceMark(poses[situation]));
assert(new Set(marks).size === FACE_BOARD.length, "each situation draws a distinct face");
assert(FACE_LABELS.rest === "Repos" && FACE_LABELS.walk === "Marche" && FACE_LABELS.impact === "Impact", "the board uses short French labels");
assert(marks[FACE_BOARD.indexOf("impact")]!.includes("ry=") && poses.impact.eyeOpen < poses.rest.eyeOpen, "impact lowers the lids");
assert(poses.joy.smile > poses.grab.smile, "joy is not the effort mouth");
assert(poses.walk.lookY > poses.rest.lookY && poses.walk.smile < poses.joy.smile, "walk is not rest or joy");
const restMouth = marks[FACE_BOARD.indexOf("rest")]!.match(/<path d="M ([^"]+)" fill="none"/)?.[1]?.split(" L ").map((pair) => pair.split(",").map(Number)) ?? [];
assert(restMouth.length >= 5 && restMouth[0]![1]! < restMouth[4]![1]!, "the rest smile is a U on the board");

const board = mountExpressionBoard();
document.body.append(board.element);
assert(board.element.dataset.testid === "expression-board", "the board is addressable");
assert(board.element.getAttribute("role") === "group", "the board is a labelled group, not a toolbar");
assert(board.element.getAttribute("aria-label") === "Planche d’expressions", "the board is named for assistive tech");
const cells = [...board.element.querySelectorAll("figure")];
assert(cells.length === 8, "eight situations are shown");
assert(FACE_LABELS.walk === "Marche", "walk has a short French label");
assert(cells.every((cell, index) => cell.getAttribute("data-situation") === FACE_BOARD[index]), "cells follow the board order");
assert(cells.every((cell) => cell.querySelector("svg") && cell.querySelector("figcaption")), "each cell has a mark and a caption");
for (const situation of FACE_BOARD) {
  const caption = board.element.querySelector(`[data-situation="${situation}"] figcaption`);
  assert(caption?.textContent === FACE_LABELS[situation], `${situation} caption matches`);
}
board.dispose();
assert(!document.body.contains(board.element), "dispose removes the board");

console.log(`verify-ui-expression: ${assertions} assertions passed`);
