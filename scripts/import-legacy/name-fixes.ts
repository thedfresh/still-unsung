import { readFile } from "node:fs/promises";
import { PLACE_KINDS } from "./lists.ts";
import { duplicateFixKeys } from "./fix-source.ts";
import { pathToFileURL } from "node:url";
import { dateOf, dateParts, normalizeName, type Row } from "./rules.ts";
import type { PartialDateParts } from "../../src/lib/order/date-range.ts";

/**
 * The import's reviewed list: fixes the user approved in data grooming, for what the old data
 * cannot say or says wrong (a full name, a credit, a link, a bill, a title). Until cutover each
 * staging refresh rebuilds the data from the old site, so a fix goes into this list, never into
 * the database.
 *
 * The list itself is private. Its entries name old record IDs and repeat old notes, some private,
 * and this repository is public (CONVENTIONS section 6). The import reads it at run time from the
 * file in IMPORT_NAME_FIXES_FILE, a module that exports the constants named below with plain
 * values (Maps, arrays, strings). This module describes the shape and checks the file on load.
 */

/** An act on a bill: a band or a person, by its name in the archive. */
export interface BillAct {
  kind: "band" | "person";
  name: string;
}

/** One row of a bill as the user gave it. "show" is the show's own act (its band, or Hunter). */
export interface BillRow {
  act: string | "show";
  role: "HEADLINER" | "OPENER" | "CO_BILL" | "SET_BREAK";
}

export interface FestivalEdition {
  kind: "festival" | "benefit" | "rally" | "tribute" | "ceremony";
  /** The name as billed, when it differs from the key without its year (HSA-191). */
  name?: string;
  /** Old event IDs. */
  events: readonly number[];
  /** The edition's lineup: keys of `billActs`, in the order the source gives them. */
  bill?: readonly string[];
  certainty?: "CONFIRMED" | "PROBABLE";
}

/** HSA-412: a fix to an old venue row. The old name is a misspelling unless the list says otherwise. */
export interface VenueFix {
  name?: string;
  city?: string;
  /** Places between the town and the venue, from the outermost: a campus, then a building. They replace the old context. */
  parents?: readonly { kind: string | null; name: string; otherNames?: readonly string[] }[];
}

