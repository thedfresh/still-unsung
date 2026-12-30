import type {
  PublicLineupLine,
  PublicPassage,
  PublicReference,
  PublicSegment,
  PublicSegmentDetails,
  PublicSet,
  PublicShow,
  PublicVocal,
} from "@/lib/data/public/show-types";
import type { DraftDoc } from "./draft";
import { addSinger, leadsOf, removeVocal } from "./draft-vocals";
import { BLANK_DETAILS } from "./edit-edits";
import type { EditSegment, EditSegmentDetails, EditShowFacts, ShowEditData } from "./edit-types";

/**
 * Invented public-layer objects for the unit tests of the show page's rules (`*.test.ts` next to
 * this file). No database, and no page imports it.
 */
let nextId = 1000;

/** The opened row's facts of an invented segment (HSA-229): all confirmed, no other works, Hunter speaks, no words. */
export function editSegmentDetails(over: Partial<EditSegmentDetails> = {}): EditSegmentDetails {
  return { ...BLANK_DETAILS, ...over };
}

/** A stored segment of an invented show, as the show editor reads it: segment 30, the work 4 "Song". */
export function editSegment(over: Partial<EditSegment> = {}): EditSegment {
  return {
    id: 30,
    rev: 1,
    sortKey: "a",
    number: "1",
    workId: 4,
    workTitle: "Song",
    delivery: null,
    extent: "COMPLETE",
    joinsNext: false,
    portionNote: null,
    summary: null,
    workDefaultDelivery: null,
    cutAtStart: false,
    cutAtEnd: false,
    hasGaps: false,
    details: editSegmentDetails(),
    lineup: [],
    vocals: [],
    portion: [],
    variantTicks: [],
    renditions: [],
    attached: [],
    pageText: "",
    publicMark: true,
    ...over,
  };
}

/**
 * The show editor's facts of an invented show (S8): a single date, public, no time, Hunter's part
 * confirmed. No slug and no band, so the Ad Hoc stripe (S18).
 */
export function editShowExtras(over: Partial<EditShowFacts> = {}): Pick<ShowEditData, "facts" | "showTypes" | "eventKinds" | "hunter" | "slug" | "stripe" | "theme" | "panels" | "referenceKinds" | "recordings" | "recordingRows" | "recordingTypes" | "linkSystems"> {
  return {
    slug: null,
    stripe: "band-ad-hoc band-stripe",
    theme: "band-ad-hoc",
    facts: {
      endYear: null,
      endMonth: null,
      endDay: null,
      dateCertainty: "CONFIRMED",
      timeLabel: null,
      scheduledTime: null,
      scheduledTimeCertainty: "CONFIRMED",
      orderOnDate: null,
      showTypeId: 1,
      publicMark: true,
      pageText: "",
      hunterCertainty: "CONFIRMED",
      placeCertainty: "CONFIRMED",
      statusCertainty: "CONFIRMED",
      eventName: null,
      eventKindId: null,
      ...over,
    },
    showTypes: [{ id: 1, label: "Public performance" }, { id: 2, label: "Private party" }],
    eventKinds: [{ id: 1, label: "festival" }, { id: 2, label: "benefit" }],
    hunter: { id: 99, label: "Robert Hunter" },
    panels: {},
    referenceKinds: [{ id: 1, label: "mentions" }],
    recordings: [],
    recordingRows: [],
    recordingTypes: [{ id: 1, label: "SBD" }, { id: 2, label: "AUD" }],
    linkSystems: [{ id: 1, label: "Invented Archive" }],
  };
}

/** The show editor's data of an invented show played by "Invented Band", with one set of these rows (set 20). The test gives the status. */
export function editShowOfRows(status: ShowEditData["status"], segments: EditSegment[]): ShowEditData {
  const set = { id: 20, rev: 1, position: 1, setTypeId: 1, setTypeName: "Set", band: null, incompleteReasonId: null, pageText: "", publicMark: true, lineup: [], segments };
  return editShowData({ status, band: { id: 5, label: "Invented Band" }, sets: [set] });
}

/** The show editor's data of an invented show 1 on 1980-01-02: no place, band, bill, lineup or set unless given. The test gives the status. */
export function editShowData(over: Partial<ShowEditData> & Pick<ShowEditData, "status">): ShowEditData {
  return {
    ...editShowExtras(),
    id: 1,
    rev: 1,
    title: "Show",
    year: 1980,
    month: 1,
    day: 2,
    dateAsWritten: null,
    place: null,
    placeNameId: null,
    billedAs: null,
    band: null,
    bill: [],
    lineup: [],
    lineupBands: [],
    instruments: [],
    sets: [],
    setTypes: [{ id: 1, label: "Set" }],
    incompleteReasons: [],
    defaultWorkKindId: null,
    publicHref: null,
    legacy: null,
    ...over,
  };
}

