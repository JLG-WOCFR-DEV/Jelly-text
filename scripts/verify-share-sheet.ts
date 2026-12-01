import { installMiniDom, MiniEvent } from "./verify-ui-shell-dom.ts";
import { mountShareSheet } from "../src/ui/share-sheet.ts";
installMiniDom();
let assertions = 0;
const assert = (ok: unknown, text: string) => {
  assertions++;
  if (!ok) throw new Error(text);
};
const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
const revoked: string[] = [];
let next = 0;
URL.createObjectURL = () => `blob:preview-${++next}`;
URL.revokeObjectURL = (url) => {
  revoked.push(url);
};
const nav: { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> } = {};
Object.defineProperty(globalThis, "navigator", { configurable: true, value: nav });
const trigger = document.createElement("button");
document.body.append(trigger);
trigger.focus();
const downloads: string[] = [];
const ui = mountShareSheet({
  onDownload: (_, filename) => {
    downloads.push(filename);
  },
});
document.body.append(ui.element);
const video = new Blob(["video"], { type: "video/webm" });
ui.open(video, "jelly-video.webm", trigger);
assert(!ui.element.querySelector('[data-testid="share-native"]'), "no native button without canShare");
assert(
  document.activeElement === ui.element.querySelector('[data-testid="share-download"]'),
  "download receives focus",
);
(ui.element.querySelector('[data-testid="share-download"]') as HTMLButtonElement).click();
await flush();
assert(downloads.join() === "jelly-video.webm", "download is explicit and keeps filename");
ui.close();
await flush();
assert(
  revoked.join() === "blob:preview-1" && document.activeElement === trigger,
  "close revokes preview and restores origin",
);
let received: ShareData | undefined;
nav.canShare = ({ files }) => files?.[0]?.type === "image/png";
nav.share = async (data) => {
  received = data;
  throw new DOMException("Annulé", "AbortError");
};
ui.open(new Blob(["png"], { type: "image/png" }), "jelly.png", trigger);
const native = ui.element.querySelector('[data-testid="share-native"]') as HTMLButtonElement;
assert(native && document.activeElement === native, "native sharing is offered and focused when accepted");
native.click();
await flush();
assert(
  received?.files?.[0] instanceof File &&
    received.files[0].type === "image/png" &&
    received.files[0].name === "jelly.png" &&
    received.title === "Jelly Text",
  "native share receives a File with the right type, name and title",
);
assert(
  !ui.element.hidden && !ui.element.querySelector('[data-testid="share-status"]')!.textContent,
  "AbortError keeps sheet open without error",
);
nav.share = async () => {
  throw new Error("refus");
};
native.click();
await flush();
assert(
  ui.element.querySelector('[data-testid="share-status"]')!.textContent!.includes("télécharger"),
  "other failures offer a download",
);
document.dispatchEvent(new MiniEvent("keydown", { key: "Escape" }) as unknown as KeyboardEvent);
await flush();
assert(ui.element.hidden && revoked.length === 2, "Escape closes and revokes");
ui.open(video, "jelly-video.webm", trigger);
ui.dispose();
assert(!ui.element.isConnected && revoked.length === 3, "dispose removes and revokes");
console.log(`verify-share-sheet: ${assertions} assertions passed`);
