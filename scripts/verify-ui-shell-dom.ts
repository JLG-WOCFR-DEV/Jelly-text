/** Minimal DOM for Node UI tests. Not a browser substitute. */

type Listener = (event: MiniEvent) => void;

export class MiniEvent {
  readonly type: string;
  readonly bubbles: boolean;
  target: MiniNode | null = null;
  currentTarget: MiniNode | null = null;
  defaultPrevented = false;
  propagationStopped = false;
  key?: string;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  isComposing: boolean;
  constructor(type: string, init: { bubbles?: boolean; key?: string; button?: number; metaKey?: boolean; ctrlKey?: boolean; isComposing?: boolean } = {}) {
    this.type = type;
    this.bubbles = init.bubbles ?? false;
    this.key = init.key;
    this.button = init.button ?? 0;
    this.metaKey = init.metaKey ?? false;
    this.ctrlKey = init.ctrlKey ?? false;
    this.isComposing = init.isComposing ?? false;
  }
  stopPropagation(): void { this.propagationStopped = true; }
  preventDefault(): void { this.defaultPrevented = true; }
}

class MiniStyle {
  pointerEvents = "";
  private readonly props = new Map<string, string>();
  setProperty(name: string, value: string): void { this.props.set(name, value); }
  removeProperty(name: string): string { const previous = this.props.get(name) ?? ""; this.props.delete(name); return previous; }
  getPropertyValue(name: string): string { return this.props.get(name) ?? ""; }
}

class MiniClassList {
  private readonly node: MiniNode;
  constructor(node: MiniNode) { this.node = node; }
  contains(token: string): boolean { return this.node.className.split(/\s+/).includes(token); }
  add(token: string): void {
    if (this.contains(token)) return;
    this.node.className = [this.node.className, token].filter(Boolean).join(" ");
  }
  toggle(token: string, force?: boolean): boolean {
    const has = this.contains(token);
    const next = force ?? !has;
    if (next && !has) this.add(token);
    if (!next && has) this.node.className = this.node.className.split(/\s+/).filter((item) => item && item !== token).join(" ");
    return next;
  }
}

export class MiniNode {
  readonly tagName: string;
  readonly nodeName: string;
  readonly childNodes: MiniNode[] = [];
  parentNode: MiniNode | null = null;
  id = "";
  className = "";
  textContent = "";
  tabIndex = 0;
  disabled = false;
  type = "";
  value = "";
  name = "";
  isContentEditable = false;
  readonly style = new MiniStyle();
  readonly dataset: Record<string, string>;
  readonly attributes = new Map<string, string>();
  readonly classList = new MiniClassList(this);
  ownerDocument!: MiniDocument;
  private _hidden = false;
  private _inert = false;
  private readonly listeners = new Map<string, Set<Listener>>();

  constructor(tag: string, owner: MiniDocument) {
    this.tagName = tag.toUpperCase();
    this.nodeName = this.tagName;
    this.ownerDocument = owner;
    if (tag === "button") this.type = "submit";
    if (tag === "input") this.type = "text";
    const data: Record<string, string> = {};
    this.dataset = new Proxy(data, {
      set: (target, key, value) => {
        const name = String(key);
        target[name] = String(value);
        const attr = `data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
        this.attributes.set(attr, String(value));
        return true;
      },
      deleteProperty: (target, key) => {
        const name = String(key);
        delete target[name];
        const attr = `data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
        this.attributes.delete(attr);
        return true;
      },
    });
  }