export function segment(over: Partial<PublicSegment> = {}): PublicSegment {
  const id = over.id ?? (nextId += 1);
  return {
    id,
    workId: over.workTitle === null ? null : id,
    workTitle: "Song",
    workSlug: null,
    workIsHidden: false,
    workCertainty: "CONFIRMED",
    workCounts: true,
    workDefaultDelivery: null,
    delivery: null,
    extent: "COMPLETE",
    // The counting module's mark: a counted play unless a test says otherwise.
    counting: "played",
    portionNote: null,
    playedCertainty: "CONFIRMED",
    cutAtStart: false,
    cutAtEnd: false,
    hasGaps: false,
    tuneFrom: null,
    joinsNext: false,
    summary: null,
    onShowPage: false,
    deliveredBy: null,
    deliveredByHunter: false,
    deliveredByHidden: false,
    deliveredByCertainty: "CONFIRMED",
    vocals: [],
    derivedSingers: [],
    lineup: [],
    hunterSatOut: false,
    notes: [],
    ...over,
  };
}

/** A song of a work: the same `workId` means the same work. */
export function song(workId: number, title: string, over: Partial<PublicSegment> = {}): PublicSegment {
  return segment({ workId, workTitle: title, ...over });
}

/** A vocal entry: a lead of the whole row (the song's singer) unless given; not Hunter, no page. */
export function vocal(name: string | null, over: Partial<PublicVocal> = {}): PublicVocal {
  return { id: (nextId += 1), name, personSlug: null, isHunter: false, role: "LEAD", songLead: true, partWords: null, ...over };
}

/** Spoken talk with no work, flagged for the Complete view unless a test says otherwise. */
export function talk(summary: string | null, over: Partial<PublicSegment> = {}): PublicSegment {
  return segment({ workId: null, workTitle: null, delivery: "SPOKEN", counting: null, summary, onShowPage: true, ...over });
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

/**
 * A public absent lineup line for Hunter. It says nothing about the grey: the counting module
 * decides that (`hunterSatOut` on the segment or set), so a test sets the flag itself.
 */
export function hunterOut(certainty: PublicLineupLine["certainty"] = "CONFIRMED"): PublicLineupLine {
  return { id: (nextId += 1), name: "Robert Hunter", personSlug: null, isHunter: true, instruments: [], role: "absent", certainty };
}

export function set(segments: PublicSegment[], over: Partial<PublicSet> = {}): PublicSet {
  return { id: (nextId += 1), label: "Set", band: null, lineup: [], hunterSatOut: false, notes: [], segments, incompleteReason: null, ...over };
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
    timeParts: { label: null, clock: null },
    placeName: "Test Hall",
    placeLine: [{ name: "Test Hall", slug: null }],
    placeSlug: null,
    placeCertainty: "CONFIRMED",
    billedAs: null,
    band: null,
    statusWords: null,
    statusDoubt: null,
    tookPlace: true,
    statusCertainty: "CONFIRMED",
    showType: "Public performance",
    hunterCertainty: "CONFIRMED",
    hunterAbsent: false,
    bill: [],
    event: null,
    lineup: [],
    notes: [],
    sets: [],
    recordings: [],
    sourcesBox: [],
    citedIds: [],
    pageText: null,
    updatedAt: new Date("2026-11-27T10:00:00Z"),
    ...over,
  };
}

/**
 * A song's lead of the whole row, set the way the show editor's "Sung by" table sets it: the
 * lead entry is removed, then the person is added as lead (a removed stored entry of that person
 * comes back). No person: the lead goes. The same person again changes nothing.
 */
export function leadAs(doc: DraftDoc, segmentKey: string, person: { id: number; label: string } | null): DraftDoc {
  const segment = doc.sets.flatMap((set) => set.segments).find((s) => s.key === segmentKey);
  const leads = segment ? leadsOf(segment) : [];
  if (person && leads.length === 1 && leads[0].personId === person.id) return doc;
  const cleared = leads.reduce((acc, lead) => removeVocal(acc, segmentKey, lead.key), doc);
  if (!person) return cleared;
  const added = addSinger(cleared, segmentKey, person, "LEAD");
  if ("refusal" in added) throw new Error(added.refusal);
  return added.doc;
}
