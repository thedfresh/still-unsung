import { entryCreateEdits, entryUpdateEdits } from "@/lib/records/lineup-entry-edits";
import type { InstrumentPick } from "@/lib/records/instrument-edits";
import { isNewPerson, newPeopleOf, newPersonChangeKey, personValue, type PersonPick } from "@/lib/people/new-person";
import { newKey, numberSegments, type Change, type DraftDoc, type DraftSegment, type DraftSet } from "./draft";
import { allPanelCitations, allPanelMentions, rowRemoval } from "./draft-panels";
import type { SegmentPlace } from "./draft-vocals";
import { rowInSetWords } from "@/lib/data/wording/record-frame";
import { diffLines, word, yesNo } from "@/lib/changes/draft-change";
import { countsAsWords } from "./draft-words";
import { instrumentsAbove } from "./draft-inherited";
import { pageUpdate } from "./draft-entry-page";
import type { PanelFields } from "@/lib/records/edit-types";
import type { EditChoice, EditLineupBand, EditLineupEntry } from "./edit-types";
import { rowState } from "./setlist-row";

/**
 * The lineup exceptions of the draft: the people absent from the show or a set, and its guests
 * (data-model item 84). The band's members are read, never typed. A member's own facts at one
 * show, set or song (instruments, sings, how they count, how sure) are an entry of the same
 * shape (`setFacts`, HSA-354). Pure functions: no database, no React.
 */

/** Where an entry applies: `show`, the key of a set, or the key of a segment. */
export type LineupLevel = string;

/** A lineup entry of the draft. Its page text and public mark (HSA-358) are in the record footer of its ⋯ panel. */
export interface DraftLineupEntry extends Partial<PanelFields> {
  /** `lu-<id>` for a stored entry, `lu-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  personId: number;
  personLabel: string;
  absent: boolean;
  sings: boolean;
  certainty: string;
  /** The instruments picked now. */
  instruments: InstrumentPick[];
  /** The stored picks, so an unchanged pick keeps its row. */
  stored: InstrumentPick[];
  /** A stored entry the user took away. It stays in the list until the draft saves. */
  removed: boolean;
  /** For a stored entry: whether it was stored as absent. A click back restores, never deletes, a present one. */
  storedAbsent?: boolean;
  /** The hand override of member or guest, when one is stored. */
  memberOverride?: string | null;
  /**
   * For a new entry a member's line made: it has no instruments of its own and shows, and saves,
   * the current defaults above it (`instrumentsAbove`). Picking instruments ends it.
   */
  follows?: boolean;
}

export const draftOfLineup = (entries: EditLineupEntry[]): DraftLineupEntry[] =>
  entries.map((entry) => ({
    key: `lu-${entry.id}`,
    id: entry.id,
    rev: entry.rev,
    personId: entry.personId,
    personLabel: entry.personName,
    absent: entry.absent,
    sings: entry.sings,
    certainty: entry.certainty,
    instruments: entry.instruments,
    stored: entry.instruments,
    removed: false,
    storedAbsent: entry.absent,
    memberOverride: entry.memberOverride ?? null,
    pageText: entry.pageText,
    publicMark: entry.publicMark,
  }));

/** Every lineup entry of the draft: the show's, then each set's and the set's segments', in order. */
export const allLineup = (doc: DraftDoc): DraftLineupEntry[] => [...doc.lineup, ...doc.sets.flatMap((set) => [...set.lineup, ...set.segments.flatMap((segment) => segment.lineup ?? [])])];

export const entriesAt = (doc: DraftDoc, level: LineupLevel): DraftLineupEntry[] => {
  if (level === "show") return doc.lineup;
  const set = doc.sets.find((s) => s.key === level);
  if (set) return set.lineup;
  return doc.sets.flatMap((s) => s.segments).find((segment) => segment.key === level)?.lineup ?? [];
};

function withEntries(doc: DraftDoc, level: LineupLevel, change: (entries: DraftLineupEntry[]) => DraftLineupEntry[]): DraftDoc {
  if (level === "show") return { ...doc, lineup: change(doc.lineup) };
  if (doc.sets.some((set) => set.key === level)) return { ...doc, sets: doc.sets.map((set) => (set.key === level ? { ...set, lineup: change(set.lineup) } : set)) };
  const own = (segment: DraftSegment): DraftSegment => (segment.key === level ? { ...segment, lineup: change(segment.lineup ?? []) } : segment);
  return { ...doc, sets: doc.sets.map((set) => ({ ...set, segments: set.segments.map(own) })) };
}