export interface NameFixes {
  /** CREDIT_FULL_NAMES. Old song ID → (surname as written, lower case → full name). */
  creditFullNames: ReadonlyMap<number, ReadonlyMap<string, string>>;
  /** SAME_PERSON. A name in credit text (normalized) → the name of the person it means. */
  samePerson: ReadonlyMap<string, string>;
  /** MUSICIAN_FULL_NAMES. Old musician ID → full name, for musician records with one name. */
  musicianFullNames: ReadonlyMap<number, { name: string; firstName: string; lastName: string }>;
  /** CREDIT_TEXTS. Old song ID → credit text that replaces all of the song's old credit fields. */
  creditTexts: ReadonlyMap<number, Partial<Record<"song_by" | "lyrics_by" | "music_by", string>>>;
  /** PERSON_NOTES. A person's name → a public note for that person. */
  personNotes: ReadonlyMap<string, string>;
  /** WHITEGUM_PAGES. Old song ID → a Whitegum page name under /songfile/, with an optional #part. */
  whitegumPages: ReadonlyMap<number, string>;
  /** WORK_TITLES. Old song ID → a new title; the old title and the other names stay as other names. */
  workTitles: ReadonlyMap<number, { title: string; otherNames: readonly string[]; slug: string }>;
  /** BILL_ACTS. An act as the old text names it (`actKey`) → the band or person (data-model item 124). */
  billActs: ReadonlyMap<string, BillAct>;
  /** BILL_OVERRIDES. Old event ID → its bill, in bill order; replaces what the import reads. */
  billOverrides: ReadonlyMap<number, readonly BillRow[]>;
  /** FESTIVAL_EDITIONS. An edition's key, the event name with its year → the edition: its shows take the name and kind (item 147). */
  festivalEditions: ReadonlyMap<string, FestivalEdition>;
  /** VENUE_GROUPS. An event the import takes from an old venue's context, by that name → its event name and kind. */
  venueGroups: ReadonlyMap<string, { name?: string; kind?: FestivalEdition["kind"] }>;
  /** CONTEXT_PLACES. "context|town" as the old venue row gives them → the full name of the place made from it. */
  contextPlaces: ReadonlyMap<string, string>;
  /** VENUE_FIXES. Old venue ID → a new name, town or chain of parent places (HSA-412). */
  venueFixes: ReadonlyMap<number, VenueFix>;
  /** BILLED_AS. Old event ID → how the show was billed, when only the notes say it. */
  billedAs: ReadonlyMap<number, string>;
  /** SEGMENT_FIXES. Old performance ID → fixes to its segment from the review lists. */
  segmentFixes: ReadonlyMap<number, SegmentFix>;
  /**
   * CREDIT_CITATIONS. Old song ID → a source (by its list key) that backs every credit of that
   * work, with the page or anchor as `place`. Each credit gets a citation on its `WORK_CREDIT` fact.
   */
  creditCitations: ReadonlyMap<number, CreditCitation>;
  /** SEGMENT_REFERENCES. Old performance ID → references from the segment, written as stage-talk references are (HSA-330). */
  segmentReferences: ReadonlyMap<number, readonly SegmentReference[]>;
  /** WORK_SINGERS. Old song ID → names of default singers, added to what the old data gives (HSA-330). */
  workSingers: ReadonlyMap<number, readonly string[]>;
  /** SEGMENT_VOCALS. Old performance ID → vocal entries, deduped with the old ones (HSA-330). */
  segmentVocals: ReadonlyMap<number, readonly SegmentVocal[]>;
  /** SEGMENT_LINEUP. Old performance ID → segment lineup entries with instruments (old musician and instrument IDs; HSA-330). */
  segmentLineup: ReadonlyMap<number, readonly SegmentLineupEntry[]>;
  /** WORK_OTHER_NAMES. Old song ID → names added to the work's other names, which are for search only (HSA-330). */
  workOtherNames: ReadonlyMap<number, readonly string[]>;
  /** WORK_NOTES. Old song ID → a note on the work (HSA-330). */
  workNotes: ReadonlyMap<number, { body: string; isPublic: boolean }>;
  /** DROPPED_SONGS. Old song ID → why the song makes no work. A segment of it needs SegmentFix.work (HSA-330). */
  droppedSongs: ReadonlyMap<number, string>;
  /** STAGE_TALK. Old banter ID → what its text is and the segments it becomes (review list 03). */
  stageTalk: ReadonlyMap<number, StageTalkFix>;
  /** OUTSIDE_WORKS. A short key → a work by someone else that stage talk performs or quotes. */
  outsideWorks: ReadonlyMap<string, OutsideWork>;
  /** NEW_WORKS. A short key → a Hunter work the old data has no song for (a suite part not yet found performed). */
  newWorks: ReadonlyMap<string, NewWork>;
  /** SUITE_PARTS. A suite's title → its parts in canonical order: old song IDs or keys in NEW_WORKS (review list 09). */
  suiteParts: ReadonlyMap<string, readonly SuitePartEntry[]>;
  /** ADDED_SEGMENTS. Old performance ID → segments to add next to it, such as a tease (review list 18). */
  addedSegments: ReadonlyMap<number, readonly AddedSegment[]>;
  /** INCOMPLETE_SETS. Old set ID → incomplete, by the rule's reason (true) or a given one (HSA-193). */
  incompleteSets: ReadonlyMap<number, true | "assumed" | "inferred from the tape" | "reported">;
  /** SHOW_CERTAINTY. Old event ID → the show's certainties, replacing what the old flags gave. */
  showCertainty: ReadonlyMap<number, ShowCertaintyFix>;
  /** CONTENT_TYPES. Old event ID → its content type ("Music", "Interview", "Poetry Reading"), replacing the old field. */
  contentTypes: ReadonlyMap<number, string>;
  /** SHOW_TYPES. Old event ID → its show type ("Studio Session"), replacing the old event type. */
  showTypes: ReadonlyMap<number, string>;
  /** DROPPED_EVENTS. Old event ID → why it is not imported (Hunter did not play; data-model item 85). */
  droppedEvents: ReadonlyMap<number, string>;
  /** DROPPED_SETS. Old set ID → why it is not imported. */
  droppedSets: ReadonlyMap<number, string>;
  /**
   * SHOWS_WITHOUT_HUNTER. Old event ID → why; the show is kept with Hunter absent (data-model item
   * 125) and made public (item 127), even when the old site kept it private.
   */
  showsWithoutHunter: ReadonlyMap<number, string>;
  /**
   * SHOW_GUESTS. Old event ID → guests a source reports but the setlist does not confirm (item 129,
   * HSA-211): each becomes a show-level lineup entry with its certainty.
   */
  showGuests: ReadonlyMap<number, ReadonlyArray<{ name: string; certainty: "PROBABLE" | "POSSIBLE" }>>;
  /** SET_NOTES. Old set ID → a public note, such as for a placeholder set Hunter did not play. */
  setNotes: ReadonlyMap<number, string>;
  /** SHOW_FIXES. Old event ID → a status, date parts and a public note for the show (HSA-297). */
  showFixes: ReadonlyMap<number, ShowFix>;
  /** SHOW_LABELS. Old event ID → the show's time label, such as "Early". The clock time stays. */
  showLabels: ReadonlyMap<number, string>;
  /** OLD_ADDRESSES. An address path → the old event ID whose show it forwards to. */
  oldAddresses: ReadonlyMap<string, number>;
  /** BAND_NAMES. Old band ID → the band's display name. Its slug follows it. */
  bandNames: ReadonlyMap<number, { displayName: string }>;
  /**
   * MEMBERSHIP_MONTHS. Old band ID → why. The old site needed a full date on a band membership, so
   * these bands' join and leave days are placeholders: the import keeps the year and month only.
   */
  membershipMonths: ReadonlyMap<number, string>;
  /** SET_FIXES. Old set ID → old note fields to drop and the set's type, by name. */
  setFixes: ReadonlyMap<number, SetFix>;
  /** REVIEWED_ROWS. A review list's name → (legacy ID → why): rows settled with no data change. */
  reviewedRows: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /**
   * REVIEWED_ACTIONS (HSA-329). The actions the import applies last, in order, through the shared
   * save. The file gives a list; each action is keyed by its place in it, from 1.
   */
  reviewedActions: ReadonlyMap<number, ReviewedAction>;
}

