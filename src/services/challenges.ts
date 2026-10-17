import { hasBasin, hasSalon } from "../app/floor.ts";
import type { FloorKind } from "../app/types.ts";
import { heightOnSolid, type SolidBody } from "../physics/solids.ts";

/** Seven small goals, mostly in the living room, met by the embodied mascot under real physics. */
export type ChallengeId = "seat" | "back" | "table" | "plunge" | "wall" | "snack" | "chimera";
export const CHALLENGES: readonly { id: ChallengeId; label: string }[] = Object.freeze([
  { id: "seat", label: "Monter sur le canapé" },
  { id: "back", label: "Atteindre le dossier" },
  { id: "table", label: "Grimper sur la table" },
  { id: "plunge", label: "Plonger depuis le canapé" },
  { id: "wall", label: "Grimper jusqu’en haut du mur" },
  { id: "snack", label: "Avaler une lettre" },
  { id: "chimera", label: "Devenir une chimère" },
]);
export const CHALLENGES_KEY = "jelly-challenges-v1";
export const PLUNGE_WINDOW_S = 1.5;
const SUPPORT = .006, WALL_TOP = .01;

/** What one physics step tells about the embodied mascot. All times are simulation seconds. */
export type ChallengeSnapshot = {
  floor: FloorKind;
  time: number;
  px: number; py: number; pz: number; half: number;
  grounded: boolean;
  climbing: { id: string } | null;
  solids: readonly SolidBody[];
  /** Events of this step concerning this mascot. */
  events: readonly ("waterEnter" | "swallow" | "graft")[];
};

/** The solid the mascot stands on, if any, matching the world's own support rule. */
export function supportUnder(snapshot: ChallengeSnapshot): SolidBody | null {
  if (!snapshot.grounded) return null;
  const feet = snapshot.py - snapshot.half;
  let best: SolidBody | null = null, bestTop = -Infinity;
  for (const solid of snapshot.solids) {
    const top = heightOnSolid(solid, snapshot.px, snapshot.pz);
    if (top !== null && Math.abs(feet - top) <= SUPPORT && top > bestTop) { best = solid; bestTop = top; }
  }
  return best;
}

/** Deterministic: the same snapshots in the same order meet the same goals. */
export class ChallengeTracker {
  private leftSofaAt = -Infinity;
  private onSofa = false;

  /** Goals met by this step. Callers keep the record of what was already met. */
  step(snapshot: ChallengeSnapshot): ChallengeId[] {
    const anywhere: ChallengeId[] = [...(snapshot.events.includes("swallow") ? ["snack" as const] : []), ...(snapshot.events.includes("graft") ? ["chimera" as const] : [])];
    if (!hasSalon(snapshot.floor)) { this.onSofa = false; return anywhere; }
    const met: ChallengeId[] = [];
    const support = supportUnder(snapshot);
    const id = support?.id ?? "";
    if (id.startsWith("salon:sofa-seat")) met.push("seat");
    if (id === "salon:sofa-back") met.push("back");
    if (id === "salon:table-top") met.push("table");
    const sofa = id.startsWith("salon:sofa-seat") || id === "salon:sofa-back";
    if (this.onSofa && !sofa) this.leftSofaAt = snapshot.time;
    this.onSofa = sofa;
    if (hasBasin(snapshot.floor) && snapshot.events.includes("waterEnter") && snapshot.time - this.leftSofaAt <= PLUNGE_WINDOW_S) met.push("plunge");
    const wall = snapshot.climbing && snapshot.solids.find(solid => solid.id === snapshot.climbing!.id && solid.surface === "wall");
    if (wall && snapshot.py + snapshot.half >= wall.py + wall.hy - WALL_TOP) met.push("wall");
    return [...met, ...anywhere];
  }

  reset(): void { this.leftSofaAt = -Infinity; this.onSofa = false; }
}

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

/** Goals met in this browser, across compositions. */
export class ChallengeLog {
  private met = new Set<ChallengeId>();
  private readonly storage: Storage | null;
  constructor(storage: Storage | null) {
    this.storage = storage;
    try {
      const raw = storage?.getItem(CHALLENGES_KEY);
      const list = raw && raw.length < 1000 ? JSON.parse(raw) : [];
      if (Array.isArray(list)) for (const id of list) if (CHALLENGES.some(item => item.id === id)) this.met.add(id);
    } catch { /* Private window: goals last for the visit. */ }
  }
  done(): ReadonlySet<ChallengeId> { return this.met; }
  /** True when the goal is newly met. */
  complete(id: ChallengeId): boolean {
    if (this.met.has(id)) return false;
    this.met.add(id); this.save(); return true;
  }
  reset(): void { this.met.clear(); this.save(); }
  private save(): void { try { this.storage?.setItem(CHALLENGES_KEY, JSON.stringify([...this.met])); } catch { /* Session record still works. */ } }
}
