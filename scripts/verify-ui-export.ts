import { MiniEvent, installMiniDom } from "./verify-ui-shell-dom.ts";
installMiniDom();

import {
  createJellyApp,
  createMockApp,
  MockJellyRuntime,
  type CommandResult,
  type EngineCapabilities,
  type EngineMode,
} from "../src/app/index.ts";
import { mountImageExportDialog } from "../src/ui/image-export-dialog.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}

async function flush(times = 24): Promise<void> {
  for (let index = 0; index < times; index++) await Promise.resolve();
}

const createdUrls = new Set<string>();
const revokedUrls: string[] = [];
let urlSeq = 0;
const originalCreate = typeof URL.createObjectURL === "function" ? URL.createObjectURL.bind(URL) : null;
const originalRevoke = typeof URL.revokeObjectURL === "function" ? URL.revokeObjectURL.bind(URL) : null;
URL.createObjectURL = ((blob: Blob) => {
  const url = originalCreate ? originalCreate(blob) : `blob:export-test-${++urlSeq}`;
  createdUrls.add(url);
  return url;
}) as typeof URL.createObjectURL;
URL.revokeObjectURL = ((url: string) => {
  revokedUrls.push(url);
  originalRevoke?.(url);
}) as typeof URL.revokeObjectURL;

class ExportRuntime extends MockJellyRuntime {
  last: { size: number; ratio: number } | null = null;
  blob = new Blob(["png-bytes"], { type: "image/png" });
  fail: CommandResult | null = null;
  hang = false;
  pending: ((result: CommandResult) => void) | null = null;
  override getCapabilities(engine: EngineMode): EngineCapabilities {
    const capabilities = super.getCapabilities(engine);
    return { ...capabilities, commands: [...capabilities.commands, "exportImage", "cancelOperation"] };
  }
  override perform(command: Parameters<MockJellyRuntime["perform"]>[0]): CommandResult | Promise<CommandResult> {
    if (command.type === "exportImage") {
      this.last = { size: command.size, ratio: command.ratio };
      if (this.fail) {
        const result = this.fail;
        this.fail = null;
        return result;
      }
      if (this.hang) {
        return new Promise((resolve) => {
          this.pending = resolve;
        });
      }
      return { ok: true, data: { blob: this.blob, filename: `jelly-${command.size}.png` } };
    }
    if (command.type === "cancelOperation") {
      this.pending?.({ ok: true, data: { cancelled: true } });
      this.pending = null;
      return { ok: true };
    }
    return super.perform(command);
  }
}

const unavailable = createMockApp();
const blocked = mountImageExportDialog(unavailable.app, { run: (command) => unavailable.app.dispatch(command) });
document.body.append(blocked.element);
blocked.render(unavailable.app.getState());
assert(
  (blocked.element.querySelector('[data-testid="export-image"]') as HTMLButtonElement).disabled,
  "export stays off when the runtime does not advertise it",
);
assert(
  blocked.element.textContent?.includes("n’est pas disponible") ||
    blocked.element.querySelector('[data-testid="export-status"]')?.textContent?.includes("disponible"),
  "unavailable export is explained",
);
assert(!blocked.element.querySelector('input[type="checkbox"]'), "no transparent-background checkbox");
blocked.dispose();

const runtime = new ExportRuntime();
const app = createJellyApp(runtime);
const downloads: { blob: Blob; name: string }[] = [];
const ui = mountImageExportDialog(app, {
  run: (command) => app.dispatch(command),
  onDownload: (blob, name) => {
    downloads.push({ blob, name });
  },
});
const unsubscribe = app.subscribe((state) => ui.render(state));
document.body.append(ui.element);
ui.render(app.getState());

const status = () => ui.element.querySelector('[data-testid="export-status"]') as HTMLElement;
const start = () => ui.element.querySelector('[data-testid="export-image"]') as HTMLButtonElement;
const cancel = () => ui.element.querySelector('[data-testid="export-cancel"]') as HTMLButtonElement;
const size = () => ui.element.querySelector('[data-testid="export-size"]') as HTMLSelectElement;
const ratio = () => ui.element.querySelector('[data-testid="export-ratio"]') as HTMLSelectElement;
const preview = () => ui.element.querySelector('[data-testid="export-preview"]') as HTMLElement;
const caption = () => ui.element.querySelector('[data-testid="export-caption"]') as HTMLElement;
const image = () => ui.element.querySelector('[data-testid="export-image-preview"]') as HTMLImageElement;

assert(ui.element.dataset.testid === "image-export-dialog", "export dialog mounts");
assert(status().textContent?.includes("1080 × 1080"), "idle settings preview the square frame");
assert(!start().disabled, "export is enabled when advertised");
assert(cancel().disabled, "cancel stays off while idle");
assert(preview().hidden, "preview stays hidden before an export");
assert(ui.element.dataset.phase === "settings", "idle phase is settings");

