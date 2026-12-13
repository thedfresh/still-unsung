/**
 * Move one item of a list to the index `to` (a drag, or Alt ↑ and Alt ↓ by one step), so every
 * ordered list of the editors moves the same way (HSA-394): a version's places on the lyric page
 * and a row's passages covered in the show editor. `to` past either end stops at that end. An
 * index `from` outside the list, or a move to the same index, gives back the list itself, so a
 * caller can see that nothing moved. Pure.
 */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length) return items;
  const at = Math.max(0, Math.min(to, items.length - 1));
  if (at === from) return items;
  const out = [...items];
  const [moved] = out.splice(from, 1);
  out.splice(at, 0, moved);
  return out;
}

/**
 * Move one row among the rows an editor shows (the rows not removed), from one shown index to
 * another (HSA-511). A removed row goes to the end of the list: it only waits for its delete. Pure.
 */
export function moveKept<T extends { removed: boolean }>(rows: T[], from: number, to: number): T[] {
  const kept = rows.filter((row) => !row.removed);
  const moved = moveItem(kept, from, to);
  return moved === kept ? rows : [...moved, ...rows.filter((row) => row.removed)];
}
