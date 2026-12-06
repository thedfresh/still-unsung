/**
 * The position each entry of an ordered list stores, when the position is unique in its list and
 * the save writes one record at a time (HSA-370; shared HSA-372: a version's places on the lyric
 * page, and a row's passages covered in the show editor). A number never moves onto a number
 * another entry still holds: while the stored entries keep their order and new entries come after
 * them, the stored entries keep their numbers and the new ones follow the highest. Any other order
 * numbers every entry above the highest stored number. A page shows each entry's index, never the
 * stored number. `base` is the list as stored; `entries` the list as it is now, in order.
 */
export function uniquePositions(base: ReadonlyArray<{ position: number }>, entries: ReadonlyArray<{ key: string; id: number | null; position: number }>): Map<string, number> {
  const top = Math.max(0, ...base.map((entry) => entry.position));
  const stored = entries.filter((entry) => entry.id !== null);
  const inOrder = stored.every((entry, i) => i === 0 || stored[i - 1].position < entry.position);
  const lastStored = entries.findLastIndex((entry) => entry.id !== null);
  const newFirst = entries.slice(0, Math.max(lastStored, 0)).some((entry) => entry.id === null);
  const out = new Map<string, number>();
  if (inOrder && !newFirst) {
    let next = top;
    for (const entry of entries) out.set(entry.key, entry.id !== null ? entry.position : ++next);
  } else {
    entries.forEach((entry, i) => out.set(entry.key, top + i + 1));
  }
  return out;
}
