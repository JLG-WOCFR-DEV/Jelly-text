import { createButton, el } from "./controls.ts";
import { itemPortrait } from "./item-icons.ts";
import { itemName } from "#sim/items.ts";
import { heldTool, ownedTools, toolLeft, durability } from "#sim/tools.ts";
import type { VillageState } from "#sim/store.ts";

const positions: Record<string, readonly [number, number]> = {
  empty: [1, 1],
  rod: [1, 0],
  net: [2, 1],
  shovel: [1, 2],
  "watering-can": [0, 1],
};
/** Travel toward the nearest occupied place in the requested direction, via the empty hand at the centre. */
export function wheelNext(current: string, key: string, owned: readonly string[]): string | null {
  const ids = ["empty", ...owned];
  if (key === "Home") return "empty";
  if (key === "End") return ids.at(-1)!;
  const direction: Record<string, readonly [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    },
    d = direction[key];
  if (!d) return null;
  const from = positions[current] ?? positions.empty!;
  const candidates = ids
    .filter((id) => id !== current)
    .map((id) => {
      const p = positions[id]!,
        x = p[0] - from[0],
        y = p[1] - from[1];
      return { id, ahead: x * d[0] + y * d[1], score: Math.abs(x * d[1] - y * d[0]) * 4 + Math.hypot(x, y) };
    })
    .filter((p) => p.ahead > 0)
    .sort((a, b) => a.score - b.score);
  return candidates[0]?.id ?? current;
}

export function toolWheel(s: Readonly<VillageState>, focused: string, choose: (tool: string | null) => void) {
  const element = el("div", "tool-wheel");
  element.dataset.testid = "tool-wheel";
  element.setAttribute("role", "toolbar");
  element.setAttribute("aria-label", "Choisir l’outil en main");
  const held = heldTool(s),
    owned = ownedTools(s),
    ids = ["empty", ...owned];
  for (const id of ids) {
    const tool = id === "empty" ? null : id,
      button = createButton("", () => choose(tool)),
      p = positions[id]!;
    button.className = "tool-wheel-choice";
    button.dataset.testid = `wheel-tool-${id}`;
    button.dataset.wheelTool = id;
    button.tabIndex = id === focused ? 0 : -1;
    button.style.gridColumn = String(p[0] + 1);
    button.style.gridRow = String(p[1] + 1);
    button.setAttribute("aria-pressed", String(tool === held));
    const name = tool ? itemName(tool) : "Mains vides",
      image = tool ? itemPortrait(tool) : null;
    if (image) button.append(image);
    button.append(el("span", "tool-wheel-name", name));
    const left = tool ? toolLeft(s, tool) : 0,
      max = tool ? durability(tool) : 0;
    if (tool) button.append(el("span", "tool-wheel-wear", `${left} / ${max}`));
    button.setAttribute(
      "aria-label",
      name +
        (tool ? `, ${left} ${left === 1 ? "utilisation restante" : "utilisations restantes"} sur ${max}` : "") +
        (tool !== null && tool === held ? ", en main" : ""),
    );
    element.append(button);
  }
  return element;
}

/** Shoulder-button edge; direction and A/B remain the shared menu/runtime paths. */
export function wheelGamepad() {
  let was = false;
  return () => {
    const pads = [...(navigator.getGamepads?.() ?? [])],
      pad = pads.find((p) => p?.connected && p.mapping === "standard") ?? pads.find((p) => p?.connected);
    const down = !!pad?.buttons[4]?.pressed,
      edge = down && !was;
    was = down;
    return edge;
  };
}