const replace = (entries: DraftLineupEntry[], key: string, patch: Partial<DraftLineupEntry>) => entries.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry));

/** The entry that now stands for a person at this level, if the draft has one. */
export const entryOfPerson = (doc: DraftDoc, level: LineupLevel, personId: number): DraftLineupEntry | undefined => entriesAt(doc, level).find((entry) => entry.personId === personId && !entry.removed);

function addEntry(doc: DraftDoc, level: LineupLevel, person: { id: number; label: string }, absent: boolean, instrumentIds: number[]): DraftDoc {
  const { key, seq } = newKey(doc, "lu");
  const instruments = instrumentIds.map((instrumentId): InstrumentPick => ({ instrumentId, id: null }));
  const entry: DraftLineupEntry = { key, id: null, rev: 0, personId: person.id, personLabel: person.label, absent, sings: false, certainty: "CONFIRMED", instruments, stored: [], removed: false };
  return withEntries({ ...doc, seq }, level, (entries) => [...entries, entry]);
}

/** A guest. The person's default instruments are copied in; the user may change them. */
export const addGuest = (doc: DraftDoc, level: LineupLevel, person: { id: number; label: string }, defaults: number[]): DraftDoc => addEntry(doc, level, person, false, defaults);

export const patchEntry = (doc: DraftDoc, level: LineupLevel, key: string, patch: Partial<DraftLineupEntry>): DraftDoc => withEntries(doc, level, (entries) => replace(entries, key, patch));

/** A new entry is dropped. A stored entry stays, marked removed, until the draft saves. */
export function removeEntry(doc: DraftDoc, level: LineupLevel, key: string, removed = true): DraftDoc {
  const entry = entriesAt(doc, level).find((e) => e.key === key);
  if (!entry) return doc;
  return entry.id === null ? withEntries(doc, level, (entries) => entries.filter((e) => e.key !== key)) : patchEntry(doc, level, key, { removed });
}

/**
 * A click on a band member. No entry: mark the person absent. An absent entry: take it back. A
 * guest-like entry for the member: mark it absent. The stored absent entry that was taken back
 * is restored by a second click on a removed one.
 */
export function toggleAbsent(doc: DraftDoc, level: LineupLevel, person: { id: number; label: string }): DraftDoc {
  const taken = entriesAt(doc, level).find((entry) => entry.personId === person.id && entry.removed && entry.absent);
  const live = entryOfPerson(doc, level, person.id);
  if (live?.absent) {
    // A stored entry that was there (instruments, sings) is only switched back, never deleted.
    const storedPresent = live.id !== null && (live.storedAbsent === false || (live.storedAbsent === undefined && (live.instruments.length > 0 || live.sings)));
    return storedPresent ? patchEntry(doc, level, live.key, { absent: false }) : removeEntry(doc, level, live.key);
  }
  if (live) return patchEntry(doc, level, live.key, { absent: true });
  if (taken) return removeEntry(doc, level, taken.key, false);
  return addEntry(doc, level, person, true, []);
}

/** The facts a lineup line sets on a person (HSA-354): what they play, whether they sing, how they count, how sure. */
export type LineupFacts = Partial<Pick<DraftLineupEntry, "instruments" | "sings" | "certainty" | "memberOverride">>;

const sameIds = (picks: InstrumentPick[], ids: number[]) => picks.map((pick) => pick.instrumentId).sort((a, b) => a - b).join(",") === [...ids].sort((a, b) => a - b).join(",");

/** A present entry that says nothing the line does not already show. */
const plain = (entry: DraftLineupEntry, defaults: number[]) =>
  !entry.absent && !entry.sings && entry.certainty === "CONFIRMED" && (entry.memberOverride ?? null) === null && (entry.follows === true || sameIds(entry.instruments, defaults));

/** A new present entry that says nothing the line does not already show: it need not exist. */
const saysNothing = (entry: DraftLineupEntry, defaults: number[]) => entry.id === null && plain(entry, defaults);

export const picksOf = (ids: number[]): InstrumentPick[] => ids.map((instrumentId) => ({ instrumentId, id: null }));

