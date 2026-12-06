import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import type { EditAttached, EditChoice, EditLineupEntry, EditSegment, EditSegmentDetails, EditVocal, SegmentLyricRecords } from "@/lib/shows/edit-types";

/** The columns of a rendition that the agent reads beside its passage (HSA-368). */
const RENDITION_FIELDS = {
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

/** The columns of a segment that the show editor reads: one query for every segment of the show. */
export const SEGMENT_SELECT = {
  id: true,
  rev: true,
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
  portion: { orderBy: { position: "asc" }, select: { id: true, rev: true, position: true, passageId: true, passage: { select: { label: true } } } },
  appearances: { orderBy: { id: "asc" }, select: { id: true, rev: true, passage: { select: { label: true } } } },
  renditions: { orderBy: { id: "asc" }, select: { ...RENDITION_FIELDS, passage: { select: { label: true } } } },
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
  portion: Array<{ id: number; rev: number; position: number; passageId: number; passage: { label: string } }>;
  appearances: Array<{ id: number; rev: number; passage: { label: string } }>;
  renditions: Array<Omit<SegmentLyricRecords["renditions"][number], "passage"> & { passage: { label: string } | null }>;
  vocals: Array<{ id: number; rev: number; role: string; delivery: string | null; passageId: number | null; scopeNote: string | null; passage?: { label: string } | null; personId: number | null; person: { name: string } | null; entity?: Parameters<typeof panelFieldsOf>[0] }>;
  variants: Array<{ id: number; rev: number; variantId: number; variant: { name: string } }>;
  /** The segment's own `entities` row: its public mark and page text. */
  entity: Parameters<typeof panelFieldsOf>[0];
  /** What a delete of the segment takes with it (`collectParts`). */
  attached?: EditAttached[];
};

type VocalRow = SegmentRow["vocals"][number];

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
  };
}

/**
 * The columns of a segment's lyric records that the agent reads (HSA-368): the agent's read
 * (`showPartsForAgent`) selects them, so the editor's client payload never carries them twice.
 */
export const LYRIC_RECORDS_SELECT = {
  id: true,
  portion: SEGMENT_SELECT.portion,
  renditions: SEGMENT_SELECT.renditions,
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
    lyrics: {
      passages: row.portion.map((p) => p.passage.label),
      motifs: row.appearances.map((a) => a.passage.label),
      newWords: row.renditions.map((r) => r.passage?.label ?? r.description ?? "new words"),
    },
    attached: row.attached ?? [],
    ...panelFieldsOf(row.entity),
  }));
}
