import { el } from "./controls.ts";

/** Toolcraft Menu contract (Blob Studio) in native HTML. No React, no Base UI, no DialKit npm. */

export type MenuItemSpec = {
  id: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  current?: boolean;
  onSelect: () => void | Promise<void>;
};

export type MenuOptions = {
  label: string | (() => string);
  items: () => readonly MenuItemSpec[];
  align?: "start" | "end";
  onError?: (error: unknown) => void;
};

export type MenuHandle = {
  trigger: HTMLButtonElement;
  popup: HTMLElement;
  dispose(): void;
  close(restoreFocus?: boolean): void;
  isOpen(): boolean;
  render(): void;
};

function resolveLabel(label: MenuOptions["label"]): string {
  return typeof label === "function" ? label() : label;
}

export function mountMenu(options: MenuOptions): MenuHandle {
  const { items, onError } = options;
  const align = options.align ?? "end";

  const trigger = el("button", "chrome-button tc-menu-trigger");
  trigger.type = "button";
  trigger.textContent = resolveLabel(options.label);
  trigger.dataset.testid = "tc-menu-trigger";
  trigger.setAttribute("aria-haspopup", "menu");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-label", "Sections des réglages");

  const popup = el("div", "tc-menu-popup");
  popup.dataset.testid = "tc-menu-popup";
  popup.setAttribute("role", "menu");
  popup.setAttribute("aria-label", "Sections des réglages");
  popup.hidden = true;
  popup.inert = true;
  popup.tabIndex = -1;

  const id = `tc-menu-${Math.random().toString(36).slice(2, 9)}`;
  popup.id = id;
  trigger.setAttribute("aria-controls", id);

  let open = false;
  let disposed = false;
  let buttons: HTMLButtonElement[] = [];

  const place = (): void => {
    const box = trigger.getBoundingClientRect();
    const width = Math.max(220, box.width);
    popup.style.minWidth = `${width}px`;
    popup.style.top = `${Math.round(box.bottom + 6)}px`;
    if (align === "end") popup.style.left = `${Math.max(8, Math.round(box.right - width))}px`;
    else popup.style.left = `${Math.max(8, Math.round(box.left))}px`;
  };

  const enabledButtons = (): HTMLButtonElement[] => buttons.filter((button) => !button.disabled);

  const focusItem = (index: number): void => {
    const enabled = enabledButtons();
    if (!enabled.length) return;
    const next = enabled[(index + enabled.length) % enabled.length];
    next?.focus({ preventScroll: true });
  };

  const paint = (): void => {
    popup.replaceChildren();
    buttons = [];
    for (const item of items()) {
      const row = el("button", "tc-menu-item");
      row.type = "button";
      row.tabIndex = -1;
      row.setAttribute("role", "menuitem");
      row.dataset.testid = `tc-menu-item-${item.id}`;
      row.dataset.item = item.id;
      row.disabled = !!item.disabled;
      row.append(el("span", undefined, item.label));
      if (item.hint) row.append(el("span", "tc-menu-hint", item.hint));
      if (item.current) {
        row.setAttribute("aria-current", "page");
        row.classList.add("is-current");
      }
      row.addEventListener("click", () => {
        if (row.disabled) return;
        close(true);
        void Promise.resolve()
          .then(item.onSelect)
          .catch((error) => onError?.(error));
      });
      popup.append(row);
      buttons.push(row);
    }
  };

  function close(restoreFocus = true): void {
    if (!open) return;
    open = false;
    popup.hidden = true;
    popup.inert = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus && !disposed) trigger.focus({ preventScroll: true });
  }

  function openMenu(): void {
    if (open || disposed) return;
    if (trigger.closest("[hidden]") || trigger.closest("[inert]")) return;
    paint();
    open = true;
    popup.hidden = false;
    popup.inert = false;
    trigger.setAttribute("aria-expanded", "true");
    place();
    const current =
      buttons.find((button) => button.getAttribute("aria-current") === "page" && !button.disabled) ??
      enabledButtons()[0];
    current?.focus({ preventScroll: true });
  }

  const onTriggerClick = (event: Event): void => {
    event.stopPropagation();
    if (open) close(false);
    else openMenu();
  };

  const onDocumentPointer = (event: Event): void => {
    if (!open) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (trigger.contains(target) || popup.contains(target)) return;
    close(true);
  };

  const onKey = (event: KeyboardEvent): void => {
    if (!open) return;
    const enabled = enabledButtons();
    const active = enabled.findIndex((button) => button === document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusItem(active < 0 ? 0 : active + 1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      focusItem(active < 0 ? enabled.length - 1 : active - 1);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      focusItem(0);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      focusItem(enabled.length - 1);
      return;
    }
    if (event.key === "Tab") {
      close(false);
    }
  };

  trigger.addEventListener("click", onTriggerClick);
  trigger.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" && !open) {
      event.preventDefault();
      openMenu();
    }
  });
  document.addEventListener("pointerdown", onDocumentPointer, true);
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", place);
  document.body.append(popup);

  return {
    trigger,
    popup,
    dispose() {
      if (disposed) return;
      disposed = true;
      close(false);
      document.removeEventListener("pointerdown", onDocumentPointer, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", place);
      popup.remove();
    },
    close,
    isOpen: () => open,
    render() {
      trigger.textContent = resolveLabel(options.label);
      if (open) {
        paint();
        place();
      }
    },
  };
}