/**
 * Set a fact of a person at this level who may have no entry yet: a band member, or someone a
 * song inherits (HSA-354). The entry has the shape a guest's has, so it saves the same way. With
 * no entry, a new present entry starts from `defaults`, the instruments the line shows. A new
 * entry has no instruments of its own until the user picks some (`follows`): it shows and saves
 * the current defaults, resolved when read, so it never goes stale.
 * A stored entry the user took away comes back, present. A new entry that comes back to the
 * defaults is dropped, and a stored absent entry that comes back to nothing is put back as it was
 * taken away, so setting a fact and clearing it again is no change.
 */
export function setFacts(doc: DraftDoc, level: LineupLevel, person: { id: number; label: string }, defaults: number[], facts: LineupFacts): DraftDoc {
  const live = entryOfPerson(doc, level, person.id);
  const taken = entriesAt(doc, level).find((entry) => entry.personId === person.id && entry.removed);
  const picked = facts.instruments !== undefined;
  let next: DraftDoc;
  if (live) {
    next = patchEntry(doc, level, live.key, { ...facts, ...(picked ? { follows: false } : {}) });
  } else if (taken) {
    // A stored absent entry that comes back starts from the line's instruments.
    const fromAbsent = taken.absent && taken.storedAbsent !== false;
    next = patchEntry(doc, level, taken.key, { ...(fromAbsent && !picked ? { instruments: picksOf(defaults) } : {}), ...facts, removed: false, absent: false });
  } else {
    // No instruments of its own: the entry follows the defaults until the user picks some.
    next = patchEntry(addEntry(doc, level, person, false, []), level, newKey(doc, "lu").key, { ...facts, follows: !picked });
  }
  const entry = entryOfPerson(next, level, person.id);
  if (!entry) return next;
  if (saysNothing(entry, defaults)) return removeEntry(next, level, entry.key);
  // A stored absent entry that "Back at this show" took away, brought back by a fact: with no fact left, it is taken away again.
  if (entry.id !== null && entry.storedAbsent === true && plain(entry, defaults)) return patchEntry(next, level, entry.key, { removed: true, absent: true, instruments: entry.stored });
  return next;
}

/** True when the draft marks the person absent at this level. The lineup section and "Did Hunter perform" both read it. */
export const isAbsentAt = (doc: DraftDoc, level: LineupLevel, personId: number): boolean => entriesAt(doc, level).some((entry) => entry.personId === personId && entry.absent && !entry.removed);

/**
 * Mark the person absent at this level, or take the absence back, through `toggleAbsent`, so it
 * is the same entry as a click in the lineup section. "Did Hunter perform: no" is Hunter's
 * show-level absent entry (item 127); "yes" takes it away.
 */
export function setAbsent(doc: DraftDoc, level: LineupLevel, person: { id: number; label: string }, absent: boolean): DraftDoc {
  return isAbsentAt(doc, level, person.id) === absent ? doc : toggleAbsent(doc, level, person);
}

// --- Ticked rows (HSA-359) ---

/** Add a guest to each of these levels in one step. A level that already lists the person is left. */
export function addGuestToAll(doc: DraftDoc, levels: readonly LineupLevel[], person: { id: number; label: string }, defaults: number[]): DraftDoc {
  return levels.reduce((d, level) => (entryOfPerson(d, level, person.id) ? d : addGuest(d, level, person, defaults)), doc);
}

// --- Ticked rows, the rest (HSA-235) ---

/** How many of these levels list the person as there already. An absent mark is not counted here (`levelsAbsent`). */
export const levelsWith = (doc: DraftDoc, levels: readonly LineupLevel[], personId: number): number => levels.filter((level) => entryOfPerson(doc, level, personId)?.absent === false).length;

/** How many of these levels mark the person as not there. `addGuestToAll` leaves those levels as they are too. */
export const levelsAbsent = (doc: DraftDoc, levels: readonly LineupLevel[], personId: number): number => levels.filter((level) => isAbsentAt(doc, level, personId)).length;

/**
 * The person's present entries on these rows, told apart: those that say nothing beyond a
 * set-level entry (no instruments of their own, no sings, no how sure, no counts-as, no page
 * text), and those with facts of their own. `defaults` are the instruments a set entry would copy.
 */
export function rowEntriesOf(doc: DraftDoc, levels: readonly LineupLevel[], personId: number, defaults: number[]): { plain: LineupLevel[]; own: LineupLevel[] } {
  const out: { plain: LineupLevel[]; own: LineupLevel[] } = { plain: [], own: [] };
  for (const level of levels) {
    const entry = entryOfPerson(doc, level, personId);
    if (!entry || entry.absent) continue;
    const nothing = !entry.sings && entry.certainty === "CONFIRMED" && (entry.memberOverride ?? null) === null && !entry.pageText && (entry.follows === true || entry.instruments.length === 0 || sameIds(entry.instruments, defaults));
    (nothing ? out.plain : out.own).push(level);
  }
  return out;
}

