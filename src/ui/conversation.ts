import { createButton, el } from "./controls.ts";
import type { VillageChoice } from "./village.ts";

/** One spoken line. Assistive technology sees the complete sentence, never a stream of letters. */
/**
 * `voice` hears the line being written: it is told each time more graphemes show, from which to which, and never
 * for a line shown at once (skipped, or under reduced motion). The speaker's babble hangs on it (plan 020, C5).
 */
export function conversationLine(
  text: string,
  choices: VillageChoice[],
  fallbackFocus: () => void,
  voice?: (from: number, to: number) => void,
) {
  const element = el("div", "conversation-content"),
    paragraph = el("p", "village-dialogue conversation-text");
  const spoken = el("span", "conversation-readable", text),
    visible = el("span", "conversation-writing"),
    space = el("span", "conversation-space", text);
  visible.setAttribute("aria-hidden", "true");
  space.setAttribute("aria-hidden", "true");
  paragraph.append(spoken, space, visible);
  const copy = el("div", "conversation-copy");
  copy.append(paragraph);
  const actions = el("div", "conversation-choices");
  actions.dataset.testid = "conversation-choices";
  const buttons = choices.map((choice, index) => {
    const button = createButton(choice.label, choice.run);
    button.dataset.testid = choice.testid ?? `village-choice-${index}`;
    actions.append(button);
    return button;
  });
  const skip = createButton("Afficher le texte · E / A", () => finish(true));
  skip.dataset.testid = "conversation-skip";
  actions.append(skip);
  element.append(copy, actions);
  element.dataset.testid = "conversation-line";
  const glyphs = [...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(text)].map((g) => g.segment),
    motion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    started = 0,
    painted = -1,
    disposed = false,
    writing = true;
  const finish = (focusChoices = false) => {
    if (disposed || !writing) return;
    writing = false;
    cancelAnimationFrame(frame);
    visible.textContent = text;
    element.dataset.writing = "false";
    const transfer = document.activeElement === skip;
    skip.hidden = true;
    buttons.forEach((b, i) => {
      b.disabled = !!choices[i]!.disabled;
    });
    if (focusChoices) {
      const first = buttons.find((b) => !b.disabled);
      if (first) first.focus();
      else fallbackFocus();
    } else if (transfer) fallbackFocus();
  };
  const tick = (now: number) => {
    if (disposed || !writing) return;
    if (!started) started = now;
    const count = Math.min(glyphs.length, Math.floor((now - started) / 24) + 1);
    if (count !== painted) {
      voice?.(Math.max(0, painted), count);
      painted = count;
      visible.textContent = glyphs.slice(0, count).join("");
    }
    if (count === glyphs.length) finish();
    else frame = requestAnimationFrame(tick);
  };
  const calm = () => {
    if (motion.matches) finish();
  };
  motion.addEventListener("change", calm);
  buttons.forEach((b) => {
    b.disabled = true;
  });
  element.dataset.writing = "true";
  if (motion.matches || !glyphs.length) finish();
  else frame = requestAnimationFrame(tick);
  return {
    element,
    finish: () => finish(true),
    get writing() {
      return writing;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", calm);
    },
  };
}
