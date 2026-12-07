"use client";

import { useSyncExternalStore } from "react";

/**
 * A count of saves in this browser tab (HSA-435). The list pane beside a record reads its rows
 * again when the count changes, so it refreshes after a save, a create or a delete, and not on
 * every row pick. `useAdminSave` calls `listChanged` after each save that wrote.
 */
let version = 0;
const listeners = new Set<() => void>();

/** Tell the list pane that a save changed a record. */
export function listChanged(): void {
  version += 1;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The number of saves so far: a dependency for a read that a save makes stale. */
export function useListVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