/**
 * Add the person to a whole set as one set-level entry. In the same step, the person's row
 * entries on `levels` that say nothing beyond it go (`rowEntriesOf`); a row entry with facts of
 * its own stays.
 */
export function addGuestToSet(doc: DraftDoc, setKey: LineupLevel, levels: readonly LineupLevel[], person: { id: number; label: string }, defaults: number[]): DraftDoc {
  const { plain } = rowEntriesOf(doc, levels, person.id, defaults);
  const cleared = plain.reduce((d, level) => {
    const entry = entryOfPerson(d, level, person.id);
    return entry ? removeEntry(d, level, entry.key) : d;
  }, doc);
  return addGuest(cleared, setKey, person, defaults);
}

/**
 * The guests of these rows: each person with a present entry of their own on at least one row
 * who is not brought to that row (by the band or the set). Each person once, in the order found,
 * with the number of rows that list them.
 */
export function guestsOn(doc: DraftDoc, levels: readonly LineupLevel[], brought: ReadonlyMap<LineupLevel, ReadonlySet<number>>): Array<{ id: number; name: string; rows: number }> {
  const found = new Map<number, { id: number; name: string; rows: number }>();
  for (const level of levels) {
    for (const entry of entriesAt(doc, level)) {
      if (entry.removed || entry.absent || brought.get(level)?.has(entry.personId)) continue;
      const seen = found.get(entry.personId);
      if (seen) seen.rows += 1;
      else found.set(entry.personId, { id: entry.personId, name: entry.personLabel, rows: 1 });
    }
  }
  return [...found.values()];
}

/**
 * Take a person off each of these levels in one step: their present entry at each level goes,
 * through `removeEntry` (a new entry is dropped, a stored one is marked removed until the save).
 * An absent mark stays. A level with no present entry of the person is left. A level whose
 * `brought` set holds the person is left too: the set or show brings them there, so `guestsOn`
 * did not count it, and the message does not count it.
 */
export function removePersonFromAll(doc: DraftDoc, levels: readonly LineupLevel[], personId: number, brought: ReadonlyMap<LineupLevel, ReadonlySet<number>> = new Map()): DraftDoc {
  return levels.reduce((d, level) => {
    if (brought.get(level)?.has(personId)) return d;
    const entry = entryOfPerson(d, level, personId);
    return entry && !entry.absent ? removeEntry(d, level, entry.key) : d;
  }, doc);
}

/**
 * The set whose every row that can hold a lineup (not deleted, not blank) is one of these rows,
 * when all of these rows are in that one set. Then one set-level entry can stand for them all.
 */
export function wholeSetOf(doc: DraftDoc, keys: readonly string[]): { key: string; number: number } | null {
  const wanted = new Set(keys);
  const shown = doc.sets.filter((set) => !set.removed);
  const rowsOf = (set: DraftSet) => set.segments.filter((segment) => !segment.removed && rowState(segment) !== "blank");
  const sets = shown.filter((set) => rowsOf(set).some((segment) => wanted.has(segment.key)));
  if (sets.length !== 1) return null;
  const [set] = sets;
  return rowsOf(set).every((segment) => wanted.has(segment.key)) ? { key: set.key, number: shown.indexOf(set) + 1 } : null;
}

/** True when the draft marks the person absent at every one of these levels. */
export const absentAtAll = (doc: DraftDoc, levels: readonly LineupLevel[], personId: number): boolean => levels.length > 0 && levels.every((level) => isAbsentAt(doc, level, personId));

/**
 * Mark the person absent at every one of these levels in one step, through `setAbsent`, so each
 * is the same entry as a click on one row. When the person is absent at all of them already, the
 * absence comes off all of them.
 */
export function toggleAbsentAll(doc: DraftDoc, levels: readonly LineupLevel[], person: { id: number; label: string }): DraftDoc {
  const absent = !absentAtAll(doc, levels, person.id);
  return levels.reduce((d, level) => setAbsent(d, level, person, absent), doc);
}

