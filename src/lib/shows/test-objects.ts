import type { PublicSegment, PublicSet, PublicShow } from "@/lib/data/public/show-types";

/**
 * Invented public-layer objects for the unit tests of the show page's rules (`*.test.ts` next to
 * this file). No database, and no page imports it.
 */
let nextId = 1000;

export function segment(over: Partial<PublicSegment> = {}): PublicSegment {
  const id = over.id ?? (nextId += 1);
  return {
    id,
    workId: over.workTitle === null ? null : id,
    workTitle: "Song",
    workIsHidden: false,
    workCertainty: "CONFIRMED",
    workCounts: true,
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
  return segment({ workId: null, workTitle: null, delivery: "SPOKEN", summary, ...over });
}

export function set(segments: PublicSegment[], over: Partial<PublicSet> = {}): PublicSet {
  return { id: (nextId += 1), label: "Set", band: null, counts: true, lineup: [], notes: [], segments, ...over };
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
    placeCertainty: "CONFIRMED",
    billedAs: null,
    band: null,
    statusWords: null,
    bill: [],
    groups: [],
    lineup: [],
    lineupFromBand: false,
    notes: [],
    sets: [],
    recordings: [],
    citations: [],
    writtenAbout: [],
    mentionedIn: [],
    updatedAt: new Date("2026-11-27T10:00:00Z"),
    ...over,
  };
}
