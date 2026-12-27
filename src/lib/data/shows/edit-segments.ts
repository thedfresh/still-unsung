import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import type { EditAttached, EditChoice, EditKnownFrom, EditLineupEntry, EditRendition, EditSegment, EditSegmentDetails, EditVocal, SegmentLyricRecords } from "@/lib/shows/edit-types";

/** The columns of a rendition that the agent reads beside its passage (HSA-368), and that its conversion to a variant reads (HSA-374). */
export const RENDITION_FIELDS = {
  id: true,
  rev: true,
  passageId: true,
  portionEntryId: true,
  change: true,
  description: true,
  wording: true,
  firstKnownFromId: true,
  firstKnownFromBandId: true,
  originId: true,
  originCertainty: true,
} as const;

/** The columns of a passage covered that the editor and the agent both read, with the passage's label (HSA-394: one select). */
const PORTION_FIELDS = { id: true, rev: true, position: true, passageId: true, notHeard: true, passage: { select: { label: true } } } as const;

/** The columns of a segment that the show editor reads: one query for every segment of the show. */
export const SEGMENT_SELECT = {
  id: true,
  rev: true,
  legacyId: true,
  setId: true,
  sortKey: true,
  delivery: true,
  extent: true,
  joinsNext: true,
  portionNote: true,
  summary: true,
  workId: true,
  work: { select: { title: true, defaultDelivery: true } },
  cutAtStart: true,
  cutAtEnd: true,
  hasGaps: true,
  playedCertainty: true,
  workCertainty: true,
  wordsFromWork: { select: { id: true, title: true } },
  wordsFromCertainty: true,
  tuneFromWork: { select: { id: true, title: true } },
  tuneFromCertainty: true,
  wordsVersion: { select: { id: true, name: true, displayName: true } },
  tuneVersion: { select: { id: true, name: true, displayName: true } },
  deliveredBy: { select: { id: true, name: true } },
  deliveredByCertainty: true,
  wordsAsHeard: true,
  transcribedBy: { select: { id: true, name: true } },
  wordsPublic: true,
  onShowPage: true,
  // HSA-372: the lyric records the opened row edits, each with its own page text and public mark.
  portion: { orderBy: { position: "asc" }, select: { ...PORTION_FIELDS, entity: { select: PANEL_ENTITY_SELECT } } },
  renditions: {
    orderBy: { id: "asc" },
    select: {
      ...RENDITION_FIELDS,
      passage: { select: { label: true } },
      firstKnownFrom: { select: { name: true } },
      firstKnownFromBand: { select: { name: true } },
      origin: { select: { name: true } },
      entity: { select: PANEL_ENTITY_SELECT },
    },
  },
  vocals: { orderBy: { id: "asc" }, select: { id: true, rev: true, role: true, delivery: true, passageId: true, scopeNote: true, passage: { select: { label: true } }, personId: true, person: { select: { name: true } }, entity: { select: PANEL_ENTITY_SELECT } } },
  variants: { orderBy: { id: "asc" }, select: { id: true, rev: true, variantId: true, variant: { select: { name: true } } } },
  entity: { select: PANEL_ENTITY_SELECT },
} as const;

type Named = { id: number; name: string } | null;
type Titled = { id: number; title: string } | null;
type Versioned = { id: number; name: string; displayName: string | null } | null;

export type SegmentRow = {
  id: number;
  rev: number;
  legacyId: string | null;
  sortKey: string;
  delivery: string | null;
  extent: string;
  joinsNext: string;
  portionNote: string | null;
  summary: string | null;
  workId: number | null;
  work: { title: string; defaultDelivery: string | null } | null;
  cutAtStart: boolean;
  cutAtEnd: boolean;
  hasGaps: boolean;
  playedCertainty: string;
  workCertainty: string;
  wordsFromWork: Titled;
  wordsFromCertainty: string;
  tuneFromWork: Titled;
  tuneFromCertainty: string;
  wordsVersion: Versioned;
  tuneVersion: Versioned;
  deliveredBy: Named;
  deliveredByCertainty: string;
  wordsAsHeard: string | null;
  transcribedBy: Named;
  wordsPublic: boolean;
  onShowPage: boolean;
  portion: Array<{ id: number; rev: number; position: number; passageId: number; notHeard: boolean; passage: { label: string }; entity?: Parameters<typeof panelFieldsOf>[0] }>;
  renditions: RenditionRow[];
  vocals: Array<{ id: number; rev: number; role: string; delivery: string | null; passageId: number | null; scopeNote: string | null; passage?: { label: string } | null; personId: number | null; person: { name: string } | null; entity?: Parameters<typeof panelFieldsOf>[0] }>;
  variants: Array<{ id: number; rev: number; variantId: number; variant: { name: string } }>;
  /** The segment's own `entities` row: its public mark and page text. */
  entity: Parameters<typeof panelFieldsOf>[0];
  /** What a delete of the segment takes with it (`collectParts`). */
  attached?: EditAttached[];
};

/** A rendition as the reads select it: the agent's columns, with the names of what it points at (the editor's read only). */
type RenditionRow = Omit<SegmentLyricRecords["renditions"][number], "passage"> & {
  passage: { label: string } | null;
  firstKnownFrom?: { name: string } | null;
  firstKnownFromBand?: { name: string } | null;
  origin?: { name: string } | null;
  entity?: Parameters<typeof panelFieldsOf>[0];
};

type VocalRow = SegmentRow["vocals"][number];

/** First known from: the person, else the band (item 100: at most one of them). */
function knownFromOf(r: RenditionRow): EditKnownFrom | null {
  if (r.firstKnownFromId !== null) return { kind: "person", id: r.firstKnownFromId, label: r.firstKnownFrom?.name ?? "" };
  if (r.firstKnownFromBandId !== null) return { kind: "band", id: r.firstKnownFromBandId, label: r.firstKnownFromBand?.name ?? "" };
  return null;
}

