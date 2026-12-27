/**
 * The shape of a public show, as the public read layer returns it. Every value is safe to show:
 * the layer never selects a private field, so none of them can be in these types.
 */
import type { DateParts } from "@/lib/data/wording/dates";
import type { GuestPlace } from "@/lib/data/wording/show-page";
import type { SourcesBoxLine } from "@/lib/shows/sources-box";

export type PublicCertainty = "CONFIRMED" | "PROBABLE" | "POSSIBLE" | "UNKNOWN";
export type PublicDelivery = "SUNG" | "SUNG_A_CAPPELLA" | "PLAYED" | "SPOKEN" | "RECORDING_PLAYED";
export type PublicExtent = "COMPLETE" | "PARTIAL" | "FRAGMENT" | "ABORTED";

/** A public note: Markdown text. */
export interface PublicNote {
  id: number;
  body: string;
}

/** One person in a lineup: a band member, a guest or an absent member. */
export interface PublicLineupLine {
  id: number;
  name: string;
  /** The address of the person's page, when the person is public and has a slug. */
  personSlug?: string | null;
  /** True for Robert Hunter: the Performance notes never give him a card. */
  isHunter?: boolean;
  instruments: string[];
  role: "member" | "guest" | "absent";
  certainty: PublicCertainty;
  /** The person's ID. Who played uses it to join one person's entries; the database read sets it. */
  personId?: number;
  /** Where a guest played when it is not the whole show; set by Who played (`whoPlayed`), never by the database read. */
  where?: GuestPlace[];
}

/** A singer other than the work's default singer (a vocal entry). */
export interface PublicVocal {
  id: number;
  /** Null when the singer is not known, or not public. */
  name: string | null;
  /** The address of the singer's page, when the singer is public and has a slug. */
  personSlug: string | null;
  /** True when the singer is Robert Hunter: his songs keep the plain title colour. */
  isHunter: boolean;
  role: "LEAD" | "HARMONY" | "BACKING";
  /** True when the entry is a lead of the whole row (`isSongLead`): the song's singer. */
  songLead: boolean;
  /** The part the entry covers, in words ("lead on the bridge"). Null for an entry of the whole row. */
  partWords: string | null;
}

/** A lead singer named by the work's default singer, not by a vocal entry. */
export interface PublicSinger {
  name: string;
  personSlug: string | null;
  /** True for Hunter: named only beside another lead, never alone (HSA-301, HSA-459). */
  isHunter?: boolean;
}

export interface PublicSegment {
  id: number;
  /** The ID of the work, only when the work is public. Counting uses it ("once per show"). */
  workId: number | null;
  /** The work's title. Null when the segment has no work, or when the work is not public. */
  workTitle: string | null;
  /** The work's slug, for the link to its song page. Null when the work is not public or has none. */
  workSlug: string | null;
  workIsHidden: boolean;
  workCertainty: PublicCertainty;
  /** False when the work's kind is not counted by default (an interview, a poem). */
  workCounts: boolean;
  delivery: PublicDelivery | null;
  /** The work's default delivery, for a segment with none of its own. Null when the work is not public. */
  workDefaultDelivery: PublicDelivery | null;
  extent: PublicExtent;
  /**
   * How the segment counts, from the counting module: "played" (a counted play), "fragment",
   * "aborted" or "soundcheck" (heard, never a play), or null (talk, a recording played).
   */
  counting: "played" | "fragment" | "aborted" | "soundcheck" | null;
  portionNote: string | null;
  playedCertainty: PublicCertainty;
  cutAtStart: boolean;
  cutAtEnd: boolean;
  hasGaps: boolean;
  /** "To the tune of": the work the tune comes from. Title null when that work is not public. */
  tuneFrom: { title: string | null; certainty: PublicCertainty } | null;
  /** The segment runs into the next public segment (the chain stays true across a hidden one). */
  joinsNext: boolean;
  /** The public one-line summary. */
  summary: string | null;
  /** The talk shows in the Complete view's Stage talk (item 216; `shownTalk`). */
  onShowPage: boolean;
  deliveredBy: string | null;
  /** Hunter himself delivered it: stage talk names him "Hunter". */
  deliveredByHunter: boolean;
  /** A person who is not public delivered it: no one is named, and Hunter is not assumed. */
  deliveredByHidden: boolean;
  deliveredByCertainty: PublicCertainty;
  vocals: PublicVocal[];
  /**
   * The lead singers the one singer rule names when the segment has no vocal entry, apart from
   * Hunter: the work's default singers who are in the lineup (`singersOf`). Empty when a vocal
   * entry names the singer, or when Hunter sang.
   */
  derivedSingers: PublicSinger[];
  /** Guests and absent members for this segment only. */
  lineup: PublicLineupLine[];
  /** Hunter sat out this segment. From the counting module (`hunterSatOutIds`), which also sees private entries. */
  hunterSatOut: boolean;
  notes: PublicNote[];
}

