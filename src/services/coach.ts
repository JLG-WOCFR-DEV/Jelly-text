import { hasSalon } from "../app/floor.ts";
import type { FloorKind } from "../app/types.ts";
import type { SolidBody } from "../physics/solids.ts";

/** Teach by playing: one short hint, once, when the gesture becomes useful. */
export type CueId =
  | "play-keys"
  | "play-touch"
  | "furniture"
  | "swim-out"
  | "long-press"
  | "space-bounce"
  | "town-roof"
  | "town-night";
export const COACH_KEY = "jelly-coach-v1";
export const CUE_TEXT: Readonly<Record<CueId, string>> = Object.freeze({
  "play-keys": "Flèches ou ZQSD : elle marche.",
  "play-touch": "Touche Incarner pour la promener.",
  furniture: "Avance contre le canapé : hop, elle saute dessus.",
  "swim-out": "Nage vers le bord pour sortir.",
  "long-press": "Appui long pour la poser précisément.",
  "space-bounce": "Espace : elle rebondit.",
  "town-roof": "Monte sur un toit : avance contre une maison.",
  "town-night": "Essaie la nuit : Décor → Nuit. La statue s’allume.",
});
/** Place-specific hints are useful during Incarner; other transaction hints stay quiet. */
export function cueAllowedInTransaction(id: CueId, exploring: boolean): boolean {
  return exploring && id === "town-roof";
}
const CUE_IDS = Object.keys(CUE_TEXT) as CueId[];
/** Priority when several hints are due together. */
const ORDER: readonly CueId[] = [
  "town-night",
  "town-roof",
  "furniture",
  "swim-out",
  "play-keys",
  "play-touch",
  "long-press",
  "space-bounce",
];
export const TOWN_DAY_MS = 40000;
export const IDLE_BEFORE_PLAY_MS = 6000;
export const NEAR_FURNITURE_MS = 1000;
export const SWIMMING_MS = 2000;
export const BETWEEN_CUES_MS = 20000;
const NEAR_SEAT = 0.08;

export type CoachSignal =
  | { type: "scene"; hasMascot: boolean }
  | { type: "decor"; floor: FloorKind; hour?: number }
  | { type: "key" }
  | { type: "gesture"; kind: "grab" | "place" }
  | {
      type: "explore";
      x: number;
      z: number;
      feet: number;
      swimming: boolean;
      floor: FloorKind;
      solids: readonly SolidBody[];
    }
  | { type: "select"; mascot: boolean };

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

/** Standing on the floor within a few centimetres in front of a sofa seat. */
export function nearSeat(x: number, z: number, feet: number, solids: readonly SolidBody[]): boolean {
  return solids.some((solid) => {
    if (!solid.id.startsWith("salon:sofa-seat")) return false;
    const front = solid.pz + solid.hz;
    return (
      feet < solid.py + solid.hy - 0.01 && Math.abs(x - solid.px) <= solid.hx && z >= front && z - front <= NEAR_SEAT
    );
  });
}

export class Coach {
  enabled = true;
  private seen = new Set<CueId>();
  private sceneAt: number | null = null;
  private acted = false;
  private nearSince: number | null = null;
  private swimSince: number | null = null;
  private grabs = 0;
  private places = 0;
  private bounceAsked = false;
  private inTown = false;
  private townDaySince: number | null = null;
  private lastShown = -Infinity;
  private readonly storage: Storage | null;
  private readonly now: () => number;
  private readonly coarse: boolean;

  constructor(storage: Storage | null, now: () => number, coarse: boolean) {
    this.storage = storage;
    this.now = now;
    this.coarse = coarse;
    try {
      const raw = storage?.getItem(COACH_KEY);
      const list = raw && raw.length < 1000 ? JSON.parse(raw) : [];
      if (Array.isArray(list)) for (const id of list) if (CUE_IDS.includes(id)) this.seen.add(id);
    } catch {
      /* Private window or corrupt data: hints show once per visit. */
    }
  }

  isSeen(id: CueId): boolean {
    return this.seen.has(id);
  }

  markSeen(id: CueId): void {
    this.seen.add(id);
    this.lastShown = this.now();
    try {
      this.storage?.setItem(COACH_KEY, JSON.stringify([...this.seen]));
    } catch {
      /* Session memory still works. */
    }
  }

  observe(signal: CoachSignal): void {
    const now = this.now();
    if (signal.type === "decor") {
      const h = signal.hour ?? 15;
      this.townDaySince = signal.floor === "town" && h >= 7 && h < 18 ? (this.townDaySince ?? now) : null;
      return;
    }
    if (signal.type === "scene") {
      this.sceneAt = signal.hasMascot ? now : null;
      this.acted = false;
      this.inTown = false;
      return;
    }
    if (signal.type === "key") {
      this.acted = true;
      return;
    }
    if (signal.type === "gesture") {
      this.acted = true;
      if (signal.kind === "grab") this.grabs++;
      else this.places++;
      return;
    }
    if (signal.type === "select") {
      if (signal.mascot && !this.coarse) this.bounceAsked = true;
      return;
    }
    this.acted = true;
    this.inTown = signal.floor === "town";
    const near = hasSalon(signal.floor) && !signal.swimming && nearSeat(signal.x, signal.z, signal.feet, signal.solids);
    this.nearSince = near ? (this.nearSince ?? now) : null;
    this.swimSince = signal.swimming ? (this.swimSince ?? now) : null;
  }

  /** `quiet` may gate each cue: the UI admits only decor hints during Incarner, and none behind a panel or replay. */
  due(quiet: boolean | ((id: CueId) => boolean) = true): CueId | null {
    if (!this.enabled || quiet === false) return null;
    const now = this.now();
    if (now - this.lastShown < BETWEEN_CUES_MS) return null;
    const ready: Record<CueId, boolean> = {
      "town-night": this.townDaySince !== null && now - this.townDaySince >= TOWN_DAY_MS,
      "town-roof": this.inTown,
      "play-keys": !this.coarse && this.sceneAt !== null && !this.acted && now - this.sceneAt >= IDLE_BEFORE_PLAY_MS,
      "play-touch": this.coarse && this.sceneAt !== null && !this.acted && now - this.sceneAt >= IDLE_BEFORE_PLAY_MS,
      furniture: this.nearSince !== null && now - this.nearSince >= NEAR_FURNITURE_MS,
      "swim-out": this.swimSince !== null && now - this.swimSince >= SWIMMING_MS,
      "long-press": this.grabs >= 3 && this.places === 0,
      "space-bounce": this.bounceAsked,
    };
    return ORDER.find((id) => ready[id] && !this.seen.has(id) && (typeof quiet !== "function" || quiet(id))) ?? null;
  }
}
