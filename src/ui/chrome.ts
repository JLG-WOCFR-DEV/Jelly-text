import {
  DEFAULT_FLAVOR,
  FLAVOR_ORDER,
  JELLY_FLAVORS,
  type FlavorName,
} from "../flavors.ts";

export function mountChrome(root: HTMLElement): {
  getFlavor: () => FlavorName;
  setFlavor: (name: FlavorName) => void;
  onFlavor: (fn: (name: FlavorName) => void) => void;
  onReset: (fn: () => void) => void;
  onType: (fn: (raw: string) => void) => void;
  onSlurp: (fn: () => void) => void;
  setBodyCount: (n: number) => void;
  focusCapture: () => void;
} {
  let flavor: FlavorName = DEFAULT_FLAVOR;
  let flavorCb: ((name: FlavorName) => void) | null = null;
  let resetCb: (() => void) | null = null;
  let typeCb: ((raw: string) => void) | null = null;
  let slurpCb: (() => void) | null = null;

  root.innerHTML = "";
  root.className = "chrome";

  const hint = document.createElement("p");
  hint.className = "hint";
  hint.textContent = "Tape une lettre, attrape, rapproche pour fondre.";
  hint.dataset.testid = "hint";

  const capture = document.createElement("input");
  capture.type = "text";
  capture.className = "type-capture";
  capture.autocomplete = "off";
  capture.spellcheck = false;
  capture.placeholder = "Aa";
  capture.setAttribute("aria-label", "Texte jello");
  capture.dataset.testid = "type-capture";

  capture.addEventListener("input", () => {
    const value = capture.value;
    capture.value = "";
    for (const raw of value) {
      typeCb?.(raw);
    }
  });
  capture.addEventListener("keydown", (event) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      slurpCb?.();
    }
  });

  const flavors = document.createElement("div");
  flavors.className = "flavors";
  flavors.setAttribute("role", "radiogroup");
  flavors.setAttribute("aria-label", "Saveur");

  const buttons = new Map<FlavorName, HTMLButtonElement>();
  for (const name of FLAVOR_ORDER) {
    const meta = JELLY_FLAVORS[name];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "flavor";
    button.dataset.testid = `flavor-${name}`;
    button.dataset.flavor = name;
    button.setAttribute("role", "radio");
    button.setAttribute("aria-label", meta.label);
    button.title = meta.label;
    button.style.setProperty("--flavor", meta.surface);
    button.addEventListener("click", () => {
      setFlavor(name);
      flavorCb?.(name);
      capture.focus();
    });
    flavors.appendChild(button);
    buttons.set(name, button);
  }

  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "reset";
  reset.textContent = "Réinitialiser";
  reset.dataset.testid = "reset";
  reset.addEventListener("click", () => {
    resetCb?.();
    capture.focus();
  });

  root.append(hint, capture, flavors, reset);

  const paint = (): void => {
    for (const [name, button] of buttons) {
      const on = name === flavor;
      button.setAttribute("aria-checked", on ? "true" : "false");
      button.classList.toggle("is-active", on);
    }
  };

  const setFlavor = (name: FlavorName): void => {
    flavor = name;
    paint();
  };
  paint();

  return {
    getFlavor: () => flavor,
    setFlavor,
    onFlavor: (fn) => {
      flavorCb = fn;
    },
    onReset: (fn) => {
      resetCb = fn;
    },
    onType: (fn) => {
      typeCb = fn;
    },
    onSlurp: (fn) => {
      slurpCb = fn;
    },
    setBodyCount: (n: number) => {
      hint.dataset.bodyCount = String(n);
    },
    focusCapture: () => {
      capture.focus();
    },
  };
}
