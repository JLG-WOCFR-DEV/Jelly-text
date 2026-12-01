import type { AppCommand, AppState, CommandResult, JellyApp } from "../app/index.ts";
import { createButton, el, labeled, section, select } from "./controls.ts";
import { updateControlAvailability } from "./control-state.ts";

export type ImageExportDialogOptions = {
  run: (command: AppCommand) => Promise<CommandResult>;
  onError?: (error: unknown) => void;
  extraBusy?: () => boolean;
  onDownload?: (blob: Blob, filename: string) => void;
  onShare?: (blob: Blob, filename: string, trigger: HTMLElement) => void;
};

export type ImageExportDialogHandle = {
  element: HTMLElement;
  dispose(): void;
  render(state: Readonly<AppState>): void;
  noteProgress(text: string): void;
};

type Phase = "settings" | "exporting" | "preview" | "error" | "cancelled";

const RATIOS = [
  { value: "1", label: "Carré · 1:1" },
  { value: String(4 / 3), label: "Paysage · 4:3" },
  { value: String(16 / 9), label: "Paysage · 16:9" },
  { value: String(9 / 16), label: "Portrait · 9:16" },
  { value: String(4 / 5), label: "Portrait · 4:5" },
] as const;

const IDLE_HINT = "Une image PNG de ta création, avec le fond et sans l’interface.";

function frameSize(size: 1080 | 2160, ratio: number): { width: number; height: number } {
  if (ratio >= 1) return { width: size, height: Math.round(size / ratio) };
  return { width: Math.round(size * ratio), height: size };
}

function isCancelled(data: unknown): boolean {
  return !!data && typeof data === "object" && (data as { cancelled?: unknown }).cancelled === true;
}

function exportPayload(data: unknown): { blob: Blob; filename: string } | null {
  if (data instanceof Blob && data.type === "image/png" && data.size > 0) {
    return { blob: data, filename: "jelly-text.png" };
  }
  if (!data || typeof data !== "object") return null;
  const value = data as { blob?: unknown; filename?: unknown; name?: unknown };
  if (!(value.blob instanceof Blob) || value.blob.type !== "image/png" || value.blob.size === 0) return null;
  const filename =
    typeof value.filename === "string"
      ? value.filename
      : typeof value.name === "string"
        ? value.name
        : "jelly-text.png";
  return { blob: value.blob, filename };
}

