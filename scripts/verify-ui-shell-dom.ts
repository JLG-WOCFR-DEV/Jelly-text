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
  constructor(
    type: string,
    init: {
      bubbles?: boolean;
      key?: string;
      button?: number;
      metaKey?: boolean;
      ctrlKey?: boolean;
      isComposing?: boolean;
    } = {},
  ) {
    this.type = type;
    this.bubbles = init.bubbles ?? false;
    this.key = init.key;
    this.button = init.button ?? 0;
    this.metaKey = init.metaKey ?? false;
    this.ctrlKey = init.ctrlKey ?? false;
    this.isComposing = init.isComposing ?? false;
  }
  stopPropagation(): void {
    this.propagationStopped = true;
  }
  preventDefault(): void {
    this.defaultPrevented = true;
  }
}

class MiniStyle {
  pointerEvents = "";
  private readonly props = new Map<string, string>();
  setProperty(name: string, value: string): void {
    this.props.set(name, value);
  }
  removeProperty(name: string): string {
    const previous = this.props.get(name) ?? "";
    this.props.delete(name);
    return previous;
  }
  getPropertyValue(name: string): string {
    return this.props.get(name) ?? "";
  }
}

class MiniClassList {
  private readonly node: MiniNode;
  constructor(node: MiniNode) {
    this.node = node;
  }
  contains(token: string): boolean {
    return this.node.className.split(/\s+/).includes(token);
  }
  add(token: string): void {
    if (this.contains(token)) return;
    this.node.className = [this.node.className, token].filter(Boolean).join(" ");
  }
  toggle(token: string, force?: boolean): boolean {
    const has = this.contains(token);
    const next = force ?? !has;
    if (next && !has) this.add(token);
    if (!next && has)
      this.node.className = this.node.className
        .split(/\s+/)
        .filter((item) => item && item !== token)
        .join(" ");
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
  innerHTML = "";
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

  get hidden(): boolean {
    return this._hidden;
  }
  set hidden(value: boolean) {
    this._hidden = !!value;
    if (this._hidden) this.attributes.set("hidden", "");
    else this.attributes.delete("hidden");
  }
  get inert(): boolean {
    return this._inert;
  }
  set inert(value: boolean) {
    this._inert = !!value;
    if (this._inert) this.attributes.set("inert", "");
    else this.attributes.delete("inert");
  }
  get parentElement(): MiniNode | null {
    return this.parentNode;
  }
  get children(): MiniNode[] {
    return this.childNodes;
  }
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
  hasAttribute(name: string): boolean {
    return this.getAttribute(name) !== null || (name === "hidden" && this._hidden) || (name === "inert" && this._inert);
  }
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
  appendChild(node: MiniNode): MiniNode {
    this.append(node);
    return node;
  }
  insertBefore(node: MiniNode, reference: MiniNode | null): MiniNode {
    if (reference && reference.parentNode !== this) {
      this.append(node);
      return node;
    }
    node.parentNode?.removeChild(node);
    if (!reference) {
      this.append(node);
      return node;
    }
    const index = this.childNodes.indexOf(reference);
    if (index < 0) {
      this.append(node);
      return node;
    }
    node.parentNode = this;
    this.childNodes.splice(index, 0, node);
    return node;
  }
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
  remove(): void {
    this.parentNode?.removeChild(this);
  }
  getRootNode(): MiniDocument {
    return this.ownerDocument;
  }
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
  matches(selector: string): boolean {
    return matchesSelector(this, selector);
  }
  querySelector(selector: string): MiniNode | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  querySelectorAll(selector: string): MiniNode[] {
    const found: MiniNode[] = [];
    const parts = selector
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const visit = (node: MiniNode): void => {
      for (const child of node.childNodes) {
        if (parts.some((part) => child.matches(part))) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }

  addEventListener(type: string, listener: Listener, _options?: boolean | { capture?: boolean }): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: Listener, _options?: boolean | { capture?: boolean }): void {
    this.listeners.get(type)?.delete(listener);
  }
  dispatchEvent(event: MiniEvent): boolean {
    event.target ??= this;
    const view = this.ownerDocument.defaultView;
    view?.fire(event, true);
    if (event.propagationStopped) return !event.defaultPrevented;
    this.ownerDocument.fire(event, true);
    if (event.propagationStopped) return !event.defaultPrevented;
    let node: MiniNode | null = this;
    while (node) {
      event.currentTarget = node;
      for (const listener of [...(node.listeners.get(event.type) ?? [])]) listener(event);
      if (event.propagationStopped || !event.bubbles) break;
      node = node.parentNode;
    }
    if (!event.propagationStopped) {
      this.ownerDocument.fire(event, false);
      view?.fire(event, false);
    }
    return !event.defaultPrevented;
  }
  focus(_options?: { preventScroll?: boolean }): void {
    this.ownerDocument.activeElement = this;
  }
  blur(): void {
    if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = this.ownerDocument.body;
  }
  click(): void {
    this.dispatchEvent(new MiniEvent("click", { bubbles: true }));
  }
  getBoundingClientRect(): {
    x: number;
    y: number;
    left: number;
    top: number;
    width: number;
    height: number;
    right: number;
    bottom: number;
  } {
    let node: MiniNode | null = this;
    while (node) {
      if (node.hidden) return emptyRect();
      node = node.parentNode;
    }
    const view = this.ownerDocument.defaultView;
    const width = view?.innerWidth ?? 1280;
    const height = view?.innerHeight ?? 720;
    if (this.classList.contains("shell-dock")) {
      if (width <= 800) return rect(12, 12, width - 24, 56);
      return rect((width - 540) / 2, 12, 540, 56);
    }
    if (this.classList.contains("shell-panel")) {
      if (width <= 800) return rect(0, height - 360, width, 360);
      return rect(width - 12 - 380, 80, 380, height - 92);
    }
    if (this.classList.contains("shell-status")) return rect(0, height - 80, width, 24);
    return rect(0, 0, 40, 40);
  }
}

function captureFlag(options?: boolean | { capture?: boolean }): boolean {
  return options === true || (!!options && typeof options === "object" && !!options.capture);
}

function emptyRect() {
  return rect(0, 0, 0, 0);
}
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
      if (!node.hasAttribute(name) && !(name === "hidden" && node.hidden) && !(name === "inert" && node.inert))
        return false;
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
  defaultView: MiniWindow | null = null;
  private readonly listeners = new Map<string, { fn: Listener; capture: boolean }[]>();
  constructor() {
    this.documentElement = new MiniNode("html", this);
    this.body = new MiniNode("body", this);
    this.documentElement.append(this.body);
    this.activeElement = this.body;
  }
  createElement(tag: string): MiniNode {
    return new MiniNode(tag, this);
  }
  createElementNS(_ns: string, tag: string): MiniNode {
    return this.createElement(tag);
  }
  querySelector(selector: string): MiniNode | null {
    return this.documentElement.querySelector(selector);
  }
  querySelectorAll(selector: string): MiniNode[] {
    return this.documentElement.querySelectorAll(selector);
  }
  dispatchEvent(event: MiniEvent): boolean {
    event.target ??= this as unknown as MiniNode;
    this.defaultView?.fire(event, true);
    if (!event.propagationStopped) this.fire(event, true);
    if (!event.propagationStopped) this.fire(event, false);
    if (!event.propagationStopped && event.bubbles) this.defaultView?.fire(event, false);
    return !event.defaultPrevented;
  }
  addEventListener(type: string, listener: Listener, options?: boolean | { capture?: boolean }): void {
    const list = this.listeners.get(type) ?? [];
    list.push({ fn: listener, capture: captureFlag(options) });
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, listener: Listener, options?: boolean | { capture?: boolean }): void {
    const capture = captureFlag(options);
    const list = this.listeners.get(type);
    if (!list) return;
    const index = list.findIndex((item) => item.fn === listener && item.capture === capture);
    if (index >= 0) list.splice(index, 1);
  }
  fire(event: MiniEvent, capture: boolean): void {
    event.currentTarget = this as unknown as MiniNode;
    for (const item of [...(this.listeners.get(event.type) ?? [])]) {
      if (item.capture === capture) item.fn(event);
    }
  }
}

class MiniViewport {
  width = 1280;
  height = 720;
  offsetTop = 0;
  offsetLeft = 0;
  private readonly listeners = new Map<string, Set<Listener>>();
  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }
  dispatchEvent(event: MiniEvent): boolean {
    event.target ??= this as unknown as MiniNode;
    for (const listener of [...(this.listeners.get(event.type) ?? [])]) listener(event);
    return !event.defaultPrevented;
  }
}

