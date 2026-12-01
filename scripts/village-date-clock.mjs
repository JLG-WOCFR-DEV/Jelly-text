/** Simulate the wall date without replacing performance, timers or requestAnimationFrame. */
export async function installVillageDate(page, date) {
  await page.addInitScript((time) => {
    const NativeDate = Date;
    window.villageWallTime = time;
    const now = () => window.villageWallTime;
    window.Date = new Proxy(NativeDate, {
      construct(target, args, newTarget) {
        return Reflect.construct(target, args.length ? args : [window.villageWallTime], newTarget);
      },
      apply() {
        return new NativeDate(window.villageWallTime).toString();
      },
      get(target, key, receiver) {
        return key === "now" ? now : Reflect.get(target, key, receiver);
      },
    });
  }, date.valueOf());
}
export async function setVillageDate(page, date) {
  await page.evaluate((time) => {
    window.villageWallTime = time;
  }, date.valueOf());
}
