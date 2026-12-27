/** What the show editor page reads, as plain values for the editor. Types only. */
import type { PanelFields } from "@/lib/records/edit-types";
import type { InstrumentPick } from "@/lib/records/instrument-edits";
import type { DraftPanel, PanelFacts } from "@/lib/records/record-panel";
import type { LegacyPart } from "./legacy-view";
import type { TapeWantChoice, TapeWantShowFacts } from "./tapes-wanted";

export interface EditChoice {
  id: number;
  label: string;
}

/** A segment as the editor reads it. Its page text and public mark (item 144) are the `PanelFields`. */
export interface EditSegment extends PanelFields {
  id: number;
  rev: number;
  /** The old app's ID, for the agent's reads. Null for a segment with none. */
  legacyId?: string | null;
  sortKey: string;
  /** The position as shown: "1", "2". A set is a flat list (item 148). */
  number: string;
  workId: number | null;
  workTitle: string | null;
  delivery: string | null;
  extent: string;
  joinsNext: boolean;
  portionNote: string | null;
  summary: string | null;
  /** The work's default delivery, to tell what differs from it. */
  workDefaultDelivery: string | null;
  cutAtStart: boolean;
  cutAtEnd: boolean;
  hasGaps: boolean;
  /** The facts the opened row sets beside the work, delivery and extent (HSA-229). */
  details: EditSegmentDetails;
  /** The segment's own lineup entries: who is not on this song, and its guests. */
  lineup: EditLineupEntry[];
  /** Every vocal entry of the song: of the whole row, of one passage, or of a described part (HSA-353). */
  vocals: EditVocal[];
  /** HSA-372: the passages covered in the order sung, the variants it ticks, and its renditions. */
  portion: EditPortionEntry[];
  variantTicks: EditVariantTick[];
  renditions: EditRendition[];
  /** Every record that hangs from the segment. A delete of the segment deletes them too. */
  attached: EditAttached[];
}

/**
 * The segment's other facts: how sure, where its words and tune come from, its versions, who
 * delivered it, and its words. A null person who delivered it is the default: Robert Hunter.
 */
export interface EditSegmentDetails {
  playedCertainty: string;
  workCertainty: string;
  wordsFrom: EditChoice | null;
  wordsFromCertainty: string;
  tuneFrom: EditChoice | null;
  tuneFromCertainty: string;
  wordsVersion: EditChoice | null;
  tuneVersion: EditChoice | null;
  deliveredBy: EditChoice | null;
  deliveredByCertainty: string;
  /** PRIVATE: the words as heard, verbatim. */
  wordsAsHeard: string | null;
  transcribedBy: EditChoice | null;
  wordsPublic: boolean;
  /** The talk shows in the Complete view's Stage talk (item 216). */
  onShowPage: boolean;
}

/** One version of a work, for the opened row's version choices. */
export interface EditVersion {
  id: number;
  workId: number;
  label: string;
  /** WORDS or TUNE. */
  versionOf: string;
}

/**
 * What the opened row reads of its words version (HSA-372): the variants a row may tick, and the
 * passage at each place, in order, for "Fill in from the words version".
 */
export interface EditVersionLyrics {
  variants: EditChoice[];
  places: EditChoice[];
}

/** One record that hangs from a segment: a delete of the segment deletes it in the same save. */
export interface EditAttached {
  /** The record type, as the shared save names it. */
  type: string;
  id: number;
  /** The version, for a type that has one (every type here but NoteAttachment). */
  rev?: number;
}

/**
 * HSA-372: one passage a row covered, in the order sung (`PortionEntry`). Its page text and public
 * mark are the `PanelFields`, for the footer of its ⋯ panel.
 */
export interface EditPortionEntry extends Partial<PanelFields> {
  id: number;
  rev: number;
  position: number;
  passage: EditChoice;
  /** Item 190: sung, but the recording does not let you hear it. */
  notHeard: boolean;
}

/** HSA-372: one variant a row ticks (`SegmentVariant`): a variant of the row's words version (rule 28). */
export interface EditVariantTick {
  id: number;
  rev: number;
  variant: EditChoice;
}

/** A person or a band, for "first known from" (item 100: one or the other). */
export interface EditKnownFrom extends EditChoice {
  kind: "person" | "band";
}

/**
 * HSA-372: a change in this row only (`Rendition`). The description is needed (rule 30); the rest is
 * optional: the passage, which time (an entry of the passages covered), how, the words as sung
 * (PRIVATE), first known from, and the origin with how sure.
 */
export interface EditRendition extends Partial<PanelFields> {
  id: number;
  rev: number;
  description: string;
  passage: EditChoice | null;
  portionEntryId: number | null;
  change: string | null;
  wording: string;
  firstKnownFrom: EditKnownFrom | null;
  origin: EditChoice | null;
  originCertainty: string;
}

