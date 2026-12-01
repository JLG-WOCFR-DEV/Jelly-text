/** Engine, laboratory and measurement tools are for development. Players never see them unless asked. */
export const DEV_MODE_KEY = "jelly-dev-v1";
type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

/** `?dev=1` turns the tools on, `?dev=0` hides them for this visit; otherwise this browser's choice. */
export function readDevMode(storage: Storage | null | undefined, search: string): boolean {
  const flag = new URLSearchParams(search).get("dev");
  if (flag === "1") return true;
  if (flag === "0") return false;
  try {
    return storage?.getItem(DEV_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

/** False when the storage refuses the write (private window, blocked site data). */
export function writeDevMode(storage: Storage | null | undefined, on: boolean): boolean {
  try {
    if (!storage) return false;
    if (on) storage.setItem(DEV_MODE_KEY, "1");
    else storage.removeItem(DEV_MODE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function browserDevStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
