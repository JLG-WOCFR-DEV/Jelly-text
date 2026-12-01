import {
  appendText,
  createDefaultDocument,
  createWelcomeDocument,
  encodeScene,
  MAX_SCENE_OBJECTS,
  validateScene,
} from "../src/app/scene.ts";
import {
  decodeShareLink,
  encodeShareLink,
  SHARE_LINK_LIMIT,
  SHARE_LINK_TOO_LARGE,
} from "../src/services/share-link.ts";
let assertions = 0,
  requests = 0;
const assert = (ok: unknown, message: string) => {
  assertions++;
  if (!ok) throw new Error(message);
};
const address = { origin: "https://jelly.test", pathname: "/atelier/" };
const oldFetch = globalThis.fetch;
const toBase64 = Object.getOwnPropertyDescriptor(Uint8Array.prototype, "toBase64");
const fromBase64 = Object.getOwnPropertyDescriptor(Uint8Array, "fromBase64");
globalThis.fetch = async () => {
  requests++;
  throw new Error("Aucun accès réseau autorisé dans le codec.");
};
try {
  const source = createWelcomeDocument();
  source.name = "Chimère de Zoé";
  const host = source.objects.find((item) => item.mascot)!;
  const letter = source.objects.find((item) => item.char === "J")!;
  letter.graftedTo = { host: host.id, seat: [0.058, 0, 0, 0.2] };
  const scene = validateScene(source),
    before = JSON.stringify(scene);
  const started = performance.now(),
    link = await encodeShareLink(scene, address),
    encodeMs = performance.now() - started;
  assert(link.startsWith("https://jelly.test/atelier/#scene="), "origin and path precede the scene hash");
  assert(
    link.length <= SHARE_LINK_LIMIT && /^[A-Za-z0-9_-]+$/.test(link.split("#scene=")[1]!),
    "payload is bounded unpadded base64url",
  );
  const decodeStarted = performance.now(),
    decoded = await decodeShareLink(new URL(link).hash),
    decodeMs = performance.now() - decodeStarted;
  assert(JSON.stringify(decoded) === before, "exact canonical round trip includes the chimera and French name");
  assert(
    decoded.objects.find((item) => item.id === letter.id)?.graftedTo?.host === host.id,
    "the graft still points to its host",
  );
  assert(JSON.stringify(scene) === before, "encoding never mutates the composition");
  assert((await encodeShareLink(scene, address)) === link, "the same document makes the same link");
  // Older browsers must produce the exact same links as the ES2026 byte codecs.
  Object.defineProperty(Uint8Array.prototype, "toBase64", { configurable: true, value: undefined });
  const fallbackLink = await encodeShareLink(scene, address);
  assert(fallbackLink === link, "legacy encoding preserves the native base64url format");
  assert(
    JSON.stringify(await decodeShareLink(new URL(fallbackLink).hash)) === before,
    "native decoding accepts a legacy link",
  );
  Object.defineProperty(Uint8Array, "fromBase64", { configurable: true, value: undefined });
  assert(JSON.stringify(await decodeShareLink(new URL(link).hash)) === before, "legacy decoding accepts a native link");
  if (toBase64) Object.defineProperty(Uint8Array.prototype, "toBase64", toBase64);
  else Reflect.deleteProperty(Uint8Array.prototype, "toBase64");
  assert(
    JSON.stringify(await decodeShareLink(new URL(await encodeShareLink(scene, address)).hash)) === before,
    "native encoding works with legacy decoding",
  );
  if (fromBase64) Object.defineProperty(Uint8Array, "fromBase64", fromBase64);
  else Reflect.deleteProperty(Uint8Array, "fromBase64");
  for (const hash of [new URL(link).hash.slice(0, -8), "#scene=a", "#scene=%broken", "#scene=", "#other=abc"]) {
    let message = "";
    try {
      await decodeShareLink(hash);
    } catch (error) {
      message = (error as Error).message;
    }
    assert(message.includes("illisible"), "truncated or malformed hashes fail with a message");
  }
  let seed = 0x6a09e667;
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const randomId = () => Array.from({ length: 120 }, () => alphabet[Math.floor(random() * alphabet.length)]).join("");
  const big = createDefaultDocument();
  big.objects = [];
  appendText(big, "J".repeat(MAX_SCENE_OBJECTS));
  big.objects.forEach((object, index) => {
    object.id = `${index}-${randomId()}`;
    object.position = [random(), random(), random()];
    object.geometry = {
      size: 0.25 + random() * 2.75,
      spacing: random() * 0.08,
      thickness: 0.3 + random() * 2.7,
      roundness: 0.2 + random() * 1.8,
    };
    object.parameters = { softness: random(), adhesion: random(), melt: random(), preserveLetters: random() };
  });
  assert(encodeScene(big).length > 16000, "the large test is a valid document");
  let largeMessage = "";
  try {
    await encodeShareLink(big, address);
  } catch (error) {
    largeMessage = (error as Error).message;
  }
  assert(largeMessage === SHARE_LINK_TOO_LARGE, "a document too large for a link offers a file export");
  assert(requests === 0, "codec performs no network request");
  console.log(
    JSON.stringify({ kind: "share-link", assertions, characters: link.length, encodeMs, decodeMs, requests }),
  );
} finally {
  globalThis.fetch = oldFetch;
  if (toBase64) Object.defineProperty(Uint8Array.prototype, "toBase64", toBase64);
  else Reflect.deleteProperty(Uint8Array.prototype, "toBase64");
  if (fromBase64) Object.defineProperty(Uint8Array, "fromBase64", fromBase64);
  else Reflect.deleteProperty(Uint8Array, "fromBase64");
}
