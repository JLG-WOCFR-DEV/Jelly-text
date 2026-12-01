import { DEV_MODE_KEY, readDevMode, writeDevMode } from "../src/services/dev-mode.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
};
const broken = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

const store = memory();
assert(!readDevMode(store, ""), "players by default");
assert(readDevMode(store, "?dev=1"), "?dev=1 shows the tools");
assert(
  writeDevMode(store, true) && store.getItem(DEV_MODE_KEY) === "1" && readDevMode(store, ""),
  "the choice is remembered",
);
assert(!readDevMode(store, "?scene=x&dev=0"), "?dev=0 hides them for this visit");
assert(store.getItem(DEV_MODE_KEY) === "1", "?dev=0 never writes");
assert(
  writeDevMode(store, false) && store.getItem(DEV_MODE_KEY) === null && !readDevMode(store, ""),
  "turning off forgets the key",
);
assert(!readDevMode(broken, "") && !readDevMode(null, ""), "blocked or missing storage means player mode");
assert(readDevMode(broken, "?dev=1"), "the URL still works without storage");
assert(!writeDevMode(broken, true) && !writeDevMode(null, true), "a refused write reports failure without throwing");
console.log(`verify-dev-mode: ${assertions} assertions passed`);
