import type { SegmentCount } from "@/lib/data/counting";
import type {
  PublicPassage,
  PublicReference,
  PublicSegment,
  PublicSegmentDetails,
  PublicSet,
  PublicShow,
} from "@/lib/data/public/show-types";

/**
 * Invented public-layer objects for the unit tests of the show page's rules (`*.test.ts` next to
 * this file). No database, and no page imports it.
 */
let nextId = 1000;

/**
 * The counting facts a segment carries. The counting views decide them (`tests/db/counting.test.ts`
 * tests the rules); a unit test gives them by hand. None unless given.
 */
export const NO_COUNT: SegmentCount = { number: null, continued: false, fragment: false, aborted: false, talk: false, delivery: "SUNG" };

/** A counted song with its number; a later part of it says `continued`. */
export function numbered(number: number, continued = false): SegmentCount {
  return { ...NO_COUNT, number, continued };
}

/** A fragment, or an aborted song, counted apart. */
export function fragmentCount(aborted = false): SegmentCount {
  return { ...NO_COUNT, fragment: true, aborted };
}

/** Talk: no number. */
export const TALK: SegmentCount = { ...NO_COUNT, talk: true, delivery: "SPOKEN" };

export function segment(over: Partial<PublicSegment> = {}): PublicSegment {
  const id = over.id ?? (nextId += 1);
  return {
    id,
    workId: over.workTitle === null ? null : id,
    workTitle: "Song",
    workSlug: null,
    workIsHidden: false,
    workCertainty: "CONFIRMED",
    count: over.delivery ? { ...NO_COUNT, delivery: over.delivery } : NO_COUNT,
    delivery: null,
    extent: "COMPLETE",
    portionNote: null,
    playedCertainty: "CONFIRMED",
    cutAtStart: false,
    cutAtEnd: false,
    hasGaps: false,
    tuneFrom: null,
    joinsNext: false,
    summary: null,
    deliveredBy: null,
    deliveredByCertainty: "CONFIRMED",
    vocals: [],
    lineup: [],
    notes: [],
    children: [],
    ...over,
  };
}

/** A song of a work: the same `workId` means the same work. */
export function song(workId: number, title: string, over: Partial<PublicSegment> = {}): PublicSegment {
  return segment({ workId, workTitle: title, ...over });
}

/** Spoken talk with no work. */
export function talk(summary: string | null, over: Partial<PublicSegment> = {}): PublicSegment {
  return segment({ workId: null, workTitle: null, delivery: "SPOKEN", summary, count: TALK, ...over });
}

/** A passage of a work: a label and an optional role. */
export function passage(label: string, over: Partial<PublicPassage> = {}): PublicPassage {
  return { id: (nextId += 1), label, role: null, shownWording: null, ...over };
}

/** What the Details view adds to one segment; empty unless given. */
export function details(segmentId: number, over: Partial<PublicSegmentDetails> = {}): PublicSegmentDetails {
  return {
    segmentId,
    wordsAsHeard: null,
    wordsVersion: null,
    tuneVersion: null,
    variants: [],
    portion: [],
    renditions: [],
    motifs: [],
    references: [],
    vocals: [],
    ...over,
  };
}

/** A reference from a segment: "mentions" a person unless given. */
export function reference(name: string, over: Partial<PublicReference> = {}): PublicReference {
  return { id: (nextId += 1), kind: "mentions", ruleKey: null, name, what: "person", showSlug: null, certainty: "CONFIRMED", note: null, ...over };
}

export function set(segments: PublicSegment[], over: Partial<PublicSet> = {}): PublicSet {
  return { id: (nextId += 1), label: "Set", band: null, lineup: [], notes: [], segments, ...over };
}

export function show(over: Partial<PublicShow> = {}): PublicShow {
  return {
    id: 1,
    slug: "s",
    date: {
      dateYear: 1980,
      dateMonth: 11,
      dateDay: 14,
      dateEndYear: null,
      dateEndMonth: null,
      dateEndDay: null,
      dateAsWritten: null,
      dateCertainty: "CONFIRMED",
    },
    timeLabel: null,
    placeName: "Test Hall",
    placeSlug: null,
    placeCertainty: "CONFIRMED",
    billedAs: null,
    band: null,
    statusWords: null,
    statusCertainty: "CONFIRMED",
    bill: [],
    groups: [],
    lineup: [],
    lineupFromBand: false,
    notes: [],
    sets: [],
    songCount: { songs: 0, fragments: [] },
    recordings: [],
    citations: [],
    writtenAbout: [],
    mentionedIn: [],
    updatedAt: new Date("2026-11-27T10:00:00Z"),
    ...over,
  };
}
