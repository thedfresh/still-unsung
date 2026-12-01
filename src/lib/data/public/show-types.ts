/**
 * The shape of a public show, as the public read layer returns it. Every value is safe to show:
 * the layer never selects a private field, so none of them can be in these types.
 */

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
  instruments: string[];
  role: "member" | "guest" | "absent";
  certainty: PublicCertainty;
}

/** A singer other than the work's default singer (a vocal entry). */
export interface PublicVocal {
  id: number;
  /** Null when the singer is not known, or not public. */
  name: string | null;
  role: "LEAD" | "HARMONY" | "BACKING";
  /** True when the entry covers one passage or part only. */
  scoped: boolean;
}

export interface PublicSegment {
  id: number;
  /** The ID of the work, only when the work is public. Counting uses it ("once per show"). */
  workId: number | null;
  /** The work's title. Null when the segment has no work, or when the work is not public. */
  workTitle: string | null;
  workIsHidden: boolean;
  workCertainty: PublicCertainty;
  /** False when the work's kind is not counted by default (an interview, a poem). */
  workCounts: boolean;
  delivery: PublicDelivery | null;
  extent: PublicExtent;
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
  deliveredBy: string | null;
  deliveredByCertainty: PublicCertainty;
  vocals: PublicVocal[];
  /** Guests and absent members for this segment only. */
  lineup: PublicLineupLine[];
  notes: PublicNote[];
  /** The segments inside this one (a suite), in order. */
  children: PublicSegment[];
}

export interface PublicSet {
  id: number;
  label: string;
  /** The band of this set, only when it differs from the show's band. */
  band: string | null;
  /** False for a set type that never counts (a soundcheck). */
  counts: boolean;
  /** Guests and absent members for this set only. */
  lineup: PublicLineupLine[];
  notes: PublicNote[];
  segments: PublicSegment[];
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
  links: PublicRecordingLink[];
}

export interface PublicDateParts {
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
  dateEndYear: number | null;
  dateEndMonth: number | null;
  dateEndDay: number | null;
  dateAsWritten: string | null;
  dateCertainty: PublicCertainty;
}

/** A show group (a tour, a festival, a run) that the show belongs to. */
export interface PublicShowGroup {
  id: number;
  name: string;
  kind: string;
}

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
}

export interface PublicShow {
  id: number;
  slug: string;
  date: PublicDateParts;
  /** "Early", "Late" and so on, as the source states it. */
  timeLabel: string | null;
  /** The name of the place that this show used. Null when the place is not known or not public. */
  placeName: string | null;
  placeCertainty: PublicCertainty;
  billedAs: string | null;
  band: { name: string; slug: string | null; isHunterBand: boolean } | null;
  /** Null for a show that took place with no doubt about it. */
  statusWords: string | null;
  bill: PublicBillLine[];
  groups: PublicShowGroup[];
  /** Who played: the band's members on the date, with the show's own guests and absences. */
  lineup: PublicLineupLine[];
  /** True when the lineup comes from the band's members only, with no entry for the show itself. */
  lineupFromBand: boolean;
  notes: PublicNote[];
  sets: PublicSet[];
  recordings: PublicRecording[];
  citations: PublicCitationKind[];
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
  /** The latest change to the show's own row. */
  updatedAt: Date;
}

/** The link to a neighbour in date order. */
export interface PublicShowLink {
  slug: string;
}
