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
