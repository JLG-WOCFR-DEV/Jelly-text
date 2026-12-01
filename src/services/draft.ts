import { decodeScene, encodeScene } from "../app/scene.ts";
import type { JellyApp, SceneDocument } from "../app/types.ts";

export const DRAFT_KEY = "jelly-text-draft-v1";
export type DraftStorage = Pick<Storage, "getItem" | "setItem">;
export type DraftStatus = "saved" | "pending" | "unavailable";

export function browserDraftStorage(): DraftStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Only validated compositions are restored. Live physics and UI drafts are not serialized. */
export function readDraft(storage = browserDraftStorage()): SceneDocument | undefined {
  try {
    const value = storage?.getItem(DRAFT_KEY);
    if (!value || value.length > 500_000) return undefined;
    return decodeScene(value);
  } catch {
    return undefined;
  }
}

export function watchDraft(
  app: JellyApp,
  options: {
    storage?: DraftStorage | null;
    onStatus?: (status: DraftStatus) => void;
    delay?: number;
  } = {},
): { flush(force?: boolean): void; dispose(): void } {
  const storage = options.storage === undefined ? browserDraftStorage() : options.storage;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let observedRevision = app.getState().revision;
  let lastJson = encodeScene(app.getState().document);
  let pending = false;
  let deferred = false;
  const stable = () => {
    const state = app.getState();
    return !state.presentation.transaction && !state.presentation.operation && state.simulation.status !== "busy";
  };
  const flush = (force = false) => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (force) pending = true;
    if (disposed || !pending) return;
    if (!stable()) {
      deferred = true;
      return;
    }
    deferred = false;
    try {
      if (!storage) throw new Error("Stockage indisponible");
      const json = encodeScene(app.getState().document);
      storage.setItem(DRAFT_KEY, json);
      lastJson = json;
      pending = false;
      options.onStatus?.("saved");
    } catch {
      options.onStatus?.("unavailable");
    }
  };
  const stop = app.subscribe((state) => {
    if (disposed || !stable()) return;
    if (state.revision === observedRevision) {
      if (pending && deferred) {
        deferred = false;
        timer = setTimeout(() => flush(), options.delay ?? 650);
      }
      return;
    }
    observedRevision = state.revision;
    const json = encodeScene(state.document);
    if (json === lastJson) {
      pending = false;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      if (storage) options.onStatus?.("saved");
      return;
    }
    pending = true;
    options.onStatus?.(storage ? "pending" : "unavailable");
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => flush(), options.delay ?? 650);
  });
  return {
    flush,
    dispose() {
      flush();
      disposed = true;
      stop();
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}