export interface PublicSet {
  id: number;
  label: string;
  /** The band of this set, only when it differs from the show's band. */
  band: string | null;
  /** Guests and absent members for this set only. */
  lineup: PublicLineupLine[];
  /** Hunter sat out this whole set. From the counting module (`hunterSatOutIds`). */
  hunterSatOut: boolean;
  notes: PublicNote[];
  segments: PublicSegment[];
  /** Why the setlist of this set is incomplete (item 97), as the list names it. Null: nothing is claimed. */
  incompleteReason: string | null;
}

export interface PublicBillLine {
  id: number;
  /** "headliner", "opener" or "co-bill". */
  role: string;
  name: string;
  certainty: PublicCertainty;
}

export interface PublicRecordingLink {
  label: string;
  /** An https address built from the link system's template. */
  url: string;
}

export interface PublicRecording {
  id: number;
  type: string | null;
  taper: string | null;
  lengthMinutes: number | null;
  inCirculation: boolean;
  /** The outside links: the main archive item reads as its name. The 24-bit copy is held back (2026-12-09). */
  links: PublicRecordingLink[];
}

/** The date parts of a show, as the wording module reads them, with the certainty narrowed. */
export type PublicDateParts = Omit<DateParts, "dateCertainty"> & { dateCertainty: PublicCertainty };

/**
 * What kind of evidence one citation is, and nothing more: never its excerpt, its note, its
 * place or the contributor's name. The sources line is worked out from these.
 */
export interface PublicCitationKind {
  /** The source's kind ("poster", "tape list"), or "" for a public source with no kind. Null when the citation names no public source. */
  sourceKind: string | null;
  /** The recording's type, or "" for a public recording with no type. Null when it names no public recording. */
  recordingType: string | null;
  /** The citation names a contributor (for a recording: "I listened"). */
  hasContributor: boolean;
  /** The public source's title, for the Sources and credits card. Null when it names no public source. */
  sourceTitle: string | null;
  /** The contributor's name, only when the person is public: the credit on the Sources and credits card. */
  contributor: string | null;
}

/** What only the Verbose and Sources views read: the kinds of evidence, "Written about" and "Mentioned in" (HSA-634). */
export interface PublicShowEvidence {
  citations: PublicCitationKind[];
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
}

/** A public source that points at the show ("main subject", "mentions"). */
export interface PublicWrittenAbout {
  id: number;
  title: string;
  /** The reference kind in words, as the list names it. */
  kind: string;
  certainty: PublicCertainty;
}

/** A public text that links to the show: a guide page, or a public note on another public show. */
export interface PublicMention {
  key: string;
  label: string;
  /** The public show whose note links here. Null for a guide page (no public page yet). */
  showSlug: string | null;
  /** The path of the record whose page text links here. Absent for the other kinds. */
  href?: string;
}