  get hidden(): boolean { return this._hidden; }
  set hidden(value: boolean) {
    this._hidden = !!value;
    if (this._hidden) this.attributes.set("hidden", "");
    else this.attributes.delete("hidden");
  }
  get inert(): boolean { return this._inert; }
  set inert(value: boolean) {
    this._inert = !!value;
    if (this._inert) this.attributes.set("inert", "");
    else this.attributes.delete("inert");
  }
  get parentElement(): MiniNode | null { return this.parentNode; }
  get children(): MiniNode[] { return this.childNodes; }
  get isConnected(): boolean {
    let node: MiniNode | null = this;
    while (node) {
      if (node === this.ownerDocument.documentElement || node === this.ownerDocument.body) return true;
      node = node.parentNode;
    }
    return false;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    if (name === "id") this.id = value;
    if (name === "class") this.className = value;
    if (name.startsWith("data-")) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
      this.dataset[key] = value;
    }
    if (name === "hidden") this._hidden = true;
    if (name === "inert") this._inert = true;
  }
  getAttribute(name: string): string | null {
    if (name === "id") return this.id || null;
    if (name === "class") return this.className || null;
    if (!this.attributes.has(name)) return null;
    return this.attributes.get(name) ?? "";
  }
  hasAttribute(name: string): boolean { return this.getAttribute(name) !== null || (name === "hidden" && this._hidden) || (name === "inert" && this._inert); }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
    if (name === "hidden") this._hidden = false;
    if (name === "inert") this._inert = false;
    if (name.startsWith("data-")) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
      delete this.dataset[key];
    }
  }

  append(...nodes: MiniNode[]): void {
    for (const node of nodes) {
      node.parentNode?.removeChild(node);
      node.parentNode = this;
      this.childNodes.push(node);
    }
  }
  appendChild(node: MiniNode): MiniNode { this.append(node); return node; }
  removeChild(node: MiniNode): MiniNode {
    const index = this.childNodes.indexOf(node);
    if (index >= 0) this.childNodes.splice(index, 1);
    if (node.parentNode === this) node.parentNode = null;
    return node;
  }
  replaceChildren(...nodes: MiniNode[]): void {
    for (const child of [...this.childNodes]) this.removeChild(child);
    this.append(...nodes);
  }
  remove(): void { this.parentNode?.removeChild(this); }
  contains(node: MiniNode | null): boolean {
    if (!node) return false;
    let current: MiniNode | null = node;
    while (current) {
      if (current === this) return true;
      current = current.parentNode;
    }
    return false;
  }
  closest(selector: string): MiniNode | null {
    let node: MiniNode | null = this;
    while (node) {
      if (node.matches(selector)) return node;
      node = node.parentNode;
    }
    return null;
  }
  matches(selector: string): boolean { return matchesSelector(this, selector); }
  querySelector(selector: string): MiniNode | null { return this.querySelectorAll(selector)[0] ?? null; }
  querySelectorAll(selector: string): MiniNode[] {
    const found: MiniNode[] = [];
    const parts = selector.split(",").map((item) => item.trim()).filter(Boolean);
    const visit = (node: MiniNode): void => {
      for (const child of node.childNodes) {
        if (parts.some((part) => child.matches(part))) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }

  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: Listener): void { this.listeners.get(type)?.delete(listener); }
  dispatchEvent(event: MiniEvent): boolean {
    event.target ??= this;
    let node: MiniNode | null = this;
    while (node) {
      event.currentTarget = node;
      for (const listener of [...(node.listeners.get(event.type) ?? [])]) listener(event);
      if (event.propagationStopped || !event.bubbles) break;
      node = node.parentNode;
    }
    return !event.defaultPrevented;
  }
  focus(): void { this.ownerDocument.activeElement = this; }
  blur(): void { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = this.ownerDocument.body; }
  click(): void { this.dispatchEvent(new MiniEvent("click", { bubbles: true })); }
  getBoundingClientRect(): { x: number; y: number; left: number; top: number; width: number; height: number; right: number; bottom: number } {
    let node: MiniNode | null = this;
    while (node) {
      if (node.hidden) return emptyRect();
      node = node.parentNode;
    }
    if (this.classList.contains("shell-dock")) return rect(0, 664, 1280, 56);
    if (this.classList.contains("shell-panel")) return rect(846, 254, 410, 400);
    if (this.classList.contains("shell-status")) return rect(0, 640, 1280, 24);
    return rect(0, 0, 40, 40);
  }
}

function emptyRect() { return rect(0, 0, 0, 0); }
function rect(left: number, top: number, width: number, height: number) {
  return { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height };
}

function matchesSelector(node: MiniNode, selector: string): boolean {
  const trimmed = selector.trim();
  if (trimmed.includes(" ")) {
    const parts = trimmed.split(/\s+/);
    const last = parts.at(-1)!;
    if (!matchesSelector(node, last)) return false;
    let ancestor = node.parentNode;
    for (let index = parts.length - 2; index >= 0; index--) {
      while (ancestor && !matchesSelector(ancestor, parts[index]!)) ancestor = ancestor.parentNode;
      if (!ancestor) return false;
      ancestor = ancestor.parentNode;
    }
    return true;
  }
  let rest = trimmed;
  const attr = rest.match(/^([a-z][\w-]*)?(?:\.([\w-]+))?(?:#([\w-]+))?(?:\[([^\]]+)\])?$/i);
  if (!attr) return false;
  const [, tag, className, id, attribute] = attr;
  if (tag && node.tagName !== tag.toUpperCase()) return false;
  if (className && !node.classList.contains(className)) return false;
  if (id && node.id !== id) return false;
  if (attribute) {
    const match = attribute.match(/^([^\s=]+)(?:="([^"]*)")?$/);
    if (!match) return false;
    const name = match[1]!;
    if (match[2] === undefined) {
      if (!node.hasAttribute(name) && !(name === "hidden" && node.hidden) && !(name === "inert" && node.inert)) return false;
    } else if (node.getAttribute(name) !== match[2]) return false;
  }
  if (!tag && !className && !id && !attribute) return false;
  return true;
}

class MiniDocument {
  readonly documentElement: MiniNode;
  readonly body: MiniNode;
  activeElement: MiniNode | null;
  hidden = false;
  constructor() {
    this.documentElement = new MiniNode("html", this);
    this.body = new MiniNode("body", this);
    this.documentElement.append(this.body);
    this.activeElement = this.body;
  }
  createElement(tag: string): MiniNode { return new MiniNode(tag, this); }
}

class MiniResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

export function installMiniDom(): void {
  const document = new MiniDocument();
  const windowObject = {
    innerWidth: 1280,
    innerHeight: 720,
    document,
    addEventListener(): void {},
    removeEventListener(): void {},
  };
  Object.assign(globalThis, {
    document,
    window: windowObject,
    HTMLElement: MiniNode,
    Element: MiniNode,
    Node: MiniNode,
    Event: MiniEvent,
    KeyboardEvent: MiniEvent,
    PointerEvent: MiniEvent,
    ResizeObserver: MiniResizeObserver,
  });
  (globalThis as unknown as { document: MiniDocument }).document = document;
}