/**
 * HSA-368: the lyric records of a segment, each with the `id` and `rev` an update or a delete
 * takes: the passages covered in order (`PortionEntry`), the variants it ticks
 * (`SegmentVariant`) and its renditions. The agent's `get_record` gives them; private wording too.
 */
export interface SegmentLyricRecords {
  portion: Array<{ id: number; rev: number; position: number; passageId: number; passage: string; notHeard: boolean }>;
  variants: Array<{ id: number; rev: number; variantId: number; variant: string }>;
  renditions: Array<{
    id: number;
    rev: number;
    passageId: number | null;
    passage: string | null;
    portionEntryId: number | null;
    change: string | null;
    description: string | null;
    wording: string | null;
    firstKnownFromId: number | null;
    firstKnownFromBandId: number | null;
    originId: number | null;
    originCertainty: string;
  }>;
}

/** A member of a band on the show's date, for the lineup section. Read-only: the band editor owns it. */
export interface EditLineupMember {
  personId: number;
  name: string;
  /** The instruments of the band entry, else the person's defaults. */
  instruments: string[];
  /** The same instruments by ID: what a member's own entry at a show starts from (HSA-354). */
  instrumentIds: number[];
}

/** A band whose members the editor shows: the show's band and each set's band. */
export interface EditLineupBand {
  id: number;
  label: string;
  members: EditLineupMember[];
}

/**
 * An exception entry on a show or a set: a person who is absent, or a guest. Its page text and
 * public mark (HSA-358) are the `PanelFields`; the read sets them, an invented test entry may not.
 */
export interface EditLineupEntry extends Partial<PanelFields> {
  id: number;
  rev: number;
  personId: number;
  personName: string;
  absent: boolean;
  sings: boolean;
  certainty: string;
  instruments: InstrumentPick[];
  /** The hand override of member or guest, when one is stored. */
  memberOverride?: string | null;
}

/** A vocal entry of a segment. A null person is a singer who is not known: not Hunter, not known. */
export interface EditVocal extends Partial<PanelFields> {
  id: number;
  rev: number;
  personId: number | null;
  personName: string | null;
  /** LEAD, HARMONY or BACKING. */
  role: string;
  /** Item 83: this singer's own delivery; null is the row's delivery. */
  delivery: string | null;
  /** The scope: a passage of the work, else a short description; both null for the whole row. */
  passage: EditChoice | null;
  scopeNote: string | null;
}

/** One passage of a work, for a singer's scope (HSA-353) and the passages covered (HSA-372). */
export interface EditPassage extends EditChoice {
  workId: number;
  /** VERSE, CHORUS, REFRAIN, BRIDGE or OTHER; null when not set. */
  role?: string | null;
}

/**
 * What the opened row reads of its work (HSA-394): the passages a singer sings or a row covers,
 * and the labels of the work's motifs. A motif is not offered, but a new passage must not take its
 * label (rule 34).
 */
export interface EditWorkPassages {
  passages: EditPassage[];
  motifs: Array<{ label: string; role: string | null }>;
}

/** A set as the editor reads it. Its page text and public mark (item 144) are the `PanelFields`. */
export interface EditSet extends PanelFields {
  id: number;
  rev: number;
  /** The old app's ID, for the agent's reads. Null for a set with none. */
  legacyId?: string | null;
  position: number;
  setTypeId: number;
  setTypeName: string;
  /** The set's own band, when it differs from the show's. */
  band: EditChoice | null;
  /** Why the setlist is incomplete, or null when nothing is claimed. */
  incompleteReasonId: number | null;
  /** In order. */
  segments: EditSegment[];
  /** The people absent from the whole set, and its guests. */
  lineup: EditLineupEntry[];
}

/** A bill row as the editor reads it, with its page text and public mark (HSA-358). */
export interface EditBillEntry extends Partial<PanelFields> {
  id: number;
  rev: number;
  position: number;
  role: string;
  certainty: string;
  /** The act: a band or a person, by ID. */
  actBandId: number | null;
  actPersonId: number | null;
  /** The act's name. */
  actName: string;
  /** The admin page of the act (a band or a person), or null. */
  actHref: string | null;
}

/**
 * A recording of the show (HSA-360), with every field the show editor edits. Its page text and
 * public mark are the `PanelFields`; its notes, mentions and outside IDs are in its panel `rec-<id>`.
 */
export interface EditRecording extends PanelFields {
  id: number;
  rev: number;
  recordingTypeId: number | null;
  taper: EditChoice | null;
  lengthMinutes: number | null;
  inCirculation: boolean;
  featured: boolean;
  featuredText: string | null;
  /** The source as the uploader wrote it. */
  source: string | null;
  recommended: boolean;
  showPlayer: boolean;
  /** Where each citation that names this recording is, one entry per citation: a delete waits while any stays. */
  citedAt: string[];
  /** How many saved changes name this recording as their evidence: a delete waits while any does. */
  evidenceOf: number;
}

