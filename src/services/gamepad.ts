// Plan 019, phase 2: a standard gamepad plays like the keyboard and the touch stick.
// Left stick walks, A acts, B runs (or closes what is open), X opens the pockets, Y jumps.

export type PadSnapshot = { readonly axes: readonly number[]; readonly buttons: readonly boolean[] };
export type PadIntent = {
  /** Stick to apply, or null to leave the stick to touch and keyboard; `{0, 0}` releases a stick the pad held. */
  stick: { x: number; y: number } | null;
  run: boolean;
  jump: boolean;
  /** Keys to press once, as the keyboard would: "e" acts, "i" opens the pockets, "Escape" closes. */
  keys: string[];
};
/** Standard mapping (https://w3c.github.io/gamepad/#remapping). */
export const PAD = { a: 0, b: 1, x: 2, y: 3 } as const;
const DEAD_ZONE = .18;

/** What a pad asks for this frame, from the previous buttons (edges) and whether a panel is open. */
export function padIntent(pad: PadSnapshot, previous: readonly boolean[], held: boolean, panelOpen: boolean): PadIntent & { held: boolean } {
  const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0, tilted = Math.hypot(x, y) >= DEAD_ZONE;
  const pressed = (b: number) => !!pad.buttons[b] && !previous[b];
  const keys: string[] = [];
  if (pressed(PAD.a)) keys.push("e");
  if (pressed(PAD.x)) keys.push("i");
  if (panelOpen && pressed(PAD.b)) keys.push("Escape");
  return {
    stick: tilted && !panelOpen ? { x, y } : held ? { x: 0, y: 0 } : null,
    held: tilted && !panelOpen,
    run: !panelOpen && !!pad.buttons[PAD.b],
    jump: !panelOpen && pressed(PAD.y),
    keys,
  };
}

/** Reads the first connected standard pad once per frame. */
export class GamepadInput {
  private previous: boolean[] = [];
  private held = false;
  private running = false;
  poll(ports: { stick(x: number, y: number): void; control(action: "run" | "jump", pressed: boolean): void; key(key: string): void; panelOpen(): boolean }): void {
    const pads = globalThis.navigator?.getGamepads?.() ?? [];
    const pad = [...pads].find(p => p?.connected && p.mapping === "standard") ?? [...pads].find(p => p?.connected);
    if (!pad) { if (this.held) ports.stick(0, 0); if (this.running) ports.control("run", false); this.held = this.running = false; this.previous = []; return; }
    const snapshot = { axes: [...pad.axes], buttons: pad.buttons.map(b => b.pressed) };
    const modal=document.querySelector<HTMLDialogElement>("dialog.biscuit-controls[open],dialog.village-photo[open]");
    if(modal){
      const pushed=(i:number)=>snapshot.buttons[i]&&!this.previous[i];
      const controls=[...modal.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),textarea:not([hidden])")];
      const focus=controls.indexOf(document.activeElement as HTMLElement);
      if(pushed(12)||pushed(13)||pushed(14)||pushed(15)){
        const sign=pushed(12)||pushed(14)?-1:1;
        const slider=controls[focus];
        if(slider instanceof HTMLInputElement&&slider.type==="range"&&(pushed(14)||pushed(15))){
          if(sign>0)slider.stepUp(5);else slider.stepDown(5);slider.dispatchEvent(new Event("input"));
        }else if(controls.length)controls[(focus+sign+controls.length)%controls.length]?.focus();
      }
      if(pushed(0)&&controls[focus] instanceof HTMLButtonElement)controls[focus]?.click();
      if(pushed(1)){
        const cancel=new Event("cancel",{cancelable:true});
        if(modal.dispatchEvent(cancel))modal.close();
      }
      if(this.held)ports.stick(0,0);if(this.running)ports.control("run",false);
      this.held=false;this.running=false;this.previous=snapshot.buttons;return;
    }
    const intent = padIntent(snapshot, this.previous, this.held, ports.panelOpen());
    this.previous = snapshot.buttons; this.held = intent.held;
    if (intent.stick) ports.stick(intent.stick.x, intent.stick.y);
    if (intent.run !== this.running) { ports.control("run", intent.run); this.running = intent.run; }
    if (intent.jump) { ports.control("jump", true); ports.control("jump", false); }
    for (const key of intent.keys) ports.key(key);
  }
}
