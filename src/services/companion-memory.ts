import { CALM_MOOD, type Mood } from "../graphics/mascot-mood.ts";
import { browserDraftStorage, type DraftStorage } from "./draft.ts";

export const COMPANION_MEMORY_KEY = "jelly-companions-v1";
export const LONG_ABSENCE_MS = 4 * 60 * 60 * 1000;
export type Welcome = "hello" | "yawn";
type Visit = { mood: Mood; lastVisit: number };

function validVisit(value: unknown): value is Visit {
  if (!value || typeof value !== "object") return false;
  const v = value as Visit;
  return (
    Number.isFinite(v.lastVisit) &&
    v.lastVisit >= 0 &&
    !!v.mood &&
    [v.mood.joy, v.mood.energy, v.mood.fright].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
  );
}

/** Only the live session calls this owner. Clock and storage are injected so
 * replay/export never depend on the date, timezone or previous visits. */
export class CompanionMemory {
  private visits = new Map<string, Visit>();
  private entered = new Set<string>();
  private storage: DraftStorage | null;
  constructor(storage: DraftStorage | null = browserDraftStorage()) {
    this.storage = storage;
    try {
      const raw = storage?.getItem(COMPANION_MEMORY_KEY);
      if (raw && raw.length < 100_000)
        for (const [key, value] of Object.entries(JSON.parse(raw))) {
          if (/^[a-zA-Z0-9_-]{1,96}$/.test(key) && validVisit(value)) this.visits.set(key, value);
        }
    } catch {
      /* Private mode or corrupt data: start calm. */
    }
  }
  enter(key: string, now: number): { mood: Mood; welcome: Welcome | null } {
    const previous = this.visits.get(key);
    const first = !this.entered.has(key);
    this.entered.add(key);
    return {
      mood: { ...(previous?.mood ?? CALM_MOOD) },
      welcome: first && previous ? (now - previous.lastVisit >= LONG_ABSENCE_MS ? "yawn" : "hello") : null,
    };
  }
  remember(key: string, mood: Mood, now: number): void {
    if (Number.isFinite(now) && now >= 0) this.visits.set(key, { mood: { ...mood }, lastVisit: now });
  }
  flush(): void {
    // Bound storage, including companions from compositions no longer present.
    const recent = [...this.visits].sort((a, b) => b[1].lastVisit - a[1].lastVisit).slice(0, 160);
    try {
      this.storage?.setItem(COMPANION_MEMORY_KEY, JSON.stringify(Object.fromEntries(recent)));
    } catch {
      /* Storage can be blocked. */
    }
  }
}

export function isEvening(date: Date): boolean {
  const hour = date.getHours();
  return hour >= 20 || hour < 6;
}

export type CompanionPreference = "welcome" | "reading" | "coach";
const listeners = new Set<() => void>();
const values: Record<CompanionPreference, boolean> = { welcome: true, reading: true, coach: true };
for (const key of ["welcome", "reading", "coach"] as const) {
  try {
    values[key] = browserDraftStorage()?.getItem(`jelly-${key}-enabled`) !== "0";
  } catch {
    /* Default on. */
  }
}
export const companionEnabled = (key: CompanionPreference): boolean => values[key];
export function setCompanionEnabled(key: CompanionPreference, value: boolean): void {
  values[key] = value;
  try {
    browserDraftStorage()?.setItem(`jelly-${key}-enabled`, value ? "1" : "0");
  } catch {
    /* Session preference still works. */
  }
  listeners.forEach((listener) => listener());
}
export function onCompanionPreferenceChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
