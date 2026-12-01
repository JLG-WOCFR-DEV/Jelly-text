import { VILLAGERS, type VillagerId } from "./residents.ts";
import { hash } from "./clock.ts";
import { dayEvents } from "./events.ts";
/** How many residents walk outside at once; the controlled one counts too. Eco keeps fewer gels alive. */
export const residentBudget = (eco = false): number => (eco ? 4 : 10);
export function outsideResidents(day: string, hour: number, eco = false): VillagerId[] {
  const festival = hour >= 20 && hour < 24 && dayEvents(day).festival;
  const awake = VILLAGERS.filter(
    (v) =>
      festival ||
      (hour >= (v.id === "caramel" ? 9 : 7) &&
        hour < (v.id === "praline" ? 22 : 20) &&
        !(v.id === "caramel" && hour >= 13 && hour < 15)),
  );
  return awake
    .sort((a, b) => hash(`${day}:${Math.floor(hour / 3)}:${a.id}`) - hash(`${day}:${Math.floor(hour / 3)}:${b.id}`))
    .slice(0, residentBudget(eco))
    .map((v) => v.id);
}
