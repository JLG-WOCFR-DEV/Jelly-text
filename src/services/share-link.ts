import { decodeScene, encodeScene, MAX_SCENE_BYTES } from "../app/scene.ts";
import type { SceneDocument } from "../app/types.ts";

export const SHARE_LINK_LIMIT = 16_000;
export const SHARE_LINK_TOO_LARGE = "Composition trop grande pour un lien : exporte-la en fichier.";
const UNREADABLE = "Ce lien de composition est illisible. Demande un nouveau lien.";

async function transform(bytes: Uint8Array<ArrayBuffer>, compress: boolean): Promise<Uint8Array<ArrayBuffer>> {
  const codec = compress ? new CompressionStream("deflate-raw") : new DecompressionStream("deflate-raw");
  const reader = new Blob([bytes]).stream().pipeThrough(codec).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > (compress ? SHARE_LINK_LIMIT : MAX_SCENE_BYTES)) {
        await reader.cancel();
        throw new Error(compress ? SHARE_LINK_TOO_LARGE : UNREADABLE);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function base64url(bytes: Uint8Array): string {
  if (typeof bytes.toBase64 === "function") return bytes.toBase64({ alphabet: "base64url", omitPadding: true });
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(data: string): Uint8Array<ArrayBuffer> {
  if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(data, { alphabet: "base64url" });
  const binary = atob(data.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (data.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Scene data never leaves this process; the address is injectable for CPU tests. */
export async function encodeShareLink(
  document: SceneDocument,
  address: Pick<Location, "origin" | "pathname"> = location,
): Promise<string> {
  const bytes = new TextEncoder().encode(encodeScene(document));
  let packed: Uint8Array<ArrayBuffer>;
  try {
    packed = await transform(bytes, true);
  } catch (error) {
    if (error instanceof Error && error.message === SHARE_LINK_TOO_LARGE) throw error;
    throw new Error("Ce navigateur ne peut pas créer de lien. Exporte la composition en fichier.");
  }
  const link = `${address.origin}${address.pathname}#scene=${base64url(packed)}`;
  if (link.length > SHARE_LINK_LIMIT) throw new Error(SHARE_LINK_TOO_LARGE);
  return link;
}

/** Bounded decompression, then the same validation as a composition file. */
export async function decodeShareLink(hash: string): Promise<SceneDocument> {
  try {
    if (!hash.startsWith("#scene=") || hash.length > SHARE_LINK_LIMIT) throw new Error(UNREADABLE);
    const data = hash.slice(7);
    if (!/^[A-Za-z0-9_-]+$/.test(data) || data.length % 4 === 1) throw new Error(UNREADABLE);
    const plain = await transform(fromBase64url(data), false);
    return decodeScene(new TextDecoder("utf-8", { fatal: true }).decode(plain));
  } catch {
    throw new Error(UNREADABLE);
  }
}

type IncomingShare = { scene: SceneDocument | null; message: string | null };
let incoming: Promise<IncomingShare> | null = null;
/** main starts validation before reading the local draft; Chrome only offers the result. */
export function prepareIncomingShare(hash: string): void {
  incoming = hash.startsWith("#scene=")
    ? decodeShareLink(hash).then(
        (scene) => ({ scene, message: null }),
        (error) => ({ scene: null, message: error instanceof Error ? error.message : UNREADABLE }),
      )
    : null;
}
export const incomingShare = () => incoming;
export function dismissIncomingShare(): void {
  incoming = null;
}
