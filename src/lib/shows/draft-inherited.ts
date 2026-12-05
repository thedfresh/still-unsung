import { inheritedLineup, type InheritedPerson, type NamedEntryFact } from "@/lib/membership/inherited";
import type { DraftDoc } from "./draft";
import type { DraftLineupEntry } from "./draft-lineup";
import type { EditLineupBand } from "./edit-types";

/**
 * Who a song in a set inherits, read from the draft: the members of the set's band (else the
 * show's), less the people absent from the show or the set, plus their guests. The rule is
 * `inheritedLineup` of the membership module; this file only reads the draft into its facts.
 * Pure functions: no database, no React.
 */

const SHOW_ID = 1;
const SET_ID = 2;

/** The members of the band of a set, as the draft knows them: the set's own band, else the show's. */
export function bandMembersAt(doc: DraftDoc, bands: readonly EditLineupBand[], setKey: string): { bandId: number | null; members: InheritedPerson[] } {
  const set = doc.sets.find((s) => s.key === setKey);
  const bandId = set?.band?.id ?? doc.show.fields.bandId;
  const members = bands.find((band) => band.id === bandId)?.members ?? [];
  return { bandId, members: members.map((member) => ({ personId: member.personId, name: member.name })) };
}

const factOf = (entry: DraftLineupEntry, level: { showId: number | null; setId: number | null }): NamedEntryFact => ({
  name: entry.personLabel,
  personId: entry.personId,
  bandId: null,
  showId: level.showId,
  setId: level.setId,
  segmentId: null,
  absent: entry.absent,
  isHunter: false,
  dateYear: null,
  dateMonth: null,
  dateDay: null,
  dateEndYear: null,
  dateEndMonth: null,
  dateEndDay: null,
});

/**
 * The instruments a person plays at this level when the level has no entry of its own (HSA-354):
 * the nearest present entry above (the set's, then the show's), else the band member's. An entry that follows these (`follows`) is read through, so a copy never goes stale. A song
 * reads its set; a set reads the show; the show reads only the band. The lineup line starts a
 * new entry from these.
 */
export function instrumentsAbove(doc: DraftDoc, bands: readonly EditLineupBand[], level: string, personId: number): number[] {
  const set = level === "show" ? undefined : (doc.sets.find((s) => s.key === level) ?? doc.sets.find((s) => s.segments.some((g) => g.key === level)));
  const above = [...(set && set.key !== level ? [{ key: set.key, entries: set.lineup }] : []), ...(level === "show" ? [] : [{ key: "show", entries: doc.lineup }])];
  for (const { key, entries } of above) {
    const entry = entries.find((e) => e.personId === personId && !e.removed && !e.absent);
    // An entry that follows its defaults has no instruments of its own: read what it shows.
    if (entry) return entry.follows ? instrumentsAbove(doc, bands, key, personId) : entry.instruments.map((pick) => pick.instrumentId);
  }
  const bandId = set?.band?.id ?? doc.show.fields.bandId;
  return bands.find((band) => band.id === bandId)?.members.find((member) => member.personId === personId)?.instrumentIds ?? [];
}

/** The people a song in this set inherits, in order: members, then the guests of the show and of the set. */
export function inheritedAt(doc: DraftDoc, bands: readonly EditLineupBand[], setKey: string): InheritedPerson[] {
  const { bandId, members } = bandMembersAt(doc, bands, setKey);
  const setEntries = doc.sets.find((s) => s.key === setKey)?.lineup ?? [];
  const entries = [
    ...doc.lineup.filter((entry) => !entry.removed).map((entry) => factOf(entry, { showId: SHOW_ID, setId: null })),
    ...setEntries.filter((entry) => !entry.removed).map((entry) => factOf(entry, { showId: null, setId: SET_ID })),
  ];
  return inheritedLineup(members, entries, { bandId, isHunterBand: false, showId: SHOW_ID, setId: SET_ID, segmentId: null, date: { dateYear: null, dateMonth: null, dateDay: null } });
}
