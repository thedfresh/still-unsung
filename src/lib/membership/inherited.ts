/**
 * Who a segment inherits: the band's members, less the people marked absent at the show or the
 * set, plus the guests of the show and of the set (data-model item 84). The segment's own entries
 * are not read here: they are the exceptions on top. It calls `lineupState`, so the rule is the
 * one the public show page uses. Pure: no database, no React.
 */
import { lineupState, type LineupEntryFact, type LineupPlace } from "./lineup";

export interface InheritedPerson {
  personId: number;
  name: string;
}

/** The show-level and set-level entries, with the person's name. Segment-level entries are ignored. */
export type NamedEntryFact = LineupEntryFact & { name: string };

const OPEN_DATES = { dateYear: null, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null };

/**
 * The people in the lineup at the set that holds the segment, members first, then the guests, in
 * the order given. `members` are already the band's members on the show's date (`membersOn`).
 * `at.segmentId` must be null.
 */
export function inheritedLineup(members: readonly InheritedPerson[], entries: readonly NamedEntryFact[], at: LineupPlace): InheritedPerson[] {
  const memberFacts: LineupEntryFact[] =
    at.bandId === null
      ? []
      : members.map((member) => ({ ...OPEN_DATES, personId: member.personId, bandId: at.bandId, showId: null, setId: null, segmentId: null, absent: false, isHunter: false }));
  const facts = [...memberFacts, ...entries];
  const names = new Map<number, string>([...entries.map((e): [number, string] => [e.personId, e.name]), ...members.map((m): [number, string] => [m.personId, m.name])]);
  const candidates = [...new Set([...members.map((m) => m.personId), ...entries.map((e) => e.personId)])];
  return candidates.filter((id) => lineupState(id, facts, at) === "in").map((personId) => ({ personId, name: names.get(personId) ?? "" }));
}
