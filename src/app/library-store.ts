import { decodeScene, encodeScene, validateScene } from "./scene.ts";
import type { SceneDocument } from "./types.ts";
import {
  IndexedDBLibraryBackend,
  LibraryError,
  storageError,
  validName,
  validStored,
  summary,
  type LibraryBackend,
  type StoredScene,
  type SceneSummary,
} from "./library-common.ts";

export class SceneLibrary {
  private readonly backend: LibraryBackend;
  private readonly now: () => number;
  private readonly createId: () => string;
  private readonly deleted = new Map<string, StoredScene>();
  private recoverySequence = 0;

  constructor(
    backend: LibraryBackend = new IndexedDBLibraryBackend(),
    options: { now?: () => number; createId?: () => string } = {},
  ) {
    this.backend = backend;
    this.now = options.now ?? Date.now;
    this.createId = options.createId ?? (() => crypto.randomUUID());
  }

  async list(): Promise<{ items: SceneSummary[]; warnings: { id: string; message: string }[] }> {
    let entries: StoredScene[];
    try {
      entries = await this.backend.list();
    } catch (error) {
      throw storageError(error);
    }
    const items: SceneSummary[] = [];
    const warnings: { id: string; message: string }[] = [];
    for (const entry of entries) {
      try {
        items.push(summary(validStored(entry)));
      } catch (error) {
        warnings.push({
          id: entry?.id ?? "inconnu",
          message: error instanceof Error ? error.message : "Scène invalide.",
        });
      }
    }
    items.sort((a, b) => b.modifiedAt - a.modifiedAt || a.id.localeCompare(b.id));
    return { items, warnings };
  }

  private async read(id: string): Promise<StoredScene> {
    try {
      const entry = await this.backend.get(id);
      if (!entry) throw new LibraryError("not-found", "Cette scène n’existe plus.");
      return validStored(entry);
    } catch (error) {
      throw storageError(error);
    }
  }

  async load(id: string): Promise<SceneDocument> {
    return decodeScene((await this.read(id)).sceneJson);
  }

  async save(input: {
    id?: string;
    name: string;
    document: SceneDocument;
    thumbnail?: Blob | null;
  }): Promise<SceneSummary> {
    const name = validName(input.name);
    let document: SceneDocument;
    try {
      document = validateScene({ ...input.document, name });
    } catch (error) {
      throw new LibraryError("invalid-scene", error instanceof Error ? error.message : "Scène invalide.");
    }
    const previous = input.id ? await this.read(input.id) : undefined;
    const entry: StoredScene = {
      id: input.id ?? this.createId(),
      name,
      sceneJson: encodeScene(document),
      engine: document.engine,
      modifiedAt: this.now(),
      thumbnail: input.thumbnail === undefined ? (previous?.thumbnail ?? null) : input.thumbnail,
    };
    if (entry.thumbnail !== null && !(entry.thumbnail instanceof Blob))
      throw new LibraryError("invalid-scene", "La vignette doit être une image Blob.");
    try {
      await this.backend.put(entry, !input.id);
    } catch (error) {
      throw storageError(error);
    }
    return summary(entry);
  }

  async rename(id: string, name: string): Promise<SceneSummary> {
    const entry = await this.read(id);
    return this.save({ id, name: validName(name), document: decodeScene(entry.sceneJson) });
  }

  async duplicate(id: string): Promise<SceneSummary> {
    const entry = await this.read(id);
    return this.save({ name: entry.name, document: decodeScene(entry.sceneJson), thumbnail: entry.thumbnail });
  }

  async remove(id: string): Promise<{ recoveryId: string }> {
    const entry = await this.read(id);
    try {
      await this.backend.remove(id);
    } catch (error) {
      throw storageError(error);
    }
    const recoveryId = `deleted-${++this.recoverySequence}`;
    this.deleted.set(recoveryId, entry);
    // Keep only a few thumbnails in memory; undo deletion is a session action.
    if (this.deleted.size > 5) this.deleted.delete(this.deleted.keys().next().value!);
    return { recoveryId };
  }

  async undoRemove(recoveryId: string): Promise<SceneSummary> {
    const entry = this.deleted.get(recoveryId);
    if (!entry) throw new LibraryError("not-found", "Cette suppression ne peut plus être annulée.");
    try {
      await this.backend.put(entry, true);
    } catch (error) {
      throw storageError(error);
    }
    this.deleted.delete(recoveryId);
    return summary(entry);
  }
}