export function mountImageExportDialog(app: JellyApp, options: ImageExportDialogOptions): ImageExportDialogHandle {
  const { run, onError, extraBusy, onDownload } = options;

  const element = section("Export image", IDLE_HINT);
  element.classList.add("image-export-dialog");
  element.dataset.testid = "image-export-dialog";
  element.dataset.phase = "settings";

  const size = select([
    { value: "1080", label: "1080 px" },
    { value: "2160", label: "2160 px" },
  ]);
  size.dataset.testid = "export-size";
  size.value = "1080";
  const ratio = select([...RATIOS]);
  ratio.dataset.testid = "export-ratio";
  ratio.value = "1";

  const status = el("p", "control-hint");
  status.dataset.testid = "export-status";
  status.setAttribute("role", "status");
  status.id = "jelly-export-status";
  size.setAttribute("aria-describedby", status.id);
  ratio.setAttribute("aria-describedby", status.id);

  const preview = el("figure", "export-preview");
  preview.dataset.testid = "export-preview";
  preview.hidden = true;
  const image = el("img");
  image.alt = "Dernière image exportée";
  image.dataset.testid = "export-image-preview";
  const caption = el("figcaption", "control-hint");
  caption.dataset.testid = "export-caption";
  const downloadButton = createButton(
    "Télécharger cette image",
    () => {
      if (lastBlob) {
        if (options.onShare) options.onShare(lastBlob, lastFilename, downloadButton);
        else onDownload?.(lastBlob, lastFilename);
      }
    },
    onError,
  );
  downloadButton.dataset.testid = "export-download";
  preview.append(image, caption, downloadButton);

  let disposed = false;
  let inflight = false;
  let phase: Phase = "settings";
  let progress = "";
  let lastBlob: Blob | null = null;
  let lastFilename = "jelly-text.png";
  let previewUrl: string | null = null;
  let previewToken = 0;
  let previewStale = false;

  const revokePreview = (): void => {
    if (!previewUrl) return;
    try {
      URL.revokeObjectURL(previewUrl);
    } catch {
      /* ignore missing URL API */
    }
    previewUrl = null;
  };

  const chosenSize = (): 1080 | 2160 => (size.value === "2160" ? 2160 : 1080);
  const chosenRatio = (): number => Number(ratio.value);

  const settingsCopy = (): string => {
    const frame = frameSize(chosenSize(), chosenRatio());
    return `Préparation · PNG ${frame.width} × ${frame.height} px`;
  };

  const paint = (state = app.getState()): void => {
    if (disposed) return;
    const capabilities = app.getCapabilities();
    const busy = state.simulation.status === "busy" || !!extraBusy?.() || inflight;
    const exporting =
      inflight || (state.simulation.status === "busy" && state.presentation.operation === "exportImage");
    const canExport = capabilities.commands.includes("exportImage") && !busy;
    const canCancel = capabilities.commands.includes("cancelOperation") && exporting;
    const shown: Phase = exporting ? "exporting" : phase;
    element.dataset.phase = shown;

    if (shown === "exporting") {
      status.textContent = progress || "Préparation de l’image…";
    } else if (shown === "settings") {
      status.textContent = capabilities.commands.includes("exportImage")
        ? settingsCopy()
        : "L’export d’image n’est pas disponible dans ce moteur.";
    }

    preview.hidden = shown !== "preview";
    cancel.hidden = !canCancel;
    cancel.inert = !canCancel;
    updateControlAvailability(size, !exporting && capabilities.commands.includes("exportImage"));
    updateControlAvailability(ratio, !exporting && capabilities.commands.includes("exportImage"));
    updateControlAvailability(start, canExport);
    updateControlAvailability(cancel, canCancel);
    updateControlAvailability(downloadButton, shown === "preview" && !!lastBlob && !exporting);
    start.title = canExport
      ? "Exporter le cadrage choisi."
      : capabilities.commands.includes("exportImage")
        ? "Attendre la fin de l’opération en cours."
        : "L’export d’image n’est pas disponible dans ce moteur.";
    cancel.title = canCancel ? "Annuler l’export en cours." : "Aucun export à annuler.";
  };

  const start = createButton(
    "Exporter l’image",
    () => {
      if (inflight || extraBusy?.()) return;
      inflight = true;
      phase = "exporting";
      progress = "Préparation de l’image…";
      preview.hidden = true;
      previewStale = false;
      paint();
      void run({ type: "exportImage", size: chosenSize(), ratio: chosenRatio() })
        .then((result) => {
          if (disposed) return;
          inflight = false;
          progress = "";
          if (!result.ok) {
            phase = "error";
            status.textContent = result.message;
            paint();
            return;
          }
          if (isCancelled(result.data)) {
            phase = "cancelled";
            status.textContent = "Export annulé.";
            paint();
            return;
          }
          const payload = exportPayload(result.data);
          if (!payload) {
            phase = "error";
            status.textContent = "Le service n’a pas retourné d’image PNG à afficher.";
            paint();
            return;
          }
          lastBlob = payload.blob;
          lastFilename = payload.filename;
          previewStale = false;
          revokePreview();
          const token = ++previewToken;
          if (typeof URL.createObjectURL === "function") {
            try {
              previewUrl = URL.createObjectURL(payload.blob);
            } catch {
              previewUrl = null;
            }
          }
          caption.textContent = previewUrl
            ? `Image prête · dimensions en lecture · ${payload.filename}`
            : `Image prête · ${payload.filename}`;
          const onLoad = (): void => {
            if (disposed || token !== previewToken) return;
            if (image.naturalWidth > 0 && image.naturalHeight > 0) {
              const prefix = previewStale ? "Image précédente · " : "";
              caption.textContent = `${prefix}${image.naturalWidth} × ${image.naturalHeight} px · ${payload.filename}`;
            }
          };
          const onFail = (): void => {
            if (disposed || token !== previewToken) return;
            caption.textContent = "L’image exportée ne peut pas être affichée. Le fichier reste téléchargeable.";
          };
          image.addEventListener("load", onLoad, { once: true });
          image.addEventListener("error", onFail, { once: true });
          if (previewUrl) image.src = previewUrl;
          phase = "preview";
          status.textContent = `Image prête · ${payload.filename}`;
          paint();
        })
        .catch((error) => {
          if (disposed) return;
          inflight = false;
          progress = "";
          phase = "error";
          status.textContent = error instanceof Error ? error.message : String(error);
          paint();
          onError?.(error);
        });
    },
    onError,
  );
  start.dataset.testid = "export-image";

  const cancel = createButton("Annuler l’export", () => run({ type: "cancelOperation" }), onError);
  cancel.dataset.testid = "export-cancel";

  const actions = el("div", "export-actions");
  actions.append(start, cancel);

  const onChoice = (): void => {
    if (inflight) return;
    if (phase === "preview") {
      previewStale = true;
      if (caption.textContent && !caption.textContent.startsWith("Image précédente")) {
        caption.textContent = `Image précédente · ${caption.textContent}`;
      }
    }
    if (phase === "settings" || phase === "preview" || phase === "cancelled" || phase === "error") {
      status.textContent = settingsCopy();
    }
  };
  size.addEventListener("change", onChoice);
  ratio.addEventListener("change", onChoice);

  element.append(labeled("Grand côté", size), labeled("Cadre", ratio), status, actions, preview);
  paint();

  return {
    element,
    dispose() {
      if (disposed) return;
      disposed = true;
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
      lastBlob = null;
      revokePreview();
      element.replaceChildren();
    },
    render(state) {
      paint(state);
    },
    noteProgress(text) {
      if (disposed || text === progress) return;
      progress = text;
      if (element.dataset.phase === "exporting" && text) status.textContent = text;
    },
  };
}