/** A rendition for the opened row (HSA-372). A blank description reads as empty; the save refuses it (rule 30). */
const renditionOf = (r: RenditionRow): EditRendition => ({
  id: r.id,
  rev: r.rev,
  description: r.description ?? "",
  passage: r.passageId === null ? null : { id: r.passageId, label: r.passage?.label ?? `Passage ${String(r.passageId)}` },
  portionEntryId: r.portionEntryId,
  change: r.change,
  wording: r.wording ?? "",
  firstKnownFrom: knownFromOf(r),
  origin: r.originId === null ? null : { id: r.originId, label: r.origin?.name ?? "" },
  originCertainty: r.originCertainty,
  ...(r.entity ? panelFieldsOf(r.entity) : {}),
});

/** A vocal entry, with its own delivery and its scope: a passage, a short description, or neither (the whole row). */
const vocalOf = (v: VocalRow): EditVocal => ({
  id: v.id,
  rev: v.rev,
  personId: v.personId,
  personName: v.person?.name ?? null,
  role: v.role,
  delivery: v.delivery,
  passage: v.passageId === null ? null : { id: v.passageId, label: v.passage?.label ?? `Passage ${String(v.passageId)}` },
  scopeNote: v.scopeNote,
  // The entry's own page text and public mark (HSA-358), for its record footer.
  ...(v.entity ? panelFieldsOf(v.entity) : {}),
});

const named = (row: Named): EditChoice | null => (row ? { id: row.id, label: row.name } : null);
const titled = (row: Titled): EditChoice | null => (row ? { id: row.id, label: row.title } : null);
/** A version reads by its display name where it has one (item 26). */
export const versionLabel = (row: { name: string; displayName: string | null }) => row.displayName || row.name;
const versioned = (row: Versioned): EditChoice | null => (row ? { id: row.id, label: versionLabel(row) } : null);

/** The facts the opened row sets beside the work, delivery and extent (HSA-229). */
function detailsOf(row: SegmentRow): EditSegmentDetails {
  return {
    playedCertainty: row.playedCertainty,
    workCertainty: row.workCertainty,
    wordsFrom: titled(row.wordsFromWork),
    wordsFromCertainty: row.wordsFromCertainty,
    tuneFrom: titled(row.tuneFromWork),
    tuneFromCertainty: row.tuneFromCertainty,
    wordsVersion: versioned(row.wordsVersion),
    tuneVersion: versioned(row.tuneVersion),
    deliveredBy: named(row.deliveredBy),
    deliveredByCertainty: row.deliveredByCertainty,
    wordsAsHeard: row.wordsAsHeard,
    transcribedBy: named(row.transcribedBy),
    wordsPublic: row.wordsPublic,
    onShowPage: row.onShowPage,
  };
}

/**
 * The columns of a segment's lyric records that the agent reads (HSA-368): the agent's read
 * (`showPartsForAgent`) selects them, so the editor's client payload never carries them twice.
 */
export const LYRIC_RECORDS_SELECT = {
  id: true,
  portion: { orderBy: SEGMENT_SELECT.portion.orderBy, select: PORTION_FIELDS },
  renditions: { orderBy: { id: "asc" }, select: { ...RENDITION_FIELDS, passage: { select: { label: true } } } },
  variants: SEGMENT_SELECT.variants,
} as const;

/** The segment's lyric records, with names next to the IDs (HSA-368). */
export function lyricRecordsOf(row: Pick<SegmentRow, "portion" | "variants" | "renditions">): SegmentLyricRecords {
  return {
    portion: row.portion.map(({ passage, ...entry }) => ({ ...entry, passage: passage.label })),
    variants: row.variants.map(({ variant, ...tick }) => ({ ...tick, variant: variant.name })),
    renditions: row.renditions.map(({ passage, ...rendition }) => ({ ...rendition, passage: passage?.label ?? null })),
  };
}

/** The segments of one set in stored order, by sort key (byte order, as the database sorts). */
export function orderSegments(rows: SegmentRow[], lineups: ReadonlyMap<number, EditLineupEntry[]> = new Map()): EditSegment[] {
  const list = [...rows].sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : a.id - b.id));
  return list.map((row, index): EditSegment => ({
    id: row.id,
    rev: row.rev,
    legacyId: row.legacyId,
    sortKey: row.sortKey,
    number: String(index + 1),
    workId: row.workId,
    workTitle: row.work?.title ?? null,
    delivery: row.delivery,
    extent: row.extent,
    joinsNext: row.joinsNext === "RUNS_INTO",
    portionNote: row.portionNote,
    summary: row.summary,
    workDefaultDelivery: row.work?.defaultDelivery ?? null,
    cutAtStart: row.cutAtStart,
    cutAtEnd: row.cutAtEnd,
    hasGaps: row.hasGaps,
    details: detailsOf(row),
    lineup: lineups.get(row.id) ?? [],
    vocals: row.vocals.map(vocalOf),
    portion: row.portion.map((p) => ({ id: p.id, rev: p.rev, position: p.position, passage: { id: p.passageId, label: p.passage.label }, notHeard: p.notHeard, ...(p.entity ? panelFieldsOf(p.entity) : {}) })),
    variantTicks: row.variants.map((tick) => ({ id: tick.id, rev: tick.rev, variant: { id: tick.variantId, label: tick.variant.name } })),
    renditions: row.renditions.map(renditionOf),
    attached: row.attached ?? [],
    ...panelFieldsOf(row.entity),
  }));
}
