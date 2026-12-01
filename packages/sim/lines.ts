import { DIALOGUE } from "#content/index.ts";
import { hash } from "./clock.ts";
import { VILLAGERS, type VillagerId } from "./residents.ts";
import { countItem, takeItem, type ItemId } from "./items.ts";
import { grantReward } from "./rewards.ts";
import type { VillageState } from "./store.ts";
import { eventLabel } from "./events.ts";
import { DECOR_IDS } from "./catalogue.ts";
import { itemName } from "./items.ts";
export const LINES = Object.fromEntries(
  VILLAGERS.map((v) => [v.id, v.lines.flatMap((line) => DIALOGUE.endings.map((end) => line + end))]),
) as Record<VillagerId, string[]>;
export type LineContext = { hour: number; recent?: string; event?: string; chimera?: boolean; wet?: boolean };
export function nextLine(s: VillageState, id: VillagerId, context: LineContext): string {
  const key = `lines:${id}`,
    n = s.daily[key] ?? 0,
    pool = LINES[id],
    line = pool[(n + hash(s.day + id)) % pool.length]!;
  s.daily[key] = n + 1;
  const prefix = context.wet
    ? "Tu as pris un bain de sirop ! "
    : context.chimera
      ? "Tu as ramené un ami sur ton épaule ! "
      : context.event
        ? `${context.event}. `
        : context.recent
          ? `Tu as trouvé ${context.recent} ? `
          : s.friendship[id] >= 3
            ? "Quel plaisir de te revoir ! "
            : s.requests[id] === 1
              ? "Ma petite demande tient toujours. "
              : context.hour < 12
                ? "Bonjour ! "
                : context.hour >= 21
                  ? "Tu profites de la nuit ? "
                  : context.hour >= 18
                    ? "Bonsoir ! "
                    : "";
  return prefix + line;
}
export function talk(s: VillageState, id: VillagerId): void {
  if (s.daily[`talk:${id}`]) return;
  s.daily[`talk:${id}`] = 1;
  befriend(s, id, 1);
}
function befriend(s: VillageState, id: VillagerId, amount: number): void {
  const before = s.friendship[id];
  s.friendship[id] = Math.min(5, before + amount);
  if (before < 3 && s.friendship[id] >= 3 && !s.recipes.includes("flower")) s.recipes.push("flower");
  if (before < 5 && s.friendship[id] === 5) grantReward(s, "photo");
}
export type DailyRequest = { resident: VillagerId; item: ItemId; quantity: number; reward: number };
export function dailyRequests(day: string): DailyRequest[] {
  const requests: DailyRequest[] = [{ resident: "reglisse", item: "berlingot", quantity: 3, reward: 60 }];
  if (hash(day) % 2) requests.push({ resident: "guimauve", item: "sugar", quantity: 3, reward: 45 });
  return requests;
}
export function acceptRequest(s: VillageState, id: VillagerId): boolean {
  if (!dailyRequests(s.day).some((r) => r.resident === id) || s.requests[id]) return false;
  s.requests[id] = 1;
  return true;
}
export function offer(s: VillageState, id: VillagerId, item: string): { ok: boolean; request: boolean } {
  const request = dailyRequests(s.day).find((r) => r.resident === id && r.item === item && s.requests[id] === 1);
  const quantity = request?.quantity ?? 1;
  if (countItem(s, item) < quantity) return { ok: false, request: !!request };
  s.pockets = takeItem(s.pockets, item, quantity)!;
  if (request) {
    s.requests[id] = 2;
    s.nuggets += request.reward;
    if (!s.recipes.includes("lamp")) s.recipes.push("lamp");
  }
  befriend(s, id, request ? 2 : VILLAGERS.find((v) => v.id === id)!.likes === item ? 2 : 1);
  return { ok: true, request: !!request };
}
export function dailyMail(s: VillageState): void {
  if (s.mail.some((m) => m.day === s.day)) return;
  const recipe = hash(s.day) % 5 === 0 ? DECOR_IDS[hash(`${s.day}:mail-recipe`) % 15] : undefined;
  if (recipe && !s.recipes.includes(recipe)) s.recipes.push(recipe);
  s.mail.push({
    day: s.day,
    text: `Une nouvelle journée commence ! ${hash(s.day) % 2 ? "Guimauve t’attend pour une promenade." : "Réglisse cherche des berlingots près de la rivière."} ${eventLabel(s.day)}${recipe ? `\nVoici la recette : ${itemName(recipe)}.` : ""}`,
    read: false,
  });
  s.mail = s.mail.slice(-60);
}