/**
 * An action on the finished data, by old IDs. `merge-show`: delete the loser show's sets with their
 * parts, then merge the loser into the survivor (every old address of both then forwards to the
 * survivor). `move-segment`: move one segment inside its set to before or after another segment of
 * the same show (neither: to the end of its set), and add a private note to it.
 */
export type ReviewedAction =
  | { kind: "merge-show"; loser: number; survivor: number }
  | { kind: "move-segment"; performance: number; before?: number; after?: number; privateNote?: string };

/**
 * A fix to one segment. `delivery`: how it was delivered. `playedCertainty`: how sure it is that it
 * was played (data-model item 126). `workCertainty`: how sure the song is, when the old "uncertain"
 * flag was about something else (item 129). `hunterAbsent`: Hunter did not play on it (item 125).
 * `refile`: move its review-list row to another list, because the note is about something else.
 * `noteIsPortion`: the public note says which part was done, so it is the portion and the segment
 * is partial (review list 04). `dropNote`: the old note field (public, private or both) makes no
 * note and no review-list row. `notePublic`: the old private note is written as a public note.
 * `privateNote`: a private curator note added to the segment. `extent`: replaces the extent the old
 * flags give. `work`: the segment is of another work (an old song ID, or a key in OUTSIDE_WORKS);
 * it is checked before the "song was not migrated" test. `playedCitation`: a citation on the
 * segment's "played" fact, to a seeded source by its list key, with a note.
 */
export interface SegmentFix {
  delivery?: "SUNG_A_CAPPELLA" | "PLAYED";
  noteIsPortion?: true;
  playedCertainty?: "PROBABLE";
  workCertainty?: "CONFIRMED";
  hunterAbsent?: true;
  refile?: "18-quotes-and-teases";
  dropNote?: "public" | "private" | "both";
  notePublic?: true;
  privateNote?: string;
  extent?: "COMPLETE" | "PARTIAL" | "FRAGMENT" | "ABORTED";
  work?: { song?: number; work?: string };
  playedCitation?: { source: string; note: string };
}

/** A citation for every credit of one work: `source` is a seeded source's list key. */
export interface CreditCitation {
  source: string;
  place?: string;
  note?: string;
}

/** A reference from a segment. Name one target: `song` (an old song ID), `work` (a key in OUTSIDE_WORKS) or `suite` (a suite's title). */
export interface SegmentReference {
  kind: "quotes" | "alludes to";
  song?: number;
  work?: string;
  suite?: string;
}

/** A vocal entry on a segment, by old musician ID. */
export interface SegmentVocal {
  musician: number;
  role: "LEAD" | "HARMONY" | "BACKING";
}

/** A lineup entry on a segment, by old musician and instrument IDs. */
export interface SegmentLineupEntry {
  musician: number;
  instruments: readonly number[];
}

type Level = "CONFIRMED" | "PROBABLE" | "POSSIBLE";

/**
 * A fix to one show. `status` and the date parts replace what the old row says, before timing,
 * order and slugs are worked out. A date part given as `null` clears it; a part left out keeps the
 * old value. A date that changes clears the old "as written" date. `publicNote` is added to the
 * show as a public note.
 */
export interface ShowFix {
  status?: "TOOK_PLACE" | "CANCELED" | "SPURIOUS" | "UNKNOWN";
  dateYear?: number | null;
  dateMonth?: number | null;
  dateDay?: number | null;
  publicNote?: string;
}

/**
 * A fix to one set. `dropNote`: drop the whole old note field, the public one, the private one or
 * both. `setType`: the set's type by name (for example "Reading").
 */
export interface SetFix {
  dropNote?: "public" | "private" | "both";
  setType?: string;
}

