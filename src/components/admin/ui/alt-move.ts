import type { KeyboardEvent } from "react";

/**
 * A key handler for an entry of an ordered list: Alt ↑ moves it up one place, Alt ↓ down one.
 * Other keys pass on. With `locked`, the keys do nothing.
 */
export function altMoveKeys(move: (step: -1 | 1) => void, locked: boolean) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (locked || !event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    move(event.key === "ArrowUp" ? -1 : 1);
  };
}
