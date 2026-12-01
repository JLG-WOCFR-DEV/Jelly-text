// Plan 019, phase 3, lot 9: tools wear out. Each use that brings something in counts against the tool held
// (`durability` in `items.json`); at its last use the tool breaks and leaves the pockets, after doing its job.
// The save keeps the wear of the tool in use, one count per kind of tool, how many of each have broken,
// and which tool is in hand (plan 020, C3).
// A tool put on the ground carries its wear on its pickup (`Pickup.wear`) and finds it again when picked up.
import { ITEMS, countItem, takeItem } from "./items.ts";
import type { VillageState } from "./store.ts";

/**
 * `held` is the tool in the player's hand, or null with empty hands (plan 020, C3): what a press of the action key
 * does depends on it. Version 1 had no hand: every tool of the pockets acted at once.
 */
export type ToolsState = {
  version: 2;
  wear: Record<string, number>;
  broken: Record<string, number>;
  held: string | null;
};
/** Every tool that wears, with the uses it gives. */
export const TOOLS: readonly { id: string; durability: number }[] = ITEMS.flatMap((i) =>
  i.durability === undefined ? [] : [{ id: i.id, durability: i.durability }],
);
export const durability = (tool: string): number => TOOLS.find((t) => t.id === tool)?.durability ?? 0;
export const initialTools = (): ToolsState => ({ version: 2, wear: {}, broken: {}, held: null });
export function validateTools(raw: unknown): ToolsState {
  if (raw === undefined) return initialTools();
  const t = raw as ToolsState,
    counts = (o: unknown, max: (id: string) => number) =>
      !!o &&
      typeof o === "object" &&
      !Array.isArray(o) &&
      Object.entries(o).every(
        ([id, n]) => durability(id) > 0 && Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= max(id),
      );
  // A tool in use has at least one use left: at its last one it breaks and its count starts again.
  if (
    !t ||
    typeof t !== "object" ||
    (t.version !== 2 && (t as { version: unknown }).version !== 1) ||
    !counts(t.wear, (id) => durability(id) - 1) ||
    !counts(t.broken, () => 999999)
  )
    throw Error("Usure des outils invalide.");
  // A save from before the hand opens with empty hands: the first deed that needs a tool offers to take it.
  const held = (t as { version: unknown }).version === 1 ? null : t.held;
  if (held !== null && !(typeof held === "string" && durability(held) > 0)) throw Error("Outil en main invalide.");
  return structuredClone({ version: 2, wear: t.wear, broken: t.broken, held });
}
/**
 * Wear belongs to the tool in use. When the last tool of a kind has left the pockets without breaking (put down,
 * offered), its wear leaves with it: a tool made or bought afterwards is new. The village's validation applies this
 * after every change, whatever took the tool away.
 */
export function settleTools(tools: ToolsState, pockets: readonly { item: string }[]): ToolsState {
  for (const tool of Object.keys(tools.wear)) if (!pockets.some((p) => p.item === tool)) delete tools.wear[tool];
  // The hand lets go of a tool that has left the pockets: broken, put down, offered or sold.
  if (tools.held !== null && !pockets.some((p) => p.item === tools.held)) tools.held = null;
  return tools;
}
/** Uses left in the tool in use, or 0 when none is in the pockets. */
export const toolLeft = (s: Pick<VillageState, "pockets" | "tools">, tool: string): number =>
  countItem(s, tool) ? durability(tool) - (s.tools.wear[tool] ?? 0) : 0;
/**
 * Counts one use of a tool of the pockets. Returns true when that use broke it: the tool leaves the pockets and
 * the next one of its kind, if any, starts new. A tool that is not in the pockets, or does not wear, counts nothing.
 */
export function useTool(s: VillageState, tool: string): boolean {
  const max = durability(tool);
  if (!max || !countItem(s, tool)) return false;
  const wear = (s.tools.wear[tool] ?? 0) + 1;
  if (wear < max) {
    s.tools.wear[tool] = wear;
    return false;
  }
  s.pockets = takeItem(s.pockets, tool)!;
  delete s.tools.wear[tool];
  s.tools.broken[tool] = (s.tools.broken[tool] ?? 0) + 1;
  return true;
}

/** The tool in hand, or null: empty hands, or a tool that is no longer in the pockets. */
export const heldTool = (s: Pick<VillageState, "pockets" | "tools">): string | null =>
  s.tools.held !== null && countItem(s, s.tools.held) ? s.tools.held : null;
/** Takes a tool of the pockets in hand, or puts the hand's tool away with `null`. False for anything else. */
export function holdTool(s: VillageState, tool: string | null): boolean {
  if (tool !== null && (!durability(tool) || !countItem(s, tool))) return false;
  s.tools.held = tool;
  return true;
}
/** The tools of the pockets, in the order of the catalogue: what a tool wheel offers. */
export const ownedTools = (s: Pick<VillageState, "pockets">): string[] =>
  TOOLS.filter((t) => countItem(s, t.id)).map((t) => t.id);
/**
 * Which deed a press of the action key does. `deeds` come in order of preference, each needing one tool or none,
 * found only when asked (`find` returns null when nothing of the kind is in reach):
 * 1. what the tool in hand does here;
 * 2. what bare hands do (shake a tree);
 * 3. taking in hand the tool that something here calls for, when it is in the pockets.
 * So nobody fishes with the net in hand; standing over a fish with it, the key offers the rod first.
 */
export function chooseDeed<T>(
  s: Pick<VillageState, "pockets" | "tools">,
  deeds: readonly { tool: string | null; find: () => T | null }[],
): { deed: T; take: string | null } | null {
  const held = heldTool(s),
    found = new Map<number, T | null>(),
    at = (n: number): T | null => {
      if (!found.has(n)) found.set(n, deeds[n]!.find());
      return found.get(n)!;
    };
  const first = (wanted: (tool: string | null) => boolean): { deed: T; tool: string | null } | null => {
    for (let n = 0; n < deeds.length; n++) {
      const tool = deeds[n]!.tool;
      if (!wanted(tool)) continue;
      const deed = at(n);
      if (deed) return { deed, tool };
    }
    return null;
  };
  const mine = held === null ? null : (first((tool) => tool === held) ?? null);
  if (mine) return { deed: mine.deed, take: null };
  const bare = first((tool) => tool === null);
  if (bare) return { deed: bare.deed, take: null };
  const other = first((tool) => tool !== null && tool !== held && countItem(s, tool) > 0);
  return other ? { deed: other.deed, take: other.tool } : null;
}
