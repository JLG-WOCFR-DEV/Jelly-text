import type { MascotShape } from "../sdf/mascot-shapes.ts";

export type SceneTextSignal = { text: string; caret?: number; point: { x: number; y: number } } | null;
export type ReadingKind = "read" | "hello" | "dodo" | "miam" | "delight";
type Point3 = readonly [number, number, number];
export type ReadingAttention = {
  kind: ReadingKind;
  progress: number;
  screen?: { x: number; y: number };
  world?: Point3;
};
const NAMES: Record<MascotShape, string> = {
  drop: "goutte",
  mochi: "mochi",
  cloud: "nuage",
  bunny: "lapin",
  star: "etoile",
  ghost: "fantome",
};

/** Whole French words only. The last word is the one currently being written. */
export function readingReaction(text: string, shape: MascotShape = "drop"): ReadingKind {
  const words = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .match(/[a-z]+/g);
  const word = words?.at(-1);
  return word === "bonjour"
    ? "hello"
    : word === "dodo"
      ? "dodo"
      : word === "miam"
        ? "miam"
        : word === NAMES[shape]
          ? "delight"
          : "read";
}

/** Ephemeral attention: driven by the live UI clock, never saved or replayed. */
export class SceneReader {
  private draft: { signal: NonNullable<SceneTextSignal>; at: number } | null = null;
  private submission: { text: string; point: Point3; at: number } | null = null;
  input(signal: SceneTextSignal, time: number): void {
    this.draft = signal?.text.trim() ? { signal, at: time } : null;
    if (signal) this.submission = null;
  }
  submit(text: string, point: Point3, time: number): void {
    this.draft = null;
    this.submission = text.trim() ? { text, point, at: time } : null;
  }
  attention(shape: MascotShape, time: number): ReadingAttention | undefined {
    const submitted = this.submission;
    if (submitted && time - submitted.at < 2.6)
      return {
        kind: readingReaction(submitted.text, shape),
        progress: Math.max(0, (time - submitted.at) / 2.6),
        world: submitted.point,
      };
    const draft = this.draft;
    if (draft && time - draft.at < 6)
      return {
        kind:
          time - draft.at < 2.6
            ? readingReaction(draft.signal.text.slice(0, draft.signal.caret ?? draft.signal.text.length), shape)
            : "read",
        progress: Math.min(1, Math.max(0, (time - draft.at) / 2.6)),
        screen: draft.signal.point,
      };
    return undefined;
  }
  clear(): void {
    this.draft = null;
    this.submission = null;
  }
}

/** Top of the gel leans up to 4 mm toward the new word, then returns. */
export function readingLean(
  attention: ReadingAttention | undefined,
  body: { px: number; pz: number },
): readonly [number, number] | undefined {
  if (!attention?.world) return undefined;
  const x = attention.world[0] - body.px,
    z = attention.world[2] - body.pz;
  const distance = Math.hypot(x, z);
  if (distance < 0.001) return undefined;
  const amount = 0.004 * Math.sin(Math.PI * attention.progress);
  return [(x / distance) * amount, (z / distance) * amount];
}