export class MiniWindow {
  innerWidth = 1280;
  innerHeight = 720;
  readonly visualViewport = new MiniViewport();
  readonly document: MiniDocument;
  private readonly listeners = new Map<string, { fn: Listener; capture: boolean }[]>();
  constructor(document: MiniDocument) {
    this.document = document;
    document.defaultView = this;
  }
  addEventListener(type: string, listener: Listener, options?: boolean | { capture?: boolean }): void {
    const list = this.listeners.get(type) ?? [];
    list.push({ fn: listener, capture: captureFlag(options) });
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, listener: Listener, options?: boolean | { capture?: boolean }): void {
    const capture = captureFlag(options);
    const list = this.listeners.get(type);
    if (!list) return;
    const index = list.findIndex((item) => item.fn === listener && item.capture === capture);
    if (index >= 0) list.splice(index, 1);
  }
  dispatchEvent(event: MiniEvent): boolean {
    event.target ??= this as unknown as MiniNode;
    this.fire(event, true);
    if (!event.propagationStopped) this.fire(event, false);
    return !event.defaultPrevented;
  }
  fire(event: MiniEvent, capture: boolean): void {
    event.currentTarget = this as unknown as MiniNode;
    for (const item of [...(this.listeners.get(event.type) ?? [])]) {
      if (item.capture === capture) item.fn(event);
    }
  }
  matchMedia(query: string): {
    matches: boolean;
    media: string;
    addEventListener(): void;
    removeEventListener(): void;
  } {
    return {
      matches: query.includes("prefers-reduced-motion: reduce") ? false : false,
      media: query,
      addEventListener(): void {},
      removeEventListener(): void {},
    };
  }
}

class MiniResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

export function installMiniDom(): void {
  const document = new MiniDocument();
  const windowObject = new MiniWindow(document);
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