/** Fill the lineup of a draft kept before the lineup existed, from the stored show. */
export function fillLineup(doc: Omit<DraftDoc, "lineup"> & { lineup?: DraftLineupEntry[] }, stored: DraftDoc): DraftDoc {
  return {
    ...doc,
    lineup: doc.lineup ?? stored.lineup,
    sets: doc.sets.map((set) => {
      const storedSet = stored.sets.find((s) => s.key === set.key);
      const segments = set.segments.map((segment) => {
        const storedSegment = storedSet?.segments.find((s) => s.key === segment.key);
        return { ...segment, lineup: segment.lineup ?? storedSegment?.lineup ?? [], vocals: segment.vocals ?? storedSegment?.vocals ?? [] };
      });
      return { ...set, segments, lineup: (set as { lineup?: DraftLineupEntry[] }).lineup ?? storedSet?.lineup ?? [] };
    }),
  };
}

/** Where a segment's own entries save, for `lineupChanges` and `vocalChanges`: a blank or deleted row saves none. */
export function segmentPlaces(work: DraftDoc): SegmentPlace {
  const shown = work.sets.filter((set) => !set.removed);
  const numbers = new Map(shown.flatMap((set) => [...numberSegments(set.segments)]));
  const setOf = new Map(shown.flatMap((set, index) => set.segments.map((segment) => [segment.key, index + 1] as const)));
  return (segment) => {
    if (segment.removed || rowState(segment) === "blank") return null;
    const number = numbers.get(segment.key)?.number ?? "";
    return { number, words: rowInSetWords(number, segment.workLabel, setOf.get(segment.key) ?? 1), needs: segment.id === null ? [segment.key] : [] };
  };
}

/**
 * The people a level lists: those it brings (the band's members, or what a song inherits), then
 * anyone marked absent here who is no longer brought, so the mark can come off.
 */
export function peopleAt(doc: DraftDoc, level: LineupLevel, brought: ReadonlyArray<{ id: number; name: string }>): Array<{ id: number; name: string }> {
  const absent = entriesAt(doc, level).filter((entry) => entry.absent && !entry.removed && !brought.some((person) => person.id === entry.personId));
  return [...brought, ...absent.map((entry) => ({ id: entry.personId, name: entry.personLabel }))];
}

/**
 * The new people the draft holds, each once. One typed name gives one person. The save makes only
 * those a saved change needs (`refNewPeople`).
 */
export function newPeopleInDraft(doc: DraftDoc): PersonPick[] {
  const bill = doc.bill.filter((entry) => entry.id === null && !entry.removed && entry.act?.kind === "person").map((entry) => ({ id: entry.act?.id, label: entry.actName }));
  // A person a citation names as its contributor (HSA-407) counts too.
  const relayed = allPanelCitations(doc).filter((c) => !c.removed).map((c) => ({ id: c.contributorId, label: c.contributorName ?? "" }));
  // HSA-513: any person picker can make one: a taper, a singer, who spoke or transcribed a row, who said a mention.
  const segments = doc.sets.filter((set) => !set.removed).flatMap((set) => set.segments.filter((segment) => !segment.removed));
  const picked = [
    ...(doc.recordings ?? []).filter((r) => !r.removed).map((r) => r.taper),
    ...segments.flatMap((segment) => [segment.values.deliveredBy, segment.values.transcribedBy]),
    ...segments.flatMap((segment) => (segment.vocals ?? []).filter((vocal) => !vocal.removed).map((vocal) => ({ id: vocal.personId, label: vocal.personLabel ?? "" }))),
    ...allPanelMentions(doc).filter((m) => !m.removed).map((m) => m.saidBy),
  ].flatMap((pick) => (pick ? [pick] : []));
  return newPeopleOf([...allLineup(doc).filter((entry) => !entry.removed).map((entry) => ({ id: entry.personId, label: entry.personLabel })), ...bill, ...relayed, ...picked]);
}

// --- Changes ---

/** The edit columns of an entry. */
const valuesOf = (entry: DraftLineupEntry): Record<string, unknown> => ({ absent: entry.absent, sings: entry.sings, certainty: entry.certainty, memberOverride: entry.memberOverride ?? null });

/** The columns a new entry sends: "by band dates", the default, is left out. */
const createValues = (entry: DraftLineupEntry): Record<string, unknown> => {
  const { memberOverride, ...rest } = valuesOf(entry);
  return memberOverride === null ? rest : { ...rest, memberOverride };
};

