import { bindSceneIsolation, createButton, el } from "./controls.ts";

/** Local files only: the browser owns the native destination and any permission prompt. */
export function mountShareSheet(options: { onDownload: (blob: Blob, filename: string) => void }) {
  const element = el("div", "share-sheet");
  element.dataset.testid = "share-sheet";
  element.setAttribute("role", "dialog");
  element.setAttribute("aria-modal", "true");
  element.setAttribute("aria-labelledby", "jelly-share-title");
  element.hidden = element.inert = true;
  const card = el("section", "share-card");
  const title = el("h2", undefined, "Partager ta création");
  title.id = "jelly-share-title";
  const preview = el("div", "share-preview");
  const status = el("p", "control-hint");
  status.dataset.testid = "share-status";
  status.setAttribute("role", "status");
  const actions = el("div", "share-actions");
  const native = createButton("Partager", async () => {
    if (!file || sharing) return;
    const current = file;
    sharing = true;
    native.disabled = true;
    status.textContent = "";
    try {
      await navigator.share({ files: [current], title: "Jelly Text" });
    } catch (error) {
      if (file === current && !(error && typeof error === "object" && "name" in error && error.name === "AbortError"))
        status.textContent = "Le partage n’a pas abouti. Tu peux télécharger le fichier.";
    } finally {
      if (file === current) {
        sharing = false;
        native.disabled = false;
      }
    }
  });
  native.dataset.testid = "share-native";
  const download = createButton("Télécharger", () => {
    if (blob && file) options.onDownload(blob, file.name);
  });
  download.dataset.testid = "share-download";
  const dismiss = createButton("Fermer", () => close());
  dismiss.dataset.testid = "share-close";
  card.append(title, preview, status, actions);
  element.append(card);
  const isolate = bindSceneIsolation(element);
  let blob: Blob | null = null,
    file: File | null = null,
    url: string | null = null;
  let origin: HTMLElement | null = null,
    restore: (() => Promise<unknown>) | undefined;
  let media: HTMLVideoElement | null = null,
    sharing = false,
    generation = 0,
    disposed = false;
  let buttons: HTMLButtonElement[] = [];
  function close(returnFocus = true) {
    if (element.hidden) return;
    const trigger = origin,
      beforeFocus = restore,
      token = ++generation;
    element.hidden = element.inert = true;
    media?.pause?.();
    media?.removeAttribute("src");
    media = null;
    preview.replaceChildren();
    if (url) URL.revokeObjectURL(url);
    url = null;
    file = null;
    blob = null;
    origin = null;
    restore = undefined;
    sharing = false;
    if (returnFocus)
      void Promise.resolve(beforeFocus?.()).then(() => {
        if (!disposed && token === generation && trigger?.isConnected) trigger.focus({ preventScroll: true });
      });
  }
  const initial = () => (buttons.find((node) => !node.disabled) ?? dismiss).focus({ preventScroll: true });
  const key = (event: KeyboardEvent) => {
    if (element.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    if (event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      const active: HTMLElement[] = [...(media ? [media] : []), ...buttons.filter((node) => !node.disabled)];
      const index = active.indexOf(document.activeElement as HTMLElement);
      active[(index + (event.shiftKey ? -1 : 1) + active.length) % active.length]?.focus({ preventScroll: true });
    }
  };
  const focus = (event: FocusEvent) => {
    if (!element.hidden && event.target instanceof Node && !element.contains(event.target)) initial();
  };
  const outside = (event: MouseEvent) => {
    if (event.target === element) close();
  };
  element.addEventListener("click", outside);
  document.addEventListener("keydown", key, true);
  document.addEventListener("focusin", focus, true);
  return {
    element,
    close,
    open(
      value: Blob,
      filename: string,
      trigger = document.activeElement as HTMLElement | null,
      beforeFocus?: () => Promise<unknown>,
    ) {
      if (disposed) return;
      close(false);
      ++generation;
      blob = value;
      file = new File([value], filename, { type: value.type });
      origin = trigger;
      restore = beforeFocus;
      url = URL.createObjectURL(value);
      status.textContent = "";
      const node = value.type.startsWith("video/") ? el("video") : el("img");
      if (value.type.startsWith("video/")) {
        const video = node as HTMLVideoElement;
        media = video;
        video.controls = true;
        video.muted = true;
        video.playsInline = true;
        video.loop = true;
        video.tabIndex = 0;
      } else node.setAttribute("alt", "Aperçu de ta création");
      node.setAttribute("src", url);
      preview.replaceChildren(node);
      let canShare = false;
      try {
        canShare = !!navigator.canShare?.({ files: [file] });
      } catch {
        /* Download remains available. */
      }
      buttons = canShare ? [native, download, dismiss] : [download, dismiss];
      native.disabled = false;
      actions.replaceChildren(...buttons);
      element.hidden = element.inert = false;
      initial();
    },
    dispose() {
      close(false);
      disposed = true;
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("focusin", focus, true);
      element.removeEventListener("click", outside);
      isolate();
      element.remove();
    },
  };
}
