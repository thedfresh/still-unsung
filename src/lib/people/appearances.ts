/**
 * Where a person played, from the lineup rules of data-model item 84 (HSA-254). Pure: no database,
 * no React. It mirrors `buildLineup` for one person across many shows:
 * - a band entry makes the person a member of every show of that band on the dates the entry covers;
 * - an entry on a show, set or segment is an exception: absent (on the show), or a guest, or a
 *   member by the hand override;
 * - a show the person was absent from is not an appearance.
 */
export interface DateRangeParts {
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
  dateEndYear: number | null;
  dateEndMonth: number | null;
  dateEndDay: number | null;
}

/** One lineup entry of a person. `targetShowId` is the show the entry sits on, or the show of its set or segment. */
export interface LineupFact extends DateRangeParts {
  id: number;
  personId: number;
  bandId: number | null;
  showId: number | null;
  targetShowId: number | null;
  absent: boolean;
  memberOverride: "MEMBER" | "GUEST" | null;
  sings: boolean;
  certainty: string;
  instruments: string[];
}

/** A counted show, with what the rules need: its band and its (partial) date. */
export interface ShowFact {
  id: number;
  bandId: number | null;
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
}

export interface Appearance {
  showId: number;
  role: "member" | "guest";
  /** The band the person was a member of at this show, or null for a guest. */
  bandId: number | null;
  instruments: string[];
  sings: boolean;
  certainty: string;
}

/** A date as one number. A missing month or day takes `fill`: 0 for the start of a range, 99 for its end. */
function key(year: number | null, month: number | null, day: number | null, fill: number): number | null {
  return year === null ? null : year * 10000 + (month ?? fill) * 100 + (day ?? fill);
}

/**
 * True when the member's dates cover the show's date. A partial date covers its whole month or
 * year, an open end runs on, and a show with no known year matches every member.
 */
export function covers(member: DateRangeParts, show: Pick<ShowFact, "dateYear" | "dateMonth" | "dateDay">): boolean {
  const showFrom = key(show.dateYear, show.dateMonth, show.dateDay, 0);
  const showTo = key(show.dateYear, show.dateMonth, show.dateDay, 99);
  if (showFrom === null || showTo === null) return true;
  const from = key(member.dateYear, member.dateMonth, member.dateDay, 0) ?? -Infinity;
  const to = key(member.dateEndYear, member.dateEndMonth, member.dateEndDay, 99) ?? Infinity;
  return showFrom <= to && showTo >= from;
}

/** The counted shows grouped by band. Build it once, then give it to `appearancesOf` for each person. */
export function showsByBand(shows: ShowFact[]): Map<number, ShowFact[]> {
  const out = new Map<number, ShowFact[]>();
  for (const show of shows) if (show.bandId !== null) out.set(show.bandId, [...(out.get(show.bandId) ?? []), show]);
  return out;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/** The appearances of one person at counted shows, in no fixed order. `entries` are all of that person's entries. */
export function appearancesOf(entries: LineupFact[], byBand: Map<number, ShowFact[]>, countedIds: Set<number>): Appearance[] {
  const found = new Map<number, Appearance>();
  for (const entry of entries) {
    if (entry.bandId === null || entry.absent) continue;
    for (const show of byBand.get(entry.bandId) ?? []) {
      if (!found.has(show.id) && covers(entry, show)) {
        found.set(show.id, { showId: show.id, role: "member", bandId: entry.bandId, instruments: entry.instruments, sings: entry.sings, certainty: "CONFIRMED" });
      }
    }
  }
  const absentFrom = new Set<number>();
  for (const entry of entries) {
    if (entry.bandId !== null || entry.targetShowId === null || !countedIds.has(entry.targetShowId)) continue;
    if (entry.absent) {
      // Only an entry on the show itself removes the person. A set or segment exception does not.
      if (entry.showId !== null) absentFrom.add(entry.targetShowId);
      continue;
    }
    const before = found.get(entry.targetShowId);
    const role = entry.memberOverride === "MEMBER" ? "member" : entry.memberOverride === "GUEST" ? "guest" : before ? "member" : "guest";
    found.set(entry.targetShowId, {
      showId: entry.targetShowId,
      role,
      bandId: role === "member" ? (before?.bandId ?? null) : null,
      instruments: unique([...(before?.instruments ?? []), ...entry.instruments]),
      sings: entry.sings || (before?.sings ?? false),
      certainty: entry.certainty,
    });
  }
  for (const id of absentFrom) found.delete(id);
  return [...found.values()];
}
