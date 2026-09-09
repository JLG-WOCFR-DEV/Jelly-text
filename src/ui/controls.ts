/** Shared HTML controls for the chrome. No framework, no store, no renderer. */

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
