import { el } from "./controls.ts";

/** A single polite voice, with delivery times independent of simulation and replay. */
export function mountAnnouncer(
  clock = {
    now: () => performance.now(),
    later: (fn: () => void, ms: number) => window.setTimeout(fn, ms),
    cancel: (id: number) => window.clearTimeout(id),
    frame: (fn: () => void) => requestAnimationFrame(fn),
    cancelFrame: (id: number) => cancelAnimationFrame(id),
  },
) {
  const element = el("div", "visually-hidden");
  element.dataset.testid = "announcer";
  element.setAttribute("aria-live", "polite");
  element.setAttribute("aria-atomic", "true");
  const queue: string[] = [];
  const said = new Map<string, number>();
  let last = -Infinity,
    timer: number | null = null,
    frame: number | null = null,
    disposed = false;
  const next = () => {
    if (disposed || !queue.length || timer !== null || frame !== null) return;
    const delay = 1500 - (clock.now() - last);
    if (delay > 0) {
      timer = clock.later(() => {
        timer = null;
        next();
      }, delay);
      return;
    }
    const text = queue[0]!;
    element.textContent = "";
    frame = clock.frame(() => {
      frame = null;
      if (disposed) return;
      queue.shift();
      element.textContent = text;
      last = clock.now();
      said.set(text, last);
      next();
    });
  };
  return {
    element,
    say(text: string) {
      if (disposed || !text.trim() || queue.includes(text) || clock.now() - (said.get(text) ?? -Infinity) < 3000)
        return;
      queue.push(text);
      next();
    },
    dispose() {
      disposed = true;
      if (timer !== null) clock.cancel(timer);
      if (frame !== null) clock.cancelFrame(frame);
      queue.length = 0;
      said.clear();
      element.remove();
    },
  };
}
