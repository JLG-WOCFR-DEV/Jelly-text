import { bindSceneIsolation, createButton, el } from "./controls.ts";

export const CUE_VISIBLE_MS = 5000;

/** A short hint near the bottom of the scene. It never takes focus and leaves at the next action. */
export function mountCoachBubble() {
  const element = el("p", "coach-bubble");
  element.dataset.testid = "coach-bubble";
  element.setAttribute("role", "status");
  element.hidden = true;
  const isolate = bindSceneIsolation(element);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const hide = (): boolean => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (element.hidden) return false;
    element.hidden = true;
    element.textContent = "";
    window.dispatchEvent(new Event("resize"));
    return true;
  };
  return {
    element,
    isVisible: () => !element.hidden,
    show(id: string, text: string, action?: { label: string; run: () => void }): void {
      hide();
      element.dataset.cue = id;
      element.textContent = text;
      element.hidden = false;
      if (action) {
        const button = createButton(action.label, action.run);
        button.dataset.testid = "coach-action";
        element.append(button);
      }
      timer = setTimeout(hide, CUE_VISIBLE_MS);
      window.dispatchEvent(new Event("resize"));
    },
    hide,
    dispose(): void {
      hide();
      isolate();
      element.remove();
    },
  };
}