/**
 * A show's certainties from review list 15 (data-model item 129). The old site had one "uncertain"
 * flag for every kind of doubt; its note says which fact the doubt is about. Each field given
 * replaces the certainty the import read from the old flags.
 */
export interface ShowCertaintyFix {
  status?: Level;
  date?: Level;
  place?: Level;
}

/**
 * A stage-talk row from review list 03 (data-model items 64, 111, 128). An empty fix confirms the
 * default: one segment, Hunter speaking, the old text as the words as heard. `summary`: the old
 * text is an account of the talk, so it goes unchanged into the segment's summary. `pieces`: the
 * segments the row becomes, in order; each talk piece has one speaker.
 */
export interface StageTalkFix {
  summary?: true;
  pieces?: readonly StageTalkPiece[];
}

/**
 * One segment from a stage-talk row. `words`: the words as heard, an exact passage of the old
 * text (the import finds the passages in order and stops if one is missing), unless `given`, when
 * the user supplied words the old text only describes. `summary`: an exact passage of the old text
 * that describes the segment, kept unchanged as its summary (item 128). `speaker`: Hunter when
 * absent. `song`: an old song ID, for a song played as a fragment (a tease, item 64 a); such a
 * piece has no words. `work`: a key in OUTSIDE_WORKS, for a piece of that work recited (or `sung`)
 * by the speaker, with its `extent` (fragment when absent; item 22). `publicNote` goes on the
 * segment; `alludesTo` (an old song ID) and `quotes` (a key in OUTSIDE_WORKS) are references from it.
 */
export interface StageTalkPiece {
  words?: string;
  given?: true;
  summary?: string;
  speaker?: "audience" | { musician: number; certainty: Level };
  song?: number;
  work?: string;
  sung?: true;
  extent?: "PARTIAL" | "FRAGMENT";
  cutAtStart?: true;
  publicNote?: string;
  alludesTo?: number;
  quotes?: string;
}

/**
 * A work by someone else, made by the import because stage talk performs or quotes it and the old
 * data has no song for it. `author`: the words credit, as written. `authors`: the same for a work
 * with several writers, one person per name (HSA-330). `traditional`: no author (item 121). Give
 * one of the three.
 */
export interface OutsideWork {
  title: string;
  kind: "poem" | "song";
  author?: string;
  authors?: readonly string[];
  traditional?: true;
}

/**
 * A work the old data has no song for, such as a suite part with no performance found yet. Its
 * credits are names as written, each confirmed.
 */
export interface NewWork {
  title: string;
  words: readonly string[];
  music?: readonly string[];
}

/**
 * A segment the old data has only in a note, added just before or after a performance: a song
 * teased or quoted in passing (item 64 a), a fragment unless `extent` says otherwise. `song`: an old song ID, or
 * `work`: a key in OUTSIDE_WORKS. `by`: an old musician ID, when someone other than Hunter does
 * it. `playedCertainty`: probable when it is reported but not on the tape (item 126).
 */
export interface AddedSegment {
  where: "before" | "after";
  song?: number;
  work?: string;
  delivery?: "SUNG" | "SUNG_A_CAPPELLA" | "PLAYED";
  by?: number;
  playedCertainty?: "PROBABLE";
  /** How much was done; a fragment unless said (a medley's second song is complete). */
  extent?: "COMPLETE" | "PARTIAL" | "FRAGMENT" | "ABORTED";
  /** A public note on the added segment. */
  publicNote?: string;
  /**
   * The two run together with no break (HSA-190: a medley split in two). Before the performance,
   * the added segment runs into it; after it, the performance runs into the added segment, which
   * takes the performance's own join to whatever follows.
   */
  joined?: true;
}

/** A suite part: an old song ID, or a key in NEW_WORKS. */
export type SuitePartEntry = number | string;