const before = JSON.stringify(app.getState().document);
start().click();
await flush();
assert(runtime.last?.size === 1080 && runtime.last?.ratio === 1, "exportImage receives 1080 and 1:1");
assert(downloads.length === 0, "preparing an image never downloads automatically");
(ui.element.querySelector('[data-testid="export-download"]') as HTMLButtonElement).click();
await flush();
assert(downloads.length === 1 && downloads[0]!.name === "jelly-1080.png", "success offers the service filename");
assert(downloads[0]!.blob.size > 0 && downloads[0]!.blob.type === "image/png", "the payload is a non-empty PNG");
assert(!preview().hidden, "success shows the real PNG preview");
assert(ui.element.dataset.phase === "preview", "success phase is preview");
assert(
  status().textContent?.includes("Image prête") && status().textContent?.includes("jelly-1080.png"),
  "success names the prepared file",
);
assert(
  !status().textContent?.includes("disque") && !status().textContent?.includes("Enregistrée"),
  "success does not claim the file is already stored",
);
assert(JSON.stringify(app.getState().document) === before, "export does not change scene settings");

(image() as HTMLImageElement & { naturalWidth: number; naturalHeight: number }).naturalWidth = 1080;
(image() as HTMLImageElement & { naturalWidth: number; naturalHeight: number }).naturalHeight = 1080;
image().dispatchEvent(new MiniEvent("load", { bubbles: true }) as unknown as Event);
assert(caption().textContent?.includes("1080 × 1080"), "preview reports the decoded PNG size");
assert(caption().textContent?.includes("jelly-1080.png"), "preview keeps the filename");

ratio().value = String(16 / 9);
ratio().dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
assert(!preview().hidden, "a new frame does not erase the previous preview");
assert(caption().textContent?.startsWith("Image précédente"), "the previous image is not presented as the new request");
assert(
  status().textContent?.includes("1080 × 608") || status().textContent?.includes("608"),
  "16:9 updates the intended frame",
);

ratio().value = String(9 / 16);
ratio().dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
assert(
  status().textContent?.includes("608 × 1080") || status().textContent?.includes("608"),
  "9:16 updates the intended portrait frame",
);

ratio().value = "1";
ratio().dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
size().value = "2160";
size().dispatchEvent(new MiniEvent("change", { bubbles: true }) as unknown as Event);
assert(status().textContent?.includes("2160 × 2160"), "2160 updates the intended frame");
start().click();
await flush();
assert(runtime.last?.size === 2160, "second export uses 2160");
(ui.element.querySelector('[data-testid="export-download"]') as HTMLButtonElement).click();
await flush();
assert(downloads.at(-1)?.name === "jelly-2160.png", "2160 keeps the size in the filename");

runtime.fail = {
  ok: false,
  code: "recoverable-error",
  message: "Cette taille dépasse le budget de capture du périphérique.",
};
start().click();
await flush();
assert(ui.element.dataset.phase === "error", "resource errors are a named error state");
assert(
  status().textContent?.includes("budget") || status().textContent?.includes("périphérique"),
  "resource errors keep the engine message",
);
assert(JSON.stringify(app.getState().document) === before, "a failed export leaves the scene unchanged");

const emptyRuntime = new ExportRuntime();
emptyRuntime.blob = new Blob([], { type: "image/png" });
const emptyApp = createJellyApp(emptyRuntime);
const emptyUi = mountImageExportDialog(emptyApp, { run: (command) => emptyApp.dispatch(command) });
document.body.append(emptyUi.element);
emptyApp.subscribe((state) => emptyUi.render(state));
emptyUi.render(emptyApp.getState());
(emptyUi.element.querySelector('[data-testid="export-image"]') as HTMLButtonElement).click();
await flush();
assert(emptyUi.element.dataset.phase === "error", "an empty PNG is not treated as success");
assert(
  emptyUi.element.querySelector('[data-testid="export-status"]')?.textContent?.includes("PNG"),
  "empty PNG is named",
);
emptyUi.dispose();

runtime.hang = true;
start().click();
await flush(8);
assert(ui.element.dataset.phase === "exporting", "a long export enters the exporting state");
assert(start().disabled, "export cannot be started twice");
assert(!cancel().disabled, "cancel is available during export");
ui.noteProgress("Export de l’image…");
assert(status().textContent?.includes("Export"), "progress is shown during export");
cancel().click();
await flush();
assert(ui.element.dataset.phase === "cancelled", "cancel settles as cancelled");
assert(status().textContent?.includes("annulé"), "cancelled copy is explicit");
runtime.hang = false;

app.reportSimulation({ status: "busy" });
ui.render(app.getState());
assert(start().disabled, "a busy simulation locks export");
app.reportSimulation({ status: "ready" });
ui.render(app.getState());

unsubscribe();
ui.dispose();
assert(ui.element.childNodes.length === 0, "dispose clears the dialog");
assert(
  [...createdUrls].every((url) => revokedUrls.includes(url)),
  "dispose revokes preview object URLs",
);

console.log(`verify-ui-export: ${assertions} assertions passed`);
