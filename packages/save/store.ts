import {dayKey} from "#sim/clock.ts";
import {initialVillage, validateVillage, type VillageState} from "#sim/store.ts";
import {decodeLegacy, decodeSave, encodeSave, LEGACY_VILLAGE_KEY, type LoadedSave, type SaveModule} from "./envelope.ts";

/**
 * Where the save lives. IndexedDB in the browser (src/services/save-backend.ts), memory in tests.
 * With `expected`, `write` replaces the save only if it still holds exactly that text (null: no save), in one step; it resolves whether it wrote.
 */
export type SaveBackend = {read(): Promise<string | null>; write(text: string, expected?: string | null): Promise<boolean>};
/** The first format's storage, read once for the migration. */
export type LegacyStorage = {getItem(key: string): string | null};

export function memoryBackend(initial: string | null = null): SaveBackend & {text: string | null; writes: number} {
  return {text: initial, writes: 0, async read() { return this.text; }, async write(text, expected) { if (expected !== undefined && this.text !== expected) return false; this.text = text; this.writes++; return true; }};
}

/**
 * Owns the village state. Reads and changes are synchronous; writes go to the backend after a short delay,
 * one at a time. No scene, DOM or renderer enters this owner.
 * Every page opens its own owner on the same save: one writes only its own changes, and only over the save it last saw.
 */
export class VillageStore {
  private state: VillageState;
  private visiting = false;
  static postcard(state: VillageState, date: Date): VillageStore {
    const store = new VillageStore(null, () => date, {state, protected: true, extra: {}}, false, 0);
    store.visiting = true;
    return store;
  }
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private writing: Promise<void> = Promise.resolve();
  private readonly backend: SaveBackend | null;
  private readonly now: () => Date;
  private readonly delay: number;
  private protectedSave: boolean;
  /** The last read failed: what the backend holds is unknown, so nothing is written over it. */
  private unread = false;
  /** The save this owner last read or wrote; `undefined` after an import, which replaces whatever is there. */
  private base: string | null | undefined = null;
  /** Changes made, and how many of them the backend holds: an owner with nothing new never writes. */
  private edits = 0;
  private saved = 0;
  private extra: Record<string, SaveModule>;
  private fresh = false;
  available: boolean;
  /** Another page changed the save since this one read it: this page stops saving until it is reloaded. */
  elsewhere = false;

  /** Loads the save; on first launch with this format, migrates `jelly-village-v1` and writes it at once. */
  static async open(backend: SaveBackend | null, now: () => Date, legacy: LegacyStorage | null = null, delay = 200): Promise<VillageStore> {
    let loaded: LoadedSave | null = null, text: string | null | undefined = null, available = !!backend, migrated = false, unread = false;
    let noLegacySave = false;
    // An unreadable store keeps the session playable without persistence; a damaged save starts a new village, as before.
    try { text = await backend?.read(); } catch { available = false; unread = true; }
    try {
      if (text) loaded = decodeSave(text, now());
      else {
        const old = legacy?.getItem(LEGACY_VILLAGE_KEY);
        noLegacySave = !old;
        if (old && old.length < 200000) { loaded = decodeLegacy(old, now()); migrated = !loaded.protected; }
      }
    } catch { loaded = null; }
    const store = new VillageStore(backend, now, loaded ?? {state: initialVillage(now()), protected: false, extra: {}}, available, delay);
    store.fresh = text === null && noLegacySave && store.available;
    store.unread = unread; store.base = text ?? null;
    if (migrated) { store.edits++; await store.flush(); }
    store.rollover();
    return store;
  }

  private constructor(backend: SaveBackend | null, now: () => Date, loaded: LoadedSave, available: boolean, delay: number) {
    this.backend = backend; this.now = now; this.delay = delay;
    this.state = loaded.state; this.protectedSave = loaded.protected; this.extra = loaded.extra;
    this.available = available && !loaded.protected;
  }

  get snapshot(): VillageState { return structuredClone(this.state); }
  get needsArrival(): boolean { return this.fresh && !this.state.arrival && !this.elsewhere; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  change(edit: (next: VillageState) => void): void {
    if (this.visiting) return;
    const next = this.snapshot; edit(next); this.state = validateVillage(next, this.now()); this.edits++;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delay);
    this.listeners.forEach(fn => fn());
  }
  rollover(): boolean {
    const today = dayKey(this.now());
    // Turning the clock back must never erase today's work or duplicate rewards.
    if (today <= this.state.day) return false;
    this.change(s => { s.day = today; s.collected = []; s.daily = {}; s.requests = {}; });
    return true;
  }
  /**
   * Writes the current state now. Resolves once the backend has it; `available` tells whether it did.
   * After a failed read, it first reads again: an empty backend can be written, an existing save is kept for the next launch.
   * A save changed by another page since this one saw it is never replaced (audit of 28 October, B2).
   */
  flush(): Promise<void> {
    if (this.visiting) return Promise.resolve();
    if (this.timer !== undefined) clearTimeout(this.timer); this.timer = undefined;
    const text = encodeSave(this.state, this.now(), this.extra), edits = this.edits;
    this.writing = this.writing.then(async () => {
      try {
        if (!this.backend || this.protectedSave) throw new Error("Stockage bloqué");
        if (this.unread) { const existing = await this.backend.read(); this.unread = false; if (existing) { this.protectedSave = true; throw new Error("Sauvegarde non lue"); } this.base = null; }
        if (edits === this.saved) return;
        if (!await this.backend.write(text, this.base)) { this.protectedSave = this.elsewhere = true; throw new Error("Sauvegarde modifiée ailleurs"); }
        this.base = text; this.saved = edits; this.available = true;
      }
      catch { this.available = false; }
    });
    return this.writing;
  }
  /** The whole save as a file, for the player to keep or move to another browser. */
  exportText(): string { return encodeSave(this.state, this.now(), this.extra); }
  /** Replaces the village with a saved file. Throws, leaving the village unchanged, on a damaged or newer file. */
  importText(text: string): void {
    if (this.visiting) throw new Error("Cette carte postale est en lecture seule.");
    const loaded = decodeSave(text, this.now());
    if (loaded.protected) throw new Error("Cette sauvegarde vient d'une version plus récente du jeu.");
    // Importing is the player's explicit choice to replace whatever the backend holds.
    this.extra = loaded.extra; this.protectedSave = this.elsewhere = this.unread = false; this.base = undefined;
    this.fresh = false;
    this.change(s => { delete s.arrival; delete s.journey; delete s.memories; delete s.visitors; delete s.summer; delete s.landscape; delete s.home; delete s.address; delete s.progress; delete s.stickers; delete s.dropped; Object.assign(s, loaded.state); });
    this.rollover();
  }
  async dispose(): Promise<void> { await this.flush(); this.listeners.clear(); }
}