/** The export name in the private file for each field. */
const EXPORTS: Record<keyof NameFixes, string> = {
  creditFullNames: "CREDIT_FULL_NAMES",
  samePerson: "SAME_PERSON",
  musicianFullNames: "MUSICIAN_FULL_NAMES",
  creditTexts: "CREDIT_TEXTS",
  personNotes: "PERSON_NOTES",
  whitegumPages: "WHITEGUM_PAGES",
  workTitles: "WORK_TITLES",
  billActs: "BILL_ACTS",
  billOverrides: "BILL_OVERRIDES",
  festivalEditions: "FESTIVAL_EDITIONS",
  venueGroups: "VENUE_GROUPS",
  contextPlaces: "CONTEXT_PLACES",
  venueFixes: "VENUE_FIXES",
  billedAs: "BILLED_AS",
  segmentFixes: "SEGMENT_FIXES",
  creditCitations: "CREDIT_CITATIONS",
  segmentReferences: "SEGMENT_REFERENCES",
  workSingers: "WORK_SINGERS",
  segmentVocals: "SEGMENT_VOCALS",
  segmentLineup: "SEGMENT_LINEUP",
  workOtherNames: "WORK_OTHER_NAMES",
  workNotes: "WORK_NOTES",
  droppedSongs: "DROPPED_SONGS",
  stageTalk: "STAGE_TALK",
  outsideWorks: "OUTSIDE_WORKS",
  newWorks: "NEW_WORKS",
  suiteParts: "SUITE_PARTS",
  addedSegments: "ADDED_SEGMENTS",
  incompleteSets: "INCOMPLETE_SETS",
  showCertainty: "SHOW_CERTAINTY",
  contentTypes: "CONTENT_TYPES",
  showTypes: "SHOW_TYPES",
  droppedEvents: "DROPPED_EVENTS",
  droppedSets: "DROPPED_SETS",
  showsWithoutHunter: "SHOWS_WITHOUT_HUNTER",
  showGuests: "SHOW_GUESTS",
  setNotes: "SET_NOTES",
  showFixes: "SHOW_FIXES",
  showLabels: "SHOW_LABELS",
  oldAddresses: "OLD_ADDRESSES",
  bandNames: "BAND_NAMES",
  membershipMonths: "MEMBERSHIP_MONTHS",
  setFixes: "SET_FIXES",
  reviewedRows: "REVIEWED_ROWS",
  reviewedActions: "REVIEWED_ACTIONS",
};

/**
 * HSA-205: which entries of the reviewed list the import used, by export name. A lookup that finds
 * an entry counts as a use (the old record it names exists); an export the import walks through
 * (festival editions, show certainties) marks each entry itself when its record is found.
 */
export type FixUse = Map<string, Set<string>>;

class TrackedMap<K, V> extends Map<K, V> {
  readonly mark: (key: K) => void;
  constructor(entries: Iterable<readonly [K, V]>, mark: (key: K) => void) {
    super(entries);
    this.mark = mark;
  }
  override get(key: K): V | undefined {
    const value = super.get(key);
    if (value !== undefined) this.mark(key);
    return value;
  }
  override has(key: K): boolean {
    const found = super.has(key);
    if (found) this.mark(key);
    return found;
  }
}

/** Read an entry without recording a use. For a lookup that only decides whether a record is made. */
export function peekFix<K, V>(map: ReadonlyMap<K, V>, key: K): V | undefined {
  return Map.prototype.get.call(map, key) as V | undefined;
}

/** The fixes with every export wrapped so that a lookup records a use in `used`. */
export function trackFixUse(fixes: NameFixes): { fixes: NameFixes; used: FixUse } {
  const used: FixUse = new Map();
  const tracked = { ...fixes } as unknown as Record<string, unknown>;
  for (const [key, name] of Object.entries(EXPORTS)) {
    const map = (fixes as unknown as Record<string, ReadonlyMap<unknown, unknown>>)[key];
    const set = new Set<string>();
    used.set(name, set);
    tracked[key] = new TrackedMap(map, (entry) => set.add(String(entry)));
  }
  return { fixes: tracked as unknown as NameFixes, used };
}

/** Record a use by hand, for an export the import walks through rather than looks up. */
export function markFixUsed(used: FixUse, exportName: string, key: string | number): void {
  used.get(exportName)?.add(String(key));
}

/** "EXPORT key" for every entry the import never used. REVIEWED_ROWS entries are "list legacyId". */
export function unmatchedFixes(fixes: NameFixes, used: FixUse): string[] {
  const out: string[] = [];
  for (const [key, name] of Object.entries(EXPORTS)) {
    const map = (fixes as unknown as Record<string, ReadonlyMap<unknown, unknown>>)[key];
    const set = used.get(name) ?? new Set<string>();
    if (key === "reviewedRows") {
      for (const [list, rows] of map as ReadonlyMap<string, ReadonlyMap<string, string>>) {
        for (const legacyId of rows.keys()) if (!set.has(`${list} ${legacyId}`)) out.push(`${name} ${list} ${legacyId}`);
      }
      continue;
    }
    for (const entry of map.keys()) if (!set.has(String(entry))) out.push(`${name} ${String(entry)}`);
  }
  return out;
}

/** A list with no fixes: each field empty. */
export function noNameFixes(): NameFixes {
  return Object.fromEntries(Object.keys(EXPORTS).map((key) => [key, new Map()])) as unknown as NameFixes;
}

/**
 * Builds the fixes from a module's exports. A missing export is an empty list. Exports this code
 * does not read are passed to `ignored` (the list can be ahead of the code: a pull request adds both).
 */
