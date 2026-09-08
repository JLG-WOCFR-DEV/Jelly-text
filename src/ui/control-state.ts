export const UNAVAILABLE_HELP = "Indisponible dans cet état ou ce moteur.";
const previousHelp = new WeakMap<object, string>();

/** Only remove help that this function supplied; preserve authored/dynamic help. */
export function updateControlAvailability(control: { disabled: boolean; title: string }, enabled: boolean): void {
  control.disabled = !enabled;
  if (enabled) {
    if (previousHelp.has(control)) {
      if (control.title === UNAVAILABLE_HELP) control.title = previousHelp.get(control)!;
      previousHelp.delete(control);
    }
  } else if (!control.title) {
    previousHelp.set(control, control.title);
    control.title = UNAVAILABLE_HELP;
  }
}
