/** The village day starts at 05:00 local time, including across DST changes. */
export function dayKey(date: Date): string {
  const local = new Date(date.getTime());
  if (local.getHours() < 5) local.setDate(local.getDate() - 1);
  return `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}`;
}
export function hash(seed: string): number {
  let value = 2166136261;
  for (let i = 0; i < seed.length; i++) value = Math.imul(value ^ seed.charCodeAt(i), 16777619);
  return value >>> 0;
}
export const localHour = (date: Date): number => date.getHours() + date.getMinutes() / 60;
export function villageHour(
  documentHour: number | undefined,
  realTime: boolean,
  live: boolean,
  date: Date,
): number | undefined {
  return realTime && live ? localHour(date) : documentHour;
}