export function nameFixesFrom(module: Record<string, unknown>, ignored: (names: string[]) => void = () => {}): NameFixes {
  const fixes = noNameFixes() as unknown as Record<string, unknown>;
  for (const [key, name] of Object.entries(EXPORTS)) {
    const value = module[name];
    if (value === undefined) continue;
    if (key === "reviewedActions") {
      if (!Array.isArray(value)) throw new Error(`The reviewed list's ${name} is not an array.`);
      fixes[key] = new Map(value.map((action, index) => [index + 1, action]));
      continue;
    }
    if (!(value instanceof Map)) throw new Error(`The reviewed list's ${name} is not a Map.`);
    fixes[key] = value;
  }
  const unknown = Object.keys(module).filter((name) => name !== "default" && !Object.values(EXPORTS).includes(name));
  if (unknown.length > 0) ignored(unknown);
  return fixes as unknown as NameFixes;
}

/** An act's key in `billActs`: normalized, without a leading "the", without a trailing period. */
export function actKey(text: string): string {
  return normalizeName(text).replace(/^the\s+/, "").replace(/[.\s]+$/, "");
}

/** Mistakes in the list that would make the import skip or misread a fix. Empty when it is sound. */
export function checkNameFixes(fixes: NameFixes): string[] {
  const problems: string[] = [];
  for (const [songId, names] of fixes.creditFullNames) {
    for (const [word, full] of names) {
      if (!/^[a-z0-9]+$/.test(word)) problems.push(`CREDIT_FULL_NAMES ${songId}: "${word}" is not one lower-case word`);
      if (!full.includes(" ")) problems.push(`CREDIT_FULL_NAMES ${songId}: "${full}" is not a full name`);
    }
  }
  for (const key of fixes.samePerson.keys()) {
    if (normalizeName(key) !== key) problems.push(`SAME_PERSON: "${key}" is not normalized`);
  }
  for (const [id, fix] of fixes.musicianFullNames) {
    if (fix.name !== `${fix.firstName} ${fix.lastName}`) problems.push(`MUSICIAN_FULL_NAMES ${id}: name and its parts differ`);
  }
  for (const key of fixes.billActs.keys()) {
    if (actKey(key) !== key) problems.push(`BILL_ACTS: "${key}" is not written as actKey writes it`);
  }
  const acts = [
    ...[...fixes.billOverrides.values()].flat().map((row) => row.act).filter((act) => act !== "show"),
    ...[...fixes.festivalEditions.values()].flatMap((edition) => edition.bill ?? []),
  ];
  for (const act of new Set(acts)) {
    if (!fixes.billActs.has(act)) problems.push(`"${act}" is on a bill but not in BILL_ACTS`);
  }
  for (const [id, fix] of fixes.venueFixes) {
    if (fix.name === undefined && fix.city === undefined && !fix.parents?.length) problems.push(`VENUE_FIXES ${id}: no name, town or parents`);
    if (fix.name !== undefined && !fix.name.trim()) problems.push(`VENUE_FIXES ${id}: the name is blank`);
    if (fix.city !== undefined && !fix.city.trim()) problems.push(`VENUE_FIXES ${id}: the town is blank`);
    if (fix.parents?.length === 0) problems.push(`VENUE_FIXES ${id}: parents is empty (leave it out to keep the old context)`);
    for (const parent of fix.parents ?? []) {
      if (!parent.name.trim()) problems.push(`VENUE_FIXES ${id}: a parent has no name`);
      if (parent.otherNames?.some((other) => !other.trim())) problems.push(`VENUE_FIXES ${id}: "${parent.name}" has a blank other name`);
      if (parent.kind !== null && !PLACE_KINDS.includes(parent.kind)) problems.push(`VENUE_FIXES ${id}: "${parent.kind}" is not a place kind`);
    }
  }
  for (const [id, fix] of fixes.stageTalk) {
    if (fix.summary && fix.pieces) problems.push(`STAGE_TALK ${id}: both summary and pieces`);
    if (fix.pieces?.length === 0) problems.push(`STAGE_TALK ${id}: pieces is empty`);
    fix.pieces?.forEach((piece, index) => {
      const at = `STAGE_TALK ${id} piece ${index + 1}`;
      const kinds = [piece.words, piece.summary, piece.song].filter((value) => value !== undefined).length;
      if (kinds !== 1) problems.push(`${at}: needs one of words, summary or a song`);
      if (piece.given && piece.words === undefined) problems.push(`${at}: "given" without words`);
      if (piece.song !== undefined && (piece.speaker || piece.cutAtStart || piece.work)) problems.push(`${at}: a played song has no speaker, cut start or work`);
      if ((piece.sung || piece.extent) && piece.work === undefined) problems.push(`${at}: "sung" or "extent" without a work`);
      for (const key of [piece.work, piece.quotes]) {
        if (key !== undefined && !fixes.outsideWorks.has(key)) problems.push(`${at}: "${key}" is not in OUTSIDE_WORKS`);
      }
    });
  }
  for (const [key, work] of fixes.outsideWorks) {
    const given = [Boolean(work.author), (work.authors?.length ?? 0) > 0, Boolean(work.traditional)].filter(Boolean).length;
    if (given !== 1) problems.push(`OUTSIDE_WORKS ${key}: needs one of author, authors or "traditional"`);
    if (work.authors?.some((name) => name.trim() === "")) problems.push(`OUTSIDE_WORKS ${key}: an author name is empty`);
  }
  for (const [id, references] of fixes.segmentReferences) {
    references.forEach((reference, index) => {
      const at = `SEGMENT_REFERENCES ${id} reference ${index + 1}`;
      if (!["quotes", "alludes to"].includes(reference.kind)) problems.push(`${at}: kind is "${reference.kind}"`);
      if ([reference.song, reference.work, reference.suite].filter((value) => value !== undefined).length !== 1) problems.push(`${at}: needs one of song, work or suite`);
      if (reference.work !== undefined && !fixes.outsideWorks.has(reference.work)) problems.push(`${at}: "${reference.work}" is not in OUTSIDE_WORKS`);
    });
  }
  for (const [id, names] of fixes.workSingers) if (names.some((name) => name.trim() === "")) problems.push(`WORK_SINGERS ${id}: a name is empty`);
  for (const [id, names] of fixes.workOtherNames) if (names.some((name) => name.trim() === "")) problems.push(`WORK_OTHER_NAMES ${id}: a name is empty`);
  for (const [id, vocals] of fixes.segmentVocals) {
    for (const vocal of vocals) if (!["LEAD", "HARMONY", "BACKING"].includes(vocal.role)) problems.push(`SEGMENT_VOCALS ${id}: role is "${vocal.role}"`);
  }
  for (const [id, entries] of fixes.segmentLineup) {
    for (const entry of entries) if (entry.instruments.length === 0) problems.push(`SEGMENT_LINEUP ${id}: musician ${entry.musician} has no instruments`);
  }
  for (const [id, note] of fixes.workNotes) if (note.body.trim() === "") problems.push(`WORK_NOTES ${id}: the note is empty`);
  for (const [id, why] of fixes.droppedSongs) if (why.trim() === "") problems.push(`DROPPED_SONGS ${id}: the reason is empty`);
  for (const [id, fix] of fixes.segmentFixes) {
    if (fix.dropNote !== undefined && !["public", "private", "both"].includes(fix.dropNote)) problems.push(`SEGMENT_FIXES ${id}: dropNote is "${fix.dropNote}"`);
    if (fix.extent !== undefined && !["COMPLETE", "PARTIAL", "FRAGMENT", "ABORTED"].includes(fix.extent)) problems.push(`SEGMENT_FIXES ${id}: extent is "${fix.extent}"`);
    if (fix.privateNote !== undefined && fix.privateNote.trim() === "") problems.push(`SEGMENT_FIXES ${id}: the private note is empty`);
    if (fix.work !== undefined) {
      if ((fix.work.song === undefined) === (fix.work.work === undefined)) problems.push(`SEGMENT_FIXES ${id}: work needs a song or a work, not both`);
      if (fix.work.work !== undefined && !fixes.outsideWorks.has(fix.work.work)) problems.push(`SEGMENT_FIXES ${id}: "${fix.work.work}" is not in OUTSIDE_WORKS`);
    }
    if (fix.playedCitation !== undefined && (fix.playedCitation.source.trim() === "" || fix.playedCitation.note.trim() === "")) problems.push(`SEGMENT_FIXES ${id}: playedCitation needs a source and a note`);
    if (fix.notePublic && (fix.dropNote === "private" || fix.dropNote === "both")) problems.push(`SEGMENT_FIXES ${id}: notePublic with the private note dropped`);
  }
  for (const [id, citation] of fixes.creditCitations) {
    if (citation.source.trim() === "") problems.push(`CREDIT_CITATIONS ${id}: the source is empty`);
  }
  for (const [id, added] of fixes.addedSegments) {
    added.forEach((segment, index) => {
      if ((segment.song === undefined) === (segment.work === undefined)) problems.push(`ADDED_SEGMENTS ${id} segment ${index + 1}: needs a song or a work, not both`);
      if (segment.work !== undefined && !fixes.outsideWorks.has(segment.work)) problems.push(`ADDED_SEGMENTS ${id} segment ${index + 1}: "${segment.work}" is not in OUTSIDE_WORKS`);
      if (segment.publicNote !== undefined && segment.publicNote.trim() === "") problems.push(`ADDED_SEGMENTS ${id} segment ${index + 1}: the public note is empty`);
    });
  }
  const statuses = ["TOOK_PLACE", "CANCELED", "SPURIOUS", "UNKNOWN"];
  for (const [id, fix] of fixes.showFixes) {
    if (fix.status !== undefined && !statuses.includes(fix.status)) problems.push(`SHOW_FIXES ${id}: "${fix.status}" is not a show status`);
    if (fix.dateMonth != null && !(fix.dateMonth >= 1 && fix.dateMonth <= 12)) problems.push(`SHOW_FIXES ${id}: month ${fix.dateMonth} is not 1 to 12`);
    if (fix.dateDay != null && !(fix.dateDay >= 1 && fix.dateDay <= 31)) problems.push(`SHOW_FIXES ${id}: day ${fix.dateDay} is not 1 to 31`);
    if (fix.publicNote !== undefined && fix.publicNote.trim() === "") problems.push(`SHOW_FIXES ${id}: the public note is empty`);
  }
  for (const [id, label] of fixes.showLabels) if (label.trim() === "") problems.push(`SHOW_LABELS ${id}: the label is empty`);
  for (const path of fixes.oldAddresses.keys()) if (!path.startsWith("/")) problems.push(`OLD_ADDRESSES: "${path}" does not start with "/"`);
  for (const [id, band] of fixes.bandNames) if (band.displayName.trim() === "") problems.push(`BAND_NAMES ${id}: the display name is empty`);
  for (const [id, why] of fixes.membershipMonths) if (why.trim() === "") problems.push(`MEMBERSHIP_MONTHS ${id}: the reason is empty`);
  for (const [id, fix] of fixes.setFixes) {
    if (fix.dropNote !== undefined && !["public", "private", "both"].includes(fix.dropNote)) problems.push(`SET_FIXES ${id}: dropNote is "${fix.dropNote}"`);
    if (fix.setType !== undefined && fix.setType.trim() === "") problems.push(`SET_FIXES ${id}: the set type is empty`);
  }
  for (const [key, work] of fixes.newWorks) {
    if (work.words.length === 0) problems.push(`NEW_WORKS ${key}: needs a words credit`);
  }
  for (const [index, action] of fixes.reviewedActions) {
    const at = `REVIEWED_ACTIONS ${index}`;
    if (action.kind === "merge-show") {
      if (action.loser === action.survivor) problems.push(`${at}: the loser and the survivor are the same show`);
    } else if (action.kind === "move-segment") {
      if (action.before !== undefined && action.after !== undefined) problems.push(`${at}: use before or after, not both`);
      if (action.privateNote !== undefined && action.privateNote.trim() === "") problems.push(`${at}: the private note is empty`);
    } else {
      problems.push(`${at}: kind is "${(action as { kind: string }).kind}"`);
    }
  }
  for (const [suite, parts] of fixes.suiteParts) {
    if (new Set(parts).size !== parts.length) problems.push(`SUITE_PARTS ${suite}: a part is listed twice`);
    for (const part of parts) {
      if (typeof part === "string" && !fixes.newWorks.has(part)) problems.push(`SUITE_PARTS ${suite}: "${part}" is not in NEW_WORKS`);
    }
  }
  return problems;
}

