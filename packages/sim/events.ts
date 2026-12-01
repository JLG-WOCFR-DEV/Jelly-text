import { hash } from "./clock.ts";
export function dayEvents(day: string) {
  const date = new Date(`${day}T12:00:00`),
    ordinal = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return {
    market: date.getDay() === 0,
    festival: hash(`${day}:festival`) % 7 === 0,
    contest: date.getDay() === 6 && Math.floor(ordinal / 7) % 2 === 0,
    rain: hash(`${day}:weather`) % 10 === 0,
  };
}
export function eventLabel(day: string): string {
  const e = dayEvents(day);
  return [
    e.market ? "Marché du dimanche" : "",
    e.festival ? "Fête des lucioles ce soir" : "",
    e.contest ? "Concours de pêche avec Praline" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
export const rainEnabled = (day: string, eco: boolean, reduced: boolean): boolean =>
  dayEvents(day).rain && !eco && !reduced;
