/**
 * The records a person picked lately, per kind, newest first. The picker lists a match that was
 * picked lately before the others. The memory lasts for the page's life; it holds no data of its
 * own, only IDs the person chose.
 */
const LIMIT = 8;
const recent = new Map<string, number[]>();

/** Remember a pick: it moves to the front of its kind's list. */
export function rememberPick(kind: string, id: number): void {
  if (id < 0) return;
  recent.set(kind, [id, ...(recent.get(kind) ?? []).filter((other) => other !== id)].slice(0, LIMIT));
}

/** The matches with the lately picked ones first, each group in the order it came. */
export function recentFirst<T extends { id: number }>(kind: string, matches: T[]): T[] {
  const ids = recent.get(kind) ?? [];
  const rank = (id: number) => {
    const at = ids.indexOf(id);
    return at < 0 ? ids.length : at;
  };
  return matches
    .map((match, index) => ({ match, index }))
    .sort((a, b) => rank(a.match.id) - rank(b.match.id) || a.index - b.index)
    .map((x) => x.match);
}

/** The data of a search action's answer, or its message as an error: what `useSuggestions` shows as the problem. */
export function searchData<T>(result: { ok: true; data: T } | { ok: false; error: { message: string } }): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}

/** Forget every pick (for a test). */
export function forgetPicks(): void {
  recent.clear();
}