/** Reads and checks the private list. Throws when the file is missing or unsound. */
export async function loadNameFixes(file: string): Promise<NameFixes> {
  const fixes = nameFixesFrom((await import(pathToFileURL(file).href)) as Record<string, unknown>, (names) =>
    console.warn(`The reviewed list exports names this import does not read yet: ${names.join(", ")}.`),
  );
  // A key listed twice in one map is lost when the list loads, so the source text is checked too.
  const problems = [...checkNameFixes(fixes), ...duplicateFixKeys(await readFile(file, "utf8"), file)];
  if (problems.length > 0) throw new Error(`The reviewed list (${file}) has mistakes:\n- ${problems.join("\n- ")}`);
  return fixes;
}

/** The full name the user gave for a surname-only credit name, or undefined. `legacyId` is "songs:<id>:<field>". */
export function creditFullName(fixes: NameFixes, legacyId: string, word: string): string | undefined {
  const songId = Number(/^songs:(\d+):/.exec(legacyId)?.[1]);
  return fixes.creditFullNames.get(songId)?.get(word);
}

/**
 * The join and leave dates of an old band membership (a `band_musicians` row), as date parts. The
 * one read of these dates: the band members, the derived show lineups and the stress test all call
 * it. For a band in MEMBERSHIP_MONTHS the day is dropped (year and month kept); a date with no
 * month stays as it is.
 */
export function membershipDates(fixes: NameFixes, row: Row): { joined: PartialDateParts; left: PartialDateParts } {
  const joined = dateParts(dateOf(row, "joined_date"));
  const left = dateParts(dateOf(row, "left_date"));
  if (!fixes.membershipMonths.has(Number(row.band_id))) return { joined, left };
  const toMonth = (date: PartialDateParts): PartialDateParts => (date.month === null ? date : { ...date, day: null });
  return { joined: toMonth(joined), left: toMonth(left) };
}