export interface PublicShow {
  id: number;
  slug: string;
  date: PublicDateParts;
  /** The time in its two parts, for the show's header (`timeParts`): "Early" beside the date, "8 PM" on its own line. */
  timeParts: { label: string | null; clock: string | null };
  /** The name of the place that this show used. Null when the place is not known or not public. */
  placeName: string | null;
  /** The place line: the name used, then the public places above it (`placeLine`). Empty when the place is not public. Each part links by its slug. */
  placeLine: { name: string; slug: string | null }[];
  /** The slug of the show's place when that place is public and has a page: the name links to it (HSA-253). */
  placeSlug: string | null;
  placeCertainty: PublicCertainty;
  billedAs: string | null;
  band: { name: string; slug: string | null; isHunterBand: boolean } | null;
  /** The status in words, without its doubt; null for a show that took place, in doubt or not. */
  statusWords: string | null;
  /** The doubt of the status in words, for a "?" mark (`statusDoubtWords`); null when sure. */
  statusDoubt: string | null;
  /** False for a show that did not take place (canceled, spurious), however sure that is. A doubtful show that took place stays true. */
  tookPlace: boolean;
  /** How sure the status is; the Sources view explains it when it is not confirmed. */
  statusCertainty: PublicCertainty;
  /** The show type's name (item 133); the wording module decides when the page says it. */
  showType: string;
  /** How sure it is that Hunter took part (item 65). */
  hunterCertainty: PublicCertainty;
  /** True when a lineup entry says Hunter sat out this show (items 125, 127). */
  hunterAbsent: boolean;
  bill: PublicBillLine[];
  /** Null when the show has no event name. */
  event: string | null;
  /** Who played: the band's members on the date, with the show's own guests and absences. */
  lineup: PublicLineupLine[];
  notes: PublicNote[];
  sets: PublicSet[];
  recordings: PublicRecording[];
  /** The Complete view's Sources box, from the show record's own citations (`buildSourcesBox`). Empty: no box. */
  sourcesBox: SourcesBoxLine[];
  /** The show and its public parts whose citations the Verbose view's sources line reads (`getPublicShowEvidence`). */
  citedIds: number[];
  /** The show's page text (Markdown with wikilinks), or null (item 144). */
  pageText: string | null;
  /** The latest change to the show's own row. */
  updatedAt: Date;
}

/**
 * A passage as the Details view names it. Only its label and role leave the data layer; the
 * opening words are worked out from them in `src/lib/shows/passage-words.ts`.
 */
export interface PublicPassage {
  id: number;
  /** The label: the opening words, or a plain label such as "verse 2". Null when the passage is not public. */
  label: string | null;
  role: "VERSE" | "CHORUS" | "REFRAIN" | "BRIDGE" | "OTHER" | null;
  /** The opening line of the version's wording, only when the version's wording is marked shown (item 88). */
  shownWording: string | null;
}

export type PublicPassageChange = "CHANGED" | "ADDED" | "LEFT_OUT";

/** One passage of a segment's portion, in the order sung. */
export interface PublicPortionEntry {
  id: number;
  passage: PublicPassage;
}

/** A change in this segment only (a rendition). */
export interface PublicRendition {
  id: number;
  passage: PublicPassage | null;
  portionEntryId: number | null;
  change: PublicPassageChange | null;
  description: string | null;
  /** The words as sung, only when the segment's words are public. */
  words: string | null;
}

/** A thing a segment names: a person, place, work, band, subject, source or show (a reference). */
export interface PublicReference {
  id: number;
  /** The reference kind in words: "quotes", "alludes to", "mentions". */
  kind: string;
  /** The rule key of the kind ("quotes"), when a rule reads it. */
  ruleKey: string | null;
  name: string;
  /** What the name is, in words: "person", "place", "work". */
  what: string;
  /** The public show page it points at, for a reference to a show. */
  showSlug: string | null;
  certainty: PublicCertainty;
  /** Which line, why. */
  note: string | null;
}

