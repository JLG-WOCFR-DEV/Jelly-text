import type { AppState, JellyApp } from "../app/index.ts";
import { el } from "./controls.ts";

type Panel = { element: HTMLElement; render(state: Readonly<AppState>): void; dispose(): void };

/** Keep an optional panel out of the first image; state and disposal stay with its original owner. */
export function deferredPanel<T extends Panel>(
  app: JellyApp,
  active: (state: Readonly<AppState>) => boolean,
  load: () => Promise<T>,
  onError: (error: unknown) => void,
) {
  const element = el("div");
  let handle: T | null = null,
    pending: Promise<T> | null = null,
    disposed = false,
    latest = app.getState();
  const ensure = (): Promise<T> => {
    if (pending) return pending;
    element.textContent = "Chargement…";
    element.setAttribute("aria-busy", "true");
    pending = load()
      .then((value) => {
        if (disposed) {
          value.dispose();
          return value;
        }
        handle = value;
        element.textContent = "";
        element.removeAttribute("aria-busy");
        element.append(value.element);
        value.render(latest);
        window.dispatchEvent(new Event("resize"));
        return value;
      })
      .catch((error) => {
        pending = null;
        element.textContent = "Chargement indisponible. Rouvre ce panneau pour réessayer.";
        element.removeAttribute("aria-busy");
        onError(error);
        throw error;
      });
    return pending;
  };
  return {
    element,
    ensure,
    peek: () => handle,
    render(state: Readonly<AppState>) {
      latest = state;
      if (handle) handle.render(state);
      else if (!disposed && active(state)) void ensure().catch(() => {});
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      handle?.dispose();
      element.remove();
    },
  };
}
