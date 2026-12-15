import type { KeyboardEvent } from "react";

/**
 * A key handler that closes a box on Escape, unless a control inside it used the key first (an
 * open list of a picker). The flow panels and the cite form in the right panel use it.
 */
export function escapeCloses(onClose: () => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    onClose();
  };
}
