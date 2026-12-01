import type { SaveBackend } from "#save/store.ts";

/** Database and key of the village save. Recipes read the same names (scripts/village-review-kit.mjs). */
export const SAVE_DATABASE = "jelly-save",
  SAVE_STORE = "saves",
  SAVE_KEY = "village";

/** IndexedDB writes resolve on transaction completion, never merely on request success. */
export function indexedDbSaveBackend(factory: IDBFactory | undefined = globalThis.indexedDB): SaveBackend | null {
  if (!factory) return null;
  let database: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> =>
    (database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(SAVE_DATABASE, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(SAVE_STORE)) request.result.createObjectStore(SAVE_STORE);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () =>
        reject(new Error("Fermer les autres onglets Jelly Text pour mettre à jour la sauvegarde."));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          database = null;
        };
        resolve(db);
      };
    }).catch((error) => {
      database = null;
      throw error;
    }));
  const run = async <T>(mode: IDBTransactionMode, make: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(SAVE_STORE, mode),
        request = make(transaction.objectStore(SAVE_STORE));
      let result: T;
      request.onsuccess = () => {
        result = request.result;
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error ?? request.error);
    });
  };
  return {
    async read() {
      const value = await run("readonly", (store) => store.get(SAVE_KEY));
      return typeof value === "string" ? value : null;
    },
    // Readwrite transactions on one store run one after another, across tabs too: the check and the write cannot be split.
    async write(text, expected) {
      const db = await open();
      return new Promise<boolean>((resolve, reject) => {
        const transaction = db.transaction(SAVE_STORE, "readwrite"),
          store = transaction.objectStore(SAVE_STORE);
        let written = false;
        const put = () => {
          store.put(text, SAVE_KEY);
          written = true;
        };
        if (expected === undefined) put();
        else {
          const current = store.get(SAVE_KEY);
          current.onsuccess = () => {
            if ((typeof current.result === "string" ? current.result : null) === expected) put();
          };
        }
        transaction.oncomplete = () => resolve(written);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    },
  };
}
