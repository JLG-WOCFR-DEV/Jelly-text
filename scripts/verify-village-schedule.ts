import { outsideResidents, residentBudget } from "#sim/schedule.ts";
let assertions = 0;
for (let day = 1; day <= 31; day++)
  for (let hour = 0; hour < 24; hour++)
    for (const eco of [false, true]) {
      const seed = `2026-10-${String(day).padStart(2, "0")}`,
        a = outsideResidents(seed, hour, eco);
      if (
        a.length > residentBudget(eco) ||
        JSON.stringify(a) !== JSON.stringify(outsideResidents(seed, hour, eco)) ||
        (hour === 2 && a.length)
      )
        throw Error("Invalid schedule");
      assertions++;
    }
console.log(`verify-village-schedule: ${assertions} assertions passed`);
