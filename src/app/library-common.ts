import { clone, decodeScene } from "./scene.ts";
import type { EngineMode, SceneDocument } from "./types.ts";

export type LibraryErrorCode =
  | "invalid-name"
  | "invalid-scene"
  | "storage-unavailable"
  | "quota"
  | "not-found"
  | "conflict"
  | "storage-error";
export class LibraryError extends Error {
  readonly code: LibraryErrorCode;
  constructor(code: LibraryErrorCode, message: string) {
    super(message);
    this.name = "LibraryError";
    this.code = code;
  }
}

export interface StoredScene {
  id: string;
  name: string;
  modifiedAt: number;
  engine: EngineMode;
  sceneJson: string;
  thumbnail: Blob | null;
}
export type SceneSummary = Omit<StoredScene, "sceneJson">;
export interface LibraryBackend {
  list(): Promise<StoredScene[]>;
  get(id: string): Promise<StoredScene | undefined>;
  put(scene: StoredScene, createOnly: boolean): Promise<void>;
  remove(id: string): Promise<void>;
}

export function storageError(error: unknown): LibraryError {
  if (error instanceof LibraryError) return error;
  const name = error instanceof Error ? error.name : "";
  if (name === "QuotaExceededError")
    return new LibraryError(
      "quota",
      "Le stockage local est plein. Libérer de l’espace ou exporter la scène en fichier.",
    );
  if (name === "SecurityError" || name === "InvalidStateError" || name === "NotAllowedError")
    return new LibraryError("storage-unavailable", "Le stockage local n’est pas disponible dans ce navigateur.");
  if (name === "ConstraintError") return new LibraryError("conflict", "Un élément possède déjà cet identifiant.");
  return new LibraryError(
    "storage-error",
    error instanceof Error ? error.message : "Le stockage local n’a pas pu terminer l’opération.",
  );
}

export function validName(name: string): string {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120)
    throw new LibraryError("invalid-name", "Le nom doit contenir entre 1 et 120 caractères.");
  return name.trim();
}
export function validStored(entry: StoredScene): StoredScene {
  if (
    !entry ||
    typeof entry.id !== "string" ||
    !entry.id.length ||
    !Number.isFinite(entry.modifiedAt) ||
    entry.modifiedAt < 0
  )
    throw new LibraryError("invalid-scene", "Les informations de la scène sont invalides.");
  let document: SceneDocument;
  try {
    document = decodeScene(entry.sceneJson);
  } catch (error) {
    throw new LibraryError("invalid-scene", error instanceof Error ? error.message : "Scène invalide.");
  }
  if (validName(entry.name) !== document.name || entry.engine !== document.engine)
    throw new LibraryError("invalid-scene", "Les informations de la scène ne correspondent pas à son contenu.");
  return { ...entry, thumbnail: entry.thumbnail instanceof Blob ? entry.thumbnail : null };
}
export function summary(entry: StoredScene): SceneSummary {
  return {
    id: entry.id,
    name: entry.name,
    modifiedAt: entry.modifiedAt,
    engine: entry.engine,
    thumbnail: entry.thumbnail,
  };
}

/** IndexedDB writes resolve on transaction completion, never merely on request success. */
export class IndexedDBLibraryBackend implements LibraryBackend {
  private readonly factory: IDBFactory | undefined;
  private readonly name: string;
  private database: Promise<IDBDatabase> | null = null;

  constructor(factory: IDBFactory | undefined = globalThis.indexedDB, name = "jelly-text-library") {
    this.factory = factory;
    this.name = name;
  }

  private open(): Promise<IDBDatabase> {
    if (!this.factory)
      return Promise.reject(new LibraryError("storage-unavailable", "IndexedDB n’est pas disponible."));
    if (this.database) return this.database;
    this.database = new Promise((resolve, reject) => {
      const request = this.factory!.open(this.name, 1);
      let abandoned = false;
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("scenes"))
          request.result.createObjectStore("scenes", { keyPath: "id" });
      };
      request.onerror = () => reject(storageError(request.error));
      request.onblocked = () => {
        abandoned = true;
        reject(
          new LibraryError(
            "storage-unavailable",
            "Fermer les autres onglets Jelly Text pour mettre à jour le stockage.",
          ),
        );
      };
      request.onsuccess = () => {
        const database = request.result;
        if (abandoned) {
          database.close();
          return;
        }
        database.onversionchange = () => {
          database.close();
          this.database = null;
        };
        resolve(database);
      };
    });
    this.database.catch(() => {
      this.database = null;
    });
    return this.database;
  }

  private async request<T>(
    mode: IDBTransactionMode,
    makeRequest: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = database.transaction("scenes", mode);
      } catch (error) {
        reject(storageError(error));
        return;
      }
      let result: T;
      const request = makeRequest(transaction.objectStore("scenes"));
      request.onsuccess = () => {
        result = request.result;
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(storageError(transaction.error ?? request.error));
      transaction.onabort = () => reject(storageError(transaction.error ?? request.error));
    });
  }

  list(): Promise<StoredScene[]> {
    return this.request("readonly", (store) => store.getAll());
  }
  get(id: string): Promise<StoredScene | undefined> {
    return this.request("readonly", (store) => store.get(id));
  }
  async put(scene: StoredScene, createOnly: boolean): Promise<void> {
    await this.request("readwrite", (store) => (createOnly ? store.add(scene) : store.put(scene)));
  }
  async remove(id: string): Promise<void> {
    await this.request("readwrite", (store) => store.delete(id));
  }
  async close(): Promise<void> {
    if (this.database) (await this.database).close();
    this.database = null;
  }
}

/** In-memory backend for UI previews/tests. Persistence requires IndexedDBLibraryBackend. */
export class MemoryLibraryBackend implements LibraryBackend {
  readonly entries = new Map<string, StoredScene>();
  async list(): Promise<StoredScene[]> {
    return clone([...this.entries.values()]);
  }
  async get(id: string): Promise<StoredScene | undefined> {
    const entry = this.entries.get(id);
    return entry ? clone(entry) : undefined;
  }
  async put(entry: StoredScene, createOnly: boolean): Promise<void> {
    if (createOnly && this.entries.has(entry.id)) throw new LibraryError("conflict", "Identifiant déjà présent.");
    this.entries.set(entry.id, clone(entry));
  }
  async remove(id: string): Promise<void> {
    this.entries.delete(id);
  }
}
