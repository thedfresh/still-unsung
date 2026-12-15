"use client";

import { useState } from "react";
import { moveItem } from "@/lib/order/move-item";

/**
 * Which rows of a list with no row keys (a text list, a work's other names) the user added in this
 * draft (HSA-555). The list's marks go by place, so a moved new row is not the last row: these flags
 * move with the rows. The list calls `add`, `remove` and `move` with its own changes.
 *
 * The flags hold only while they still fit the list: the same saved list, the same length, and no
 * more added rows than the draft has rows past the saved list. Any other change (a save, a
 * discard) drops them, so a stored row never gets Cancel.
 */
export function useAddedRows(count: number, saved: readonly unknown[] | undefined) {
  const savedKey = JSON.stringify(saved ?? null);
  const [state, setState] = useState<{ saved: string; flags: boolean[] }>({ saved: savedKey, flags: [] });
  const room = count - (saved?.length ?? 0);
  const fits = state.saved === savedKey && state.flags.length === count && state.flags.filter(Boolean).length <= room;
  const flags = fits ? state.flags : Array.from({ length: count }, () => false);
  const set = (next: boolean[]) => setState({ saved: savedKey, flags: next });
  return {
    /** True when the row at this place was added in this draft. */
    isAdded: (index: number) => flags[index] === true,
    /** A new row at the end. */
    add: () => set([...flags, true]),
    remove: (index: number) => set(flags.filter((_, at) => at !== index)),
    move: (from: number, to: number) => set(moveItem(flags, from, to)),
  };
}
