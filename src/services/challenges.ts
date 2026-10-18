import { hasBasin, hasSalon } from "../app/floor.ts";
import type { FloorKind } from "../app/types.ts";
import { heightOnSolid, type SolidBody } from "../physics/solids.ts";
import { TOWN } from "../physics/town-layout.ts";

/** Small goals met by the embodied mascot under real physics. */
export type ChallengeId = "seat" | "back" | "table" | "plunge" | "wall" | "snack" | "chimera" | "town-tower" | "town-bridges" | "town-fountain";
export const CHALLENGES: readonly { id: ChallengeId; label: string }[] = Object.freeze([
  { id: "seat", label: "Monter sur le canapé" },
  { id: "back", label: "Atteindre le dossier" },
  { id: "table", label: "Grimper sur la table" },
  { id: "plunge", label: "Plonger depuis le canapé" },
  { id: "wall", label: "Grimper jusqu’en haut du mur" },
  { id: "snack", label: "Avaler une lettre" },
  { id: "chimera", label: "Devenir une chimère" },
  { id: "town-tower", label: "Monter sur la tour de l’horloge" },
  { id: "town-bridges", label: "Traverser les deux ponts" },
  { id: "town-fountain", label: "Se baigner dans la fontaine" },
]);
export const CHALLENGES_KEY = "jelly-challenges-v1";
export const PLUNGE_WINDOW_S = 1.5;
const SUPPORT = .006, WALL_TOP = .01;

/** What one physics step tells about the embodied mascot. All times are simulation seconds. */
export type ChallengeSnapshot = {
  floor: FloorKind;
  time: number;
  /** Accepted simulation time of this update, never wall-clock time. */
  deltaSeconds?: number;
  wading?: number;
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
  private lastTime: number | null = null;
  private townPoint: { x: number; z: number } | null = null;
  private fountainSeconds = 0;
  private crossed = new Set<number>();
  private bridgePasses = TOWN.bridges.map(() => ({ entry: 0, deck: false }));

  /** Goals met by this step. Callers keep the record of what was already met. */
  step(snapshot: ChallengeSnapshot): ChallengeId[] {
    const anywhere: ChallengeId[] = [...(snapshot.events.includes("swallow") ? ["snack" as const] : []), ...(snapshot.events.includes("graft") ? ["chimera" as const] : [])];
    const elapsed = this.lastTime === null ? 0 : snapshot.time - this.lastTime;
    if (elapsed < 0) this.resetTown();
    this.lastTime = snapshot.time;
    const dt = snapshot.deltaSeconds ?? elapsed;
    if (snapshot.floor === "town") {
      this.onSofa = false;
      return [...this.inTown(snapshot, Number.isFinite(dt) ? Math.max(0, Math.min(.1, dt)) : 0), ...anywhere];
    }
    this.resetTown();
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

  private inTown(s: ChallengeSnapshot, dt: number): ChallengeId[] {
    const met: ChallengeId[] = [], support = supportUnder(s);
    if (support?.id === "town:tower") met.push("town-tower");
    const moved = this.townPoint && Math.hypot(s.px - this.townPoint.x, s.pz - this.townPoint.z) > .08;
    this.townPoint = { x: s.px, z: s.pz };
    TOWN.bridges.forEach((b, i) => {
      if (this.crossed.has(i)) return;
      const pass = this.bridgePasses[i]!, dx = s.px - b.x;
      if (moved || (s.wading ?? 0) > 0 || Math.abs(s.pz - b.z) > TOWN.bridge.hz + .025) {
        pass.entry = 0; pass.deck = false; return;
      }
      if (!pass.deck && s.grounded && Math.abs(dx) >= TOWN.bridge.hx) pass.entry = Math.sign(dx);
      if (support?.id.startsWith(`town:bridge-${i}:deck-`)) {
        if (!pass.entry && Math.abs(dx) > TOWN.bridge.hx - .03) pass.entry = Math.sign(dx);
        if (pass.entry && Math.abs(dx) < .045) pass.deck = true;
      }
      if (pass.deck && s.grounded && pass.entry * dx <= -(TOWN.bridge.hx - .006)) this.crossed.add(i);
    });
    if (this.crossed.size === TOWN.bridges.length) met.push("town-bridges");
    const f = TOWN.fountain;
    if ((s.wading ?? 0) > 0 && Math.hypot(s.px - f.x, s.pz - f.z) < f.radius - f.rimThickness) this.fountainSeconds += dt;
    if (this.fountainSeconds >= 2 - 1e-9) met.push("town-fountain");
    return met;
  }

  private resetTown(): void {
    this.townPoint = null; this.fountainSeconds = 0; this.crossed.clear();
    for (const pass of this.bridgePasses) { pass.entry = 0; pass.deck = false; }
  }

  reset(): void { this.leftSofaAt = -Infinity; this.onSofa = false; this.lastTime = null; this.resetTown(); }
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
