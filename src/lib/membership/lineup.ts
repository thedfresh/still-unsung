/**
 * Who is in the lineup, as a pure rule (data-model item 84). A member entry
 * belongs to a band and has dates. An entry on a show, a set or a segment is an exception: the
 * person is absent, or there as a guest. The most specific entry wins: segment, then set, then
 * show, then the band's member dates.
 *
 * **Hunter is in the lineup of every show by his own bands, whatever the member dates say.**
 * His member dates are not always complete (Comfort 1988, Roadhog 1975). Only an entry that
 * says he was absent takes him out.
 */
import { datePartsOf, endDatePartsOf, mayOverlap } from "@/lib/order/date-range";
import type { DateRangeParts } from "@/lib/people/appearances";

/** One lineup entry. Exactly one of `bandId`, `showId`, `setId` and `segmentId` is set. */
export interface LineupEntryFact extends DateRangeParts {
  personId: number;
  bandId: number | null;
  showId: number | null;
  setId: number | null;
  segmentId: number | null;
  absent: boolean;
  /** True when the entry's person is Robert Hunter. */
  isHunter: boolean;
}

/** Where a segment sits: its show, set and band, and the date of the show. */
export interface LineupPlace {
  bandId: number | null;
  /** True when the show's band is one of Hunter's own. */
  isHunterBand: boolean;
  showId: number;
  setId: number | null;
  segmentId: number | null;
  date: Pick<DateRangeParts, "dateYear" | "dateMonth" | "dateDay">;
}

/** Does a band member's entry cover a show? By the member dates, or because he is Hunter at his own band's show. */
export function memberCovers(
  entry: DateRangeParts & { isHunter: boolean },
  show: Pick<LineupPlace, "isHunterBand" | "date">,
): boolean {
  return (entry.isHunter && show.isHunterBand) || mayOverlap(datePartsOf(show.date), datePartsOf(entry), endDatePartsOf(entry));
}

export type LineupState = "in" | "absent" | "out";

/** Is the person in the lineup at this place? Entries of other people are ignored. */
export function lineupState(personId: number, entries: readonly LineupEntryFact[], at: LineupPlace): LineupState {
  const own = entries.filter((entry) => entry.personId === personId);
  const exception =
    own.find((entry) => at.segmentId !== null && entry.segmentId === at.segmentId) ??
    own.find((entry) => at.setId !== null && entry.setId === at.setId) ??
    own.find((entry) => entry.showId === at.showId);
  if (exception) return exception.absent ? "absent" : "in";
  const member = own.some((entry) => entry.bandId !== null && entry.bandId === at.bandId && !entry.absent && memberCovers(entry, at));
  return member ? "in" : "out";
}

/** True when the person is in the lineup at this place. */
export function inLineup(personId: number, entries: readonly LineupEntryFact[], at: LineupPlace): boolean {
  return lineupState(personId, entries, at) === "in";
}

/**
 * Everyone in the lineup at a place, by `inLineup`, for a reader that asks about thousands of
 * places. The entries are grouped once, by the band, show, set or segment they sit on, so a place
 * looks only at its own. A segment with no entry of its own has the lineup of its set.
 */
export function lineupReader(entries: readonly LineupEntryFact[]): (at: LineupPlace) => ReadonlySet<number> {
  const groups = { bandId: new Map<number, LineupEntryFact[]>(), showId: new Map<number, LineupEntryFact[]>(), setId: new Map<number, LineupEntryFact[]>(), segmentId: new Map<number, LineupEntryFact[]>() };
  const levels = ["segmentId", "setId", "showId", "bandId"] as const;
  for (const entry of entries) {
    for (const level of levels) {
      const id = entry[level];
      if (id === null) continue;
      const list = groups[level].get(id);
      if (list) list.push(entry);
      else groups[level].set(id, [entry]);
    }
  }
  const ofSet = new Map<number, ReadonlySet<number>>();
  return (at) => {
    const shared = at.setId !== null && (at.segmentId === null || !groups.segmentId.has(at.segmentId));
    const known = shared && at.setId !== null ? ofSet.get(at.setId) : undefined;
    if (known) return known;
    const near = levels.flatMap((level) => groups[level].get(at[level] ?? -1) ?? []);
    const people = new Set([...new Set(near.map((entry) => entry.personId))].filter((personId) => inLineup(personId, near, at)));
    if (shared && at.setId !== null) ofSet.set(at.setId, people);
    return people;
  };
}

/**
 * Did the band play at a place? No, when every member by the dates, other than Hunter, is marked
 * absent there: Hunter played that song alone in the band's set (user, 2026-12-30). A guest does
 * not stand for the band. A band with no other member by the dates played: nothing says it did not.
 */
export function bandPlayedReader(entries: readonly LineupEntryFact[]): (at: LineupPlace) => boolean {
  const ofPerson = new Map<number, LineupEntryFact[]>();
  const membersOf = new Map<number, LineupEntryFact[]>();
  const add = (groups: Map<number, LineupEntryFact[]>, id: number, entry: LineupEntryFact) => groups.set(id, [...(groups.get(id) ?? []), entry]);
  const absences = entries.filter((entry) => entry.absent);
  const absentPeople = new Set(absences.map((entry) => entry.personId));
  for (const entry of entries) {
    if (absentPeople.has(entry.personId)) add(ofPerson, entry.personId, entry);
    if (entry.bandId !== null && !entry.absent && !entry.isHunter) add(membersOf, entry.bandId, entry);
  }
  // Few places have an absence, so most are answered here.
  const marked = { showId: new Set(absences.map((entry) => entry.showId)), setId: new Set(absences.map((entry) => entry.setId)), segmentId: new Set(absences.map((entry) => entry.segmentId)) };
  return (at) => {
    if (at.bandId === null) return true;
    const mayBeAbsent = marked.showId.has(at.showId) || (at.setId !== null && marked.setId.has(at.setId)) || (at.segmentId !== null && marked.segmentId.has(at.segmentId));
    if (!mayBeAbsent) return true;
    const members = (membersOf.get(at.bandId) ?? []).filter((entry) => memberCovers(entry, at));
    return members.length === 0 || members.some(({ personId }) => lineupState(personId, ofPerson.get(personId) ?? [], at) !== "absent");
  };
}