/** The record panel of the show, a set or a segment: what the draft edits, and what it only shows. */
export interface EditPanel extends DraftPanel {
  facts: PanelFacts;
}

export interface EditPlace {
  id: number;
  label: string;
  /** The place's names, in position order. */
  names: EditChoice[];
  /** The name the curator marked as the main name (item 194); null for none: the latest is the main name. */
  mainNameId: number | null;
}

/** The show's own facts that the editor sets beside the date, place and band (S8). */
export interface EditShowFacts {
  /** The end of a date range; all null when the date is not a range. */
  endYear: number | null;
  endMonth: number | null;
  endDay: number | null;
  dateCertainty: string;
  /** Item 95: the label as the source states it ("Early", "Late"). */
  timeLabel: string | null;
  /** Item 95 (amended): "20:30", or "24:00" for midnight at the end of the date; null with none. */
  scheduledTime: string | null;
  scheduledTimeCertainty: string;
  orderOnDate: number | null;
  showTypeId: number;
  /** The show's public mark (item 47), read through the visibility module. */
  publicMark: boolean;
  /** The show's page text (item 144): Markdown, empty for none. */
  pageText: string;
  /** Item 65: how sure we are of Hunter's participation, whether he performed or not. */
  hunterCertainty: string;
  /** How sure we are of the place, and of the status. */
  placeCertainty: string;
  statusCertainty: string;
  /** Item 147: the event the show was part of, and its kind; there is no event record. */
  eventName: string | null;
  eventKindId: number | null;
}

export interface ShowEditData {
  id: number;
  rev: number;
  title: string;
  /** The stored slug, null when the show has none: with the ID, the reference an agent's tools take. */
  slug: string | null;
  /** The colour classes of the show's own band (`bandStripeClass`): the stripe of the record header. */
  stripe: string;
  /** The theme class of the show's own band (`bandThemeClass`): the colour of the list card's header (HSA-533). */
  theme: string;
  year: number | null;
  month: number | null;
  day: number | null;
  dateAsWritten: string | null;
  facts: EditShowFacts;
  /** The show types to pick from. */
  showTypes: EditChoice[];
  /** The event kinds to pick from (festival, benefit …). */
  eventKinds: EditChoice[];
  /** Robert Hunter's person record, found by his key; null when the archive has none. */
  hunter: EditChoice | null;
  place: EditPlace | null;
  placeNameId: number | null;
  billedAs: string | null;
  band: EditChoice | null;
  status: string;
  bill: EditBillEntry[];
  /** The show-level lineup entries: who is absent from the show, and its guests. */
  lineup: EditLineupEntry[];
  /** The members of the show's band and of each set's band, on the show's stored date. */
  lineupBands: EditLineupBand[];
  /** The instruments a lineup entry can pick. */
  instruments: EditChoice[];
  sets: EditSet[];
  /** The record panel of the show (`show`), of each set (`set-<id>`) and of each segment (`seg-<id>`). */
  panels: Record<string, EditPanel>;
  /** The kinds a mention can have ("mentions", "quotes"…). */
  referenceKinds: EditChoice[];
  /** The show's recordings, oldest first: what a citation can name as its recording (HSA-355). */
  recordings: EditChoice[];
  /** The show's recordings with every field, oldest first, for the Recordings section (HSA-360). */
  recordingRows: EditRecording[];
  /** The passages of the rows' works (id, work, label), to find a passage that saved with a partial save (HSA-372). */
  workPassageRows?: Array<{ id: number; workId: number; label: string }>;
  /** The recording types to pick from (AUD, SBD …). */
  recordingTypes: EditChoice[];
  /** The systems an outside ID can name (HSA-360). */
  linkSystems: EditChoice[];
  setTypes: EditChoice[];
  incompleteReasons: EditChoice[];
  /** The kind a new work starts with: "Song" when the list has it, else the first kind. */
  defaultWorkKindId: number | null;
  /** The public page of the show, when it has one. */
  publicHref: string | null;
  /** The old site's data for the show, read-only; null when it has none. */
  legacy: LegacyPart[] | null;
  /** HSA-628: the show's stored entry for "Tapes we're looking for"; null when it has none (Automatic, no note, not marked). */
  tapeWant?: EditTapeWant | null;
  /** HSA-628: what the tapes rule reads of the stored show, for the line that says what Automatic does now. */
  tapeWantFacts?: TapeWantShowFacts;
}

/** HSA-628: a show's entry for "Tapes we're looking for" (`ShowTapeWant`), as stored. */
export interface EditTapeWant {
  id: number;
  rev: number;
  choice: TapeWantChoice;
  /** PRIVATE: why the curator made a manual choice. */
  reason: string | null;
  /** PUBLIC: Markdown, under the show's row on the tapes page. */
  note: string | null;
  /** HSA-646: "A tape is known to exist": the show is in the page's section "Tapes we know exist". */
  tapeKnown: boolean;
}
