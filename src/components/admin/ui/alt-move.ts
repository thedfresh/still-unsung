import type { KeyboardEvent } from "react";

/** The step of an Alt-arrow key: -1 for Alt ↑, 1 for Alt ↓; null for any other key. */
export function altMoveStep(event: Pick<KeyboardEvent, "altKey" | "key">): -1 | 1 | null {
  if (!event.altKey) return null;
  return event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : null;
}
