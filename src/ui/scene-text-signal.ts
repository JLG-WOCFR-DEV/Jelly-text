import type { SceneTextSignal } from "../services/scene-reading.ts";

let measurement: CanvasRenderingContext2D | null | undefined;

/** Only the two scene-text editors call this. No document-wide input listener. */
export function sceneTextSignal(field: HTMLInputElement | HTMLTextAreaElement): SceneTextSignal {
  const text = field.value;
  if (!text.trim()) return null;
  const rect = field.getBoundingClientRect();
  const caret = field.selectionStart ?? text.length;
  const before = text.slice(0, caret).split("\n");
  const column = before.at(-1)!.length;
  const style = typeof getComputedStyle === "function" ? getComputedStyle(field) : null;
  if (measurement === undefined) {
    const canvas = document.createElement("canvas");
    measurement = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  }
  if (measurement && style) measurement.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const width = measurement?.measureText(before.at(-1)!).width ?? column * 8;
  const paddingX = parseFloat(style?.paddingLeft ?? "") || 12;
  const paddingY = parseFloat(style?.paddingTop ?? "") || 10;
  const lineHeight = parseFloat(style?.lineHeight ?? "") || 22;
  return {
    text,
    caret,
    point: {
      x: Math.max(rect.left + 12, Math.min(rect.right - 12, rect.left + paddingX + width - (field.scrollLeft ?? 0))),
      y: Math.max(
        rect.top + 12,
        Math.min(
          rect.bottom - 12,
          rect.top + paddingY + lineHeight / 2 + (before.length - 1) * lineHeight - (field.scrollTop ?? 0),
        ),
      ),
    },
  };
}
