import type { KeyboardEvent } from "react";

/** The step of an Alt-arrow key: -1 for Alt ↑, 1 for Alt ↓; null for any other key. */
export function altMoveStep(event: Pick<KeyboardEvent, "altKey" | "key">): -1 | 1 | null {
  if (!event.altKey) return null;
  return event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : null;
}

/**
 * A key handler for an entry of an ordered list: Alt ↑ moves it up one place, Alt ↓ down one.
 * Other keys pass on. With `locked`, the keys do nothing.
 */
export function altMoveKeys(move: (step: -1 | 1) => void, locked: boolean) {
  return (event: KeyboardEvent<HTMLElement>) => {
    const step = altMoveStep(event);
    if (locked || step === null) return;
    event.preventDefault();
    move(step);
  };
}
