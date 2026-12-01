/**
 * The positions of a list in the order of the draft. Stored entries trade the positions they
 * already hold, so a move swaps two neighbours and changes nothing else. If two stored entries
 * share a position, a swap would change nothing, so the entries are renumbered in the new order
 * and only those that need a new number change. New entries go after the last one.
 */
export function positionsOf(entries: Array<{ key: string; id: number | null; position: number }>): Map<string, number> {
  const stored = entries.filter((e) => e.id !== null);
  // A new entry between stored ones (a setbreak in the middle of a show): number all in order.
  const lastStored = entries.findLastIndex((e) => e.id !== null);
  if (entries.slice(0, lastStored).some((e) => e.id === null)) return new Map(entries.map((e, i) => [e.key, i + 1]));
  const sorted = stored.map((e) => e.position).sort((a, b) => a - b);
  const out = new Map<string, number>();
  if (new Set(sorted).size === sorted.length) {
    stored.forEach((e, i) => out.set(e.key, sorted[i]));
  } else {
    let last = 0;
    for (const e of stored) {
      last = e.position > last ? e.position : last + 1;
      out.set(e.key, last);
    }
  }
  let top = Math.max(0, ...out.values());
  for (const e of entries) if (e.id === null) out.set(e.key, (top += 1));
  return out;
}