/** A singer of a segment, with the scope of the entry when it covers part of the song only. */
export interface PublicVocalScope {
  id: number;
  name: string | null;
  role: "LEAD" | "HARMONY" | "BACKING";
  /** The passage the entry covers, or its scope note. Null for the whole segment. */
  passage: PublicPassage | null;
  scopeNote: string | null;
}

/** What the Details view adds to one public segment. Every value is public. */
export interface PublicSegmentDetails {
  segmentId: number;
  /** The words as heard, only when the segment's `wordsPublic` is true. */
  wordsAsHeard: string | null;
  /** The words version, only when it is public and is not the work's usual (display) version. */
  wordsVersion: string | null;
  /** The tune version, only when it is public and is not the work's usual (display) version. */
  tuneVersion: string | null;
  variants: { id: number; name: string; description: string | null }[];
  portion: PublicPortionEntry[];
  renditions: PublicRendition[];
  /** Motifs heard (appearances), by name. */
  motifs: { id: number; name: string }[];
  references: PublicReference[];
  vocals: PublicVocalScope[];
}

/**
 * One citation as the Sources view shows it (HSA-260). Never its excerpt: that field is private
 * and no public read selects it. A source, a recording or a contributor shows only when public.
 */
export interface PublicCitation {
  id: number;
  /** The record the citation is on: the show, a set, a segment, a bill or lineup entry, a recording. */
  entityId: number;
  /** The claim it supports (`CitationAspect`), or null for the whole record. */
  aspect: string | null;
  source: { id: number; title: string; kind: string | null } | null;
  recording: { id: number; type: string | null } | null;
  /** The contributor's name, only when the person is public. */
  contributor: string | null;
  /** The citation names a contributor, public or not ("I listened"). */
  hasContributor: boolean;
  /** The page, track or time on the tape. Only when the source or the recording is public. */
  place: string | null;
  /** The date of the citation, as YYYY-MM-DD (for "I listened", the date of listening). */
  citedOn: string | null;
  /** How weak or strong the source is, or how it hedges (item 129). */
  note: string | null;
}

/** Where a variant or a rendition was first known from, and who it came from (item 77). */
export interface PublicFirstKnown {
  /** The record it describes: a variant or a rendition. Its citations are on this ID. */
  id: number;
  /** "Long ending" for a variant, or the rendition's description or passage. */
  label: string;
  /** The person or band, only when public. */
  from: string | null;
  origin: string | null;
  originCertainty: PublicCertainty;
}

/** What the Sources view adds to one public segment. Every value is public. */
export interface PublicSegmentSources {
  segmentId: number;
  /** Who transcribed the words as heard, only when the person is public. */
  transcribedBy: string | null;
  /** The parts of a fixed suite, from the suite, when the segment lists none (item 35). Null otherwise. */
  inheritedParts: string[] | null;
  firstKnown: PublicFirstKnown[];
}

/** The evidence behind a show, for the Sources view. */
export interface PublicShowSources {
  citations: PublicCitation[];
  segments: Map<number, PublicSegmentSources>;
}

/** The link to a neighbour in date order: its address, its short name and that name's two lines (`neighbourName`). */
/**
 * The links of the Complete view's More shows (HSA-568, HSA-570): the shows on the same date, each
 * named by its date (and time) and place, never by a song count; then the counted shows at the
 * show's place and by its band, as their pages count them (null with no public place or band).
 */
export interface MorePublicShows {
  sameDate: PublicShowLink[];
  placeShows: number | null;
  bandShows: number | null;
}

export interface PublicShowLink {
  slug: string;
  label: string;
  /** The date, with the show's label when it has one: "1983-12-17 (Late)". */
  date: string;
  /** The date's doubt, for the "?" mark. */
  dateDoubt: string | null;
  /** The place name the show used; null with no public place. */
  place: string | null;
  /** The place's doubt, for the "?" mark. */
  placeDoubt: string | null;
}
