/** Shared HTML controls for the chrome. No framework, no store, no renderer. */

/** Spatial navigation for a finite two-column launcher, without wrapping into another row. */
export function menuNext(index:number,key:string,length:number,columns=2):number|null {
  if(length<1||columns<1)return null;
  const last=Math.max(0,length-1),current=Math.max(0,Math.min(last,index));
  if(key==="Home")return 0;if(key==="End")return last;
  if(key==="ArrowLeft")return Math.max(current-current%columns,current-1);
  if(key==="ArrowRight")return Math.min(last,current-current%columns+columns-1,current+1);
  if(key==="ArrowUp")return current>=columns?current-columns:current;
  if(key==="ArrowDown")return current+columns<=last?current+columns:current;
  return null;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function labeled(text: string, control: HTMLElement, hint?: string): HTMLLabelElement {
  const label = el("label", "control-field");
  label.append(el("span", "control-label", text), control);
  if (hint) label.append(el("small", "control-hint", hint));
  return label;
}

export function select(items: readonly { value: string; label: string }[]): HTMLSelectElement {
  const control = el("select");
  for (const item of items) {
    const option = el("option", undefined, item.label);
    option.value = item.value;
    control.append(option);
  }
  return control;
}

export function section(title: string, description?: string): HTMLElement {
  const node = el("section", "control-section");
  node.append(el("h3", undefined, title));
  if (description) node.append(el("p", "control-hint", description));
  return node;
}

export function createButton(
  text: string,
  action: () => void | Promise<unknown>,
  onError?: (error: unknown) => void,
): HTMLButtonElement {
  const node = el("button", "chrome-button", text);
  node.type = "button";
  node.addEventListener("click", () => {
    void Promise.resolve()
      .then(action)
      .catch((error) => {
        onError?.(error);
      });
  });
  return node;
}

export function setControlName(control: HTMLElement, name: string): void {
  control.setAttribute("aria-label", name);
  control.title = name;
  const spoken = control.querySelector(".visually-hidden");
  if (spoken) spoken.textContent = name;
}

export function createIconButton(
  name: string,
  icon: string,
  action: () => void | Promise<unknown>,
  onError?: (error: unknown) => void,
): HTMLButtonElement {
  const node = createButton("", action, onError);
  node.classList.add("chrome-icon-button");
  node.dataset.icon = icon;
  node.append(el("span", "visually-hidden", name));
  setControlName(node, name);
  return node;
}

/** Keep scene gestures from seeing chrome pointer activity. */
export function stopSceneGesture(event: Event): void {
  event.stopPropagation();
}

export function bindSceneIsolation(surface: HTMLElement): () => void {
  const types = ["pointerdown", "pointerup", "pointercancel", "wheel"] as const;
  for (const type of types) surface.addEventListener(type, stopSceneGesture);
  return () => {
    for (const type of types) surface.removeEventListener(type, stopSceneGesture);
  };
}

// Input rules shared by illustrated menus. Loading them never reads the DOM or loads portraits.
export const POCKET_COLUMNS=5,POCKET_CAPACITY=20;
export function pocketNext(index:number,key:string):number|null {
  if(key==="Home")return 0;if(key==="End")return POCKET_CAPACITY-1;
  if(key==="ArrowLeft")return index%POCKET_COLUMNS?index-1:index;
  if(key==="ArrowRight")return index%POCKET_COLUMNS<POCKET_COLUMNS-1?index+1:index;
  if(key==="ArrowUp")return index>=POCKET_COLUMNS?index-POCKET_COLUMNS:index;
  if(key==="ArrowDown")return index<POCKET_CAPACITY-POCKET_COLUMNS?index+POCKET_COLUMNS:index;
  return null;
}

type MenuPad=Pick<Gamepad,"connected"|"mapping"|"axes"|"buttons">;
/** Menu directions only; A/B/X keep the runtime's E/Escape/I path. The snapshot and clock can be tested on CPU. */
export function panelGamepad(read:()=>readonly (MenuPad|null)[]=()=>navigator.getGamepads?.()??[],clock:()=>number=()=>performance.now()){
  let active=false,neutral=false,last="",repeatAt=0;
  return (open:boolean):string|null=>{
    if(!open){active=false;last="";return null;}
    if(!active){active=true;neutral=false;last="";}
    const pads=read(),pad=pads.find(p=>p?.connected&&p.mapping==="standard")??pads.find(p=>p?.connected);
    const x=pad?.axes[0]??0,y=pad?.axes[1]??0,pressed=(n:number)=>!!pad?.buttons[n]?.pressed;
    const key=pressed(12)?"ArrowUp":pressed(13)?"ArrowDown":pressed(14)?"ArrowLeft":pressed(15)?"ArrowRight":Math.max(Math.abs(x),Math.abs(y))<.55?"":Math.abs(x)>Math.abs(y)?x>0?"ArrowRight":"ArrowLeft":y>0?"ArrowDown":"ArrowUp";
    if(!key){neutral=true;last="";return null;}
    if(!neutral)return null;const now=clock();
    if(key!==last){last=key;repeatAt=now+350;return key;}
    if(now>=repeatAt){repeatAt=now+160;return key;}
    return null;
  };
}

/** Existing tools keep the four arms of the cross; additions fill its corners, then extra rows. */
export function wheelPositions(catalogue:readonly string[]):Record<string,readonly [number,number]>{
  const slots:readonly (readonly [number,number])[]=[[1,0],[2,1],[1,2],[0,1],[0,0],[2,0],[2,2],[0,2]],positions:Record<string,readonly [number,number]>={empty:[1,1]};
  [...new Set(catalogue)].filter(id=>id!=="empty").forEach((id,i)=>{positions[id]=slots[i]??[(i-slots.length)%3,3+Math.floor((i-slots.length)/3)];});
  return positions;
}

/** Travel toward an occupied place; absent tools leave their catalogue positions empty. */
export function wheelNext(current:string,key:string,owned:readonly string[],catalogue:readonly string[]=owned):string|null{
  const ids=["empty",...new Set(owned.filter(id=>id!=="empty"))];if(key==="Home")return "empty";if(key==="End")return ids.at(-1)!;
  const direction:Record<string,readonly [number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},d=direction[key];if(!d)return null;
  const positions=wheelPositions([...catalogue,...owned]),from=positions[current]??positions.empty!;
  const candidates=ids.filter(id=>id!==current).map(id=>{const p=positions[id]!,x=p[0]-from[0],y=p[1]-from[1];return {id,ahead:x*d[0]+y*d[1],score:Math.abs(x*d[1]-y*d[0])*4+Math.hypot(x,y)};}).filter(p=>p.ahead>0).sort((a,b)=>a.score-b.score);
  return candidates[0]?.id??current;
}
