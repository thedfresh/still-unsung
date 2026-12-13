import type { KeyboardEvent } from "react";

/**
 * The keys of an open menu, shared by the ⋯ menu and the how-sure menu: ↑ ↓ Home End move over
 * `items`, Escape closes and returns to the opener, Tab closes. `close(toOpener)` ends the menu.
 */
export function menuKeys(event: KeyboardEvent, items: HTMLElement[], close: (toOpener: boolean) => void): void {
  const at = items.indexOf(document.activeElement as HTMLElement);
  const go = (index: number) => {
    event.preventDefault();
    items[(index + items.length) % items.length]?.focus();
  };
  if (event.key === "ArrowDown") go(at + 1);
  else if (event.key === "ArrowUp") go(at - 1);
  else if (event.key === "Home") go(0);
  else if (event.key === "End") go(items.length - 1);
  else if (event.key === "Escape") {
    event.preventDefault();
    close(true);
  } else if (event.key === "Tab") close(false);
}