/** The words for a person's lineup entry, one change each. A removed set has none: its delete takes its entries. */
export function lineupChanges(base: DraftDoc, work: DraftDoc, instruments: EditChoice[], bands: readonly EditLineupBand[] = []): Change[] {
  const baseOf = new Map(allLineup(base).map((entry) => [entry.key, entry]));
  const shownSets = work.sets.filter((set) => !set.removed);
  const out: Change[] = [];
  const names = (picks: InstrumentPick[]) => picks.flatMap((pick) => instruments.find((item) => item.id === pick.instrumentId)?.label ?? []).join(", ") || null;
  const placeOf = segmentPlaces(work);
  const segmentLevels = shownSets.flatMap((set) =>
    set.segments.flatMap((segment) => {
      const place = placeOf(segment);
      return place ? [{ level: segment.key, where: `on ${place.words}`, parent: { segmentId: segment.id === null ? { ref: segment.key } : segment.id }, needs: place.needs, entries: segment.lineup ?? [] }] : [];
    }),
  );
  // `where` carries its own word: "at the show", "at set 1", "on row 2 of set 1".
  const levels: Array<{ level: string; where: string; parent: Record<string, unknown>; needs: string[]; entries: DraftLineupEntry[] }> = [
    { level: "show", where: "at the show", parent: { showId: work.showId }, needs: [], entries: work.lineup },
    ...shownSets.map((set, index) => ({
      level: set.key,
      where: `at set ${index + 1}`,
      parent: { setId: set.id === null ? { ref: set.key } : set.id },
      needs: set.id === null ? [set.key] : [],
      entries: set.lineup,
    })),
    ...segmentLevels,
  ];
  for (const { level, where, parent, needs, entries } of levels) {
    for (const stored of entries) {
      // An entry that follows its defaults saves what the line shows now.
      const entry = stored.follows && !stored.absent ? { ...stored, instruments: picksOf(instrumentsAbove(work, bands, level, stored.personId)) } : stored;
      const title = `${entry.absent ? "Not" : "Also"} ${where}: ${entry.personLabel}`;
      const old = baseOf.get(entry.key);
      if (entry.id === null) {
        const lines = [
          { field: "Person", before: null, after: entry.personLabel },
          { field: "At", before: null, after: entry.absent ? "Not there" : "There" },
          ...(entry.instruments.length > 0 ? [{ field: "Instruments", before: null, after: names(entry.instruments) }] : []),
          ...(entry.sings ? [{ field: "Sings", before: null, after: "Yes" }] : []),
          ...(entry.certainty !== "CONFIRMED" ? [{ field: "How sure", before: null, after: word(entry.certainty) }] : []),
          ...(entry.memberOverride ? [{ field: "Counts as", before: null, after: countsAsWords(entry.memberOverride) }] : []),
        ];
        out.push({ key: entry.key, kind: "new", title, lines, edits: entryCreateEdits(entry.key, { ...parent, personId: personValue(entry.personId), ...createValues(entry) }, entry.instruments), needs: isNewPerson(entry.personId) ? [...needs, newPersonChangeKey(entry.personId)] : needs });
        continue;
      }
      if (!old) continue;
      if (entry.removed) {
        out.push(rowRemoval(base, entry.key, title, { field: "Person", before: old.personLabel, after: null }, { type: "LineupEntry", id: entry.id, rev: old.rev }));
        continue;
      }
      const now = valuesOf(entry);
      const was = valuesOf(old);
      // The page text and public mark of the entry's record footer (HSA-358) save in the same update.
      const page = pageUpdate(old, entry);
      const fields = { ...Object.fromEntries(Object.entries(now).filter(([name, value]) => value !== was[name])), ...page.fields };
      const idsOf = (picks: InstrumentPick[]) => picks.map((pick) => pick.instrumentId).sort((a, b) => a - b).join(",");
      const sameInstruments = idsOf(entry.instruments) === idsOf(old.instruments);
      if (Object.keys(fields).length === 0 && sameInstruments) continue;
      const lines = [
        ...diffLines([
          ["At", old.absent ? "Not there" : "There", entry.absent ? "Not there" : "There"],
          ["Instruments", names(old.instruments), names(entry.instruments)],
          ["Sings", yesNo(old.sings), yesNo(entry.sings)],
          ["How sure", word(old.certainty), word(entry.certainty)],
          ["Counts as", countsAsWords(old.memberOverride ?? null), countsAsWords(entry.memberOverride ?? null)],
        ]),
        ...page.lines,
      ];
      out.push({ key: entry.key, kind: "changed", title, lines, edits: entryUpdateEdits(entry.id, old.rev, fields, old.instruments, entry.instruments), needs: [] });
    }
  }
  return out;
}
